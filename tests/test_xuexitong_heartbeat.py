"""本地心跳模块离线验证：全部使用注入的假 session / 假时钟，不发真实请求。

运行：
    python -m unittest discover -s tests -p "test_xuexitong_heartbeat.py" -v
"""
from __future__ import annotations

import hashlib
import json
import os
import random
import re
import sys
import tempfile
import threading
import time
import unittest
import unittest.mock
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from studyflow.platforms.xuexitong.heartbeat import (  # noqa: E402
    ENC_SALT,
    HeartbeatSender,
    RateLimiter,
    SendState,
    VideoTarget,
    build_completion_packet,
    build_enc,
    build_packet,
    identity_from_cookies,
    resolve_rt,
)
from studyflow.platforms.xuexitong.runner import (  # noqa: E402
    ChapterQueue,
    HeartbeatTaskRunner,
    RunConfig,
    TaskState,
)
from studyflow.platforms.xuexitong.state import StateStore, TaskSnapshot  # noqa: E402


def make_target(**overrides: object) -> VideoTarget:
    values = dict(
        course_key="100001:200002:300003",
        chapter_id="9001",
        chapter="第一章",
        title="视频任务 A",
        clazz_id="200002",
        course_id="100001",
        cpi="300003",
        job_id="job-001",
        object_id="object-001",
        other_info="nodeId_9001-rt_1",
        duration=600,
        initial_seconds=0,
        dtoken="dtoken-abc",
        rt=0.9,
        userid="12345678",
        fid="1024",
    )
    values.update(overrides)
    return VideoTarget(**values)  # type: ignore[arg-type]


class FakeResponse:
    def __init__(self, status: int = 200, payload: object = None, text: str | None = None) -> None:
        self.status_code = status
        self._payload = payload
        self.text = text if text is not None else (
            "OK" if payload is None else __import__("json").dumps(payload, ensure_ascii=False)
        )

    def json(self) -> object:
        if self._payload is None:
            raise ValueError("no json")
        if self._payload == "BROKEN":
            raise ValueError("broken json")
        return self._payload


class FakeSession:
    def __init__(self, responses: list[object] | None = None, *, on_get=None) -> None:
        self._responses = list(responses or [])
        self.calls: list[dict] = []
        self.on_get = on_get

    def get(self, url: str, *, params: dict, headers: dict, timeout: tuple) -> FakeResponse:
        self.calls.append({"url": url, "params": dict(params), "headers": dict(headers), "timeout": timeout})
        if self.on_get is not None:
            self.on_get(self)
        if self._responses:
            item = self._responses.pop(0)
        else:
            item = FakeResponse(payload={"isPassed": False})
        if isinstance(item, Exception):
            raise item
        return item  # type: ignore[return-value]


class FakeClock:
    def __init__(self, start: float = 1000.0, real_delay: float = 0.0) -> None:
        self.t = start
        self.real_delay = real_delay

    def __call__(self) -> float:
        return self.t

    def sleep(self, seconds: float) -> None:
        self.t += seconds
        if self.real_delay:
            time.sleep(self.real_delay)


def quiet_limiter() -> RateLimiter:
    return RateLimiter(clock=lambda: 0.0, sleeper=lambda _seconds: None)


def make_sender(session: FakeSession, *, limiter=None, clock=None) -> HeartbeatSender:
    return HeartbeatSender(
        session,
        limiter=limiter or quiet_limiter(),
        clock=clock or (lambda: 1000.0),
    )


class TestPacketGeneration(unittest.TestCase):
    def test_enc_matches_upstream_formula(self) -> None:
        target = make_target()
        expected = hashlib.md5(
            f"[200002][12345678][job-001][object-001][600000]"
            f"[{ENC_SALT}][600000][0_600]".encode()
        ).hexdigest()
        self.assertEqual(build_enc("200002", "job-001", "object-001", 600, 600, "12345678"), expected)
        packet = build_completion_packet(target)
        self.assertEqual(packet.params["enc"], expected)
        self.assertNotEqual(
            packet.params["enc"],
            build_enc("200002", "job-001", "object-001", 300, 600, "12345678"),
        )

    def test_completion_packet_claims_full_duration(self) -> None:
        target = make_target()
        packet = build_completion_packet(target, timestamp_ms="1700000000000")
        self.assertEqual(packet.params["playingTime"], 600)
        self.assertEqual(packet.params["duration"], 600)
        self.assertEqual(packet.params["isdrag"], 4)
        self.assertEqual(packet.params["clipTime"], "0_600")
        self.assertEqual(packet.params["dtype"], "Video")
        self.assertEqual(packet.params["view"], "pc")
        self.assertEqual(packet.params["_t"], "1700000000000")
        self.assertTrue(packet.claims_completion)
        self.assertTrue(packet.url.endswith("/300003/dtoken-abc"))

    def test_arbitrary_playing_time_packet(self) -> None:
        target = make_target()
        packet = build_packet(target, 137)
        self.assertEqual(packet.params["playingTime"], 137)
        self.assertEqual(packet.params["isdrag"], 3)
        self.assertFalse(packet.claims_completion)

    def test_params_cover_upstream_fields(self) -> None:
        packet = build_completion_packet(make_target())
        expected = {
            "clazzId", "playingTime", "duration", "clipTime", "objectId",
            "otherInfo", "courseId", "jobid", "userid", "isdrag", "view",
            "enc", "dtype", "rt", "_t",
        }
        self.assertTrue(expected.issubset(packet.params.keys()))
        self.assertEqual(packet.params["rt"], "0.9")
        self.assertEqual(packet.headers["Referer"],
                         "https://mooc1.chaoxing.com/ananas/modules/video/index.html?v=2025-0725-1842")

    def test_optional_face_and_att_fields(self) -> None:
        target = make_target(face_enc="face-enc", att_duration_enc="att-enc", att_duration=610)
        packet = build_completion_packet(target)
        self.assertEqual(packet.params["videoFaceCaptureEnc"], "face-enc")
        self.assertEqual(packet.params["attDurationEnc"], "att-enc")
        self.assertEqual(packet.params["attDuration"], 610)

    def test_rt_resolution(self) -> None:
        self.assertEqual(resolve_rt(make_target(rt=0.9)), "0.9")
        self.assertEqual(resolve_rt(make_target(rt=0.0, other_info="x-rt_d-y")), "0.9")
        self.assertEqual(resolve_rt(make_target(rt=0.0, other_info="x-rt_1-y")), "1")
        self.assertEqual(resolve_rt(make_target(rt=0.0, other_info="plain")), "")

    def test_validation_rejects_bad_targets(self) -> None:
        with self.assertRaises(ValueError):
            build_completion_packet(make_target(duration=0))
        with self.assertRaises(ValueError):
            build_packet(make_target(), 601)
        with self.assertRaises(ValueError):
            build_packet(make_target(), -1)
        with self.assertRaises(ValueError):
            build_completion_packet(make_target(other_info="courseId=1"))
        with self.assertRaises(ValueError):
            build_completion_packet(make_target(), dtype="Slides")
        with self.assertRaises(ValueError):
            identity_from_cookies({"fid": "1024"})

    def test_identity_from_cookies(self) -> None:
        self.assertEqual(identity_from_cookies({"_uid": "42", "fid": "2048"}), ("42", "2048"))
        self.assertEqual(identity_from_cookies({"UID": "43"}), ("43", "1024"))

    def test_public_dict_leaks_no_credentials(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        result = make_sender(session).send(build_completion_packet(make_target()))
        public = result.public_dict()
        serialized = repr(public)
        for secret in ("dtoken-abc", "enc", "12345678", "mooc1.chaoxing.com", "nodeId_9001"):
            self.assertNotIn(secret, serialized)


class TestResponseClassification(unittest.TestCase):
    def test_confirmed(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        result = make_sender(session).send(build_completion_packet(make_target()))
        self.assertEqual(result.state, SendState.CONFIRMED)
        self.assertTrue(result.sent)
        self.assertTrue(result.server_confirmed)
        self.assertTrue(result.completed)
        self.assertEqual(result.http_status, 200)

    def test_reported_is_not_completion(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": False})])
        result = make_sender(session).send(build_completion_packet(make_target()))
        self.assertEqual(result.state, SendState.REPORTED)
        self.assertTrue(result.sent, "本地已发出请求")
        self.assertFalse(result.server_confirmed, "服务端未确认完成")
        self.assertFalse(result.completed)

    def test_forbidden_captcha_session_expired(self) -> None:
        cases = [
            (FakeResponse(status=403, text="blocked"), SendState.FORBIDDEN),
            (FakeResponse(status=200, text="请输入验证码", payload=None), SendState.CAPTCHA),
            (FakeResponse(status=200, text="https://passport2.chaoxing.com/login", payload=None), SendState.SESSION_EXPIRED),
            (FakeResponse(status=500, text="oops"), SendState.HTTP_ERROR),
        ]
        for response, expected in cases:
            with self.subTest(expected=expected):
                result = make_sender(FakeSession([response])).send(build_completion_packet(make_target()))
                self.assertEqual(result.state, expected)
                self.assertFalse(result.server_confirmed)

    def test_protocol_error_and_network_error(self) -> None:
        broken = make_sender(FakeSession([FakeResponse(payload="BROKEN")]))
        self.assertEqual(broken.send(build_completion_packet(make_target())).state, SendState.PROTOCOL_ERROR)
        missing = make_sender(FakeSession([FakeResponse(payload={"result": 1})]))
        self.assertEqual(missing.send(build_completion_packet(make_target())).state, SendState.PROTOCOL_ERROR)
        offline = make_sender(FakeSession([ConnectionError("offline")]))
        result = offline.send(build_completion_packet(make_target()))
        self.assertEqual(result.state, SendState.NETWORK_ERROR)
        self.assertFalse(result.sent)

    def test_legacy_rt_wrapper_does_not_retry_after_forbidden(self) -> None:
        target = make_target(rt=0.0, other_info="plain-rt_1")
        session = FakeSession([
            FakeResponse(status=403, text="blocked"),
            FakeResponse(payload={"isPassed": True}),
        ])
        result = make_sender(session).send_with_rt_fallback(target, 600, completion=True)
        self.assertEqual(result.state, SendState.FORBIDDEN)
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(session.calls[0]["params"]["rt"], "1")
        self.assertEqual(result.attempts, 1)
        self.assertFalse(result.server_confirmed)

    def test_forbidden_retry_configuration_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            RunConfig(max_forbidden_retries=1).validate()

    def test_cancelled_rate_wait_does_not_consume_future_send_slot(self) -> None:
        clock = FakeClock()
        cancel = threading.Event()
        waits: list[float] = []

        def sleeper(seconds: float) -> None:
            waits.append(seconds)
            if len(waits) == 1:
                cancel.set()

        limiter = RateLimiter(2.0, clock=clock, sleeper=sleeper)
        self.assertFalse(limiter.limit_rate(random_time=False, cancel_event=cancel))
        self.assertTrue(limiter.limit_rate(random_time=False))
        self.assertEqual(waits, [2.0, 2.0],
                         "a cancelled request must not reserve an extra interval")


    def test_rate_limiter_spacing(self) -> None:
        clock = FakeClock()
        waits: list[float] = []
        limiter = RateLimiter(2.0, clock=clock, sleeper=waits.append)
        limiter.limit_rate(random_time=False)
        limiter.limit_rate(random_time=False)
        self.assertGreaterEqual(sum(waits), 2.0)


class TestRunner(unittest.TestCase):
    def test_readback_first_observation_is_baseline_not_progress(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus

        readbacks = iter([300, 300, 310, 295])
        def read_status(_target):
            return VideoStatus("object-001", "test-token", 600, next(readbacks), False)

        clock = FakeClock()
        session = FakeSession([])
        runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                     RunConfig(status_provider=read_status), clock=clock, sleeper=clock.sleep)
        with unittest.mock.patch("studyflow.platforms.xuexitong.runner.time.time", return_value=42):
            runner._calibrate_from_server()
            self.assertEqual(runner.snapshot.server_play_time, 300)
            self.assertEqual(runner.snapshot.progress_seen_at, 0)
            runner._calibrate_from_server()
            self.assertEqual(runner.snapshot.progress_seen_at, 0)
            runner._calibrate_from_server()
            self.assertEqual(runner.snapshot.progress_seen_at, 42)
            runner._calibrate_from_server()
            self.assertEqual(runner.snapshot.server_play_time, 295)
            self.assertEqual(runner.snapshot.progress_seen_at, 42)
        self.assertEqual(session.calls, [])

    def test_first_confirmation_time_and_source_are_not_split_by_later_readback(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus

        def read_status(_target):
            return VideoStatus("object-001", "test-token", 600, 600, True)

        clock = FakeClock()
        session = FakeSession([])
        runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                     RunConfig(status_provider=read_status, verify_after_run=True),
                                     clock=clock, sleeper=clock.sleep)
        # Seed the earlier observed confirmation; exercise only the subsequent read-only path.
        runner._snapshot.server_confirmed = True
        runner._snapshot.confirmed_at = 10
        runner._snapshot.confirmation_source = "write_response"
        with unittest.mock.patch("studyflow.platforms.xuexitong.runner.time.time", return_value=42):
            self.assertTrue(runner._verify_at_end("user_stopped"))
        self.assertEqual(runner.snapshot.confirmed_at, 10)
        self.assertEqual(runner.snapshot.confirmation_source, "write_response")
        self.assertEqual(session.calls, [])

    def test_instant_completion_confirmed(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        clock = FakeClock()
        config = RunConfig(instant_complete=True, heartbeat_interval_video_seconds=30,
                           tick_seconds=10, max_ticks=8, speed=1.0)
        runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                     config, clock=clock, sleeper=clock.sleep)
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertTrue(snapshot.server_confirmed)
        self.assertTrue(snapshot.confirmed)
        self.assertEqual(session.calls[0]["params"]["playingTime"], 600)
        self.assertEqual(session.calls[0]["params"]["isdrag"], 4)

    def test_unconfirmed_instant_completion_does_not_report_success(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": False})])
        clock = FakeClock()
        config = RunConfig(instant_complete=True, heartbeat_interval_video_seconds=30,
                           tick_seconds=10, max_ticks=4, speed=1.0)
        runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                     config, clock=clock, sleeper=clock.sleep)
        snapshot = runner.start()
        self.assertNotEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertFalse(snapshot.confirmed)
        self.assertFalse(snapshot.server_confirmed)
        self.assertEqual(snapshot.last_send_state, SendState.REPORTED.value)

    def test_completion_requires_end_checkpoint_and_server_confirmation(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        clock = FakeClock()
        config = RunConfig(heartbeat_interval_video_seconds=30, tick_seconds=10,
                           max_ticks=8, speed=1.0)
        runner = HeartbeatTaskRunner(make_target(initial_seconds=600),
                                     make_sender(session, clock=clock), config,
                                     clock=clock, sleeper=clock.sleep)
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertTrue(snapshot.server_confirmed)
        self.assertTrue(snapshot.confirmed)
        self.assertEqual(session.calls[0]["params"]["playingTime"], 600)
        self.assertEqual(session.calls[0]["params"]["isdrag"], 4)
        self.assertEqual(snapshot.confirmation_source, "write_response")

    def test_unconfirmed_end_checkpoint_never_reports_completed(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": False})])
        clock = FakeClock()
        config = RunConfig(heartbeat_interval_video_seconds=30, tick_seconds=10,
                           max_ticks=4, speed=1.0, completion_rounds=1)
        runner = HeartbeatTaskRunner(make_target(initial_seconds=600),
                                     make_sender(session, clock=clock), config,
                                     clock=clock, sleeper=clock.sleep)
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.INTERRUPTED.value)
        self.assertFalse(snapshot.confirmed)
        self.assertFalse(snapshot.server_confirmed)
        self.assertEqual(snapshot.last_send_state, SendState.REPORTED.value)

    def test_completion_probe_does_not_pollute_local_progress(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": False}) for _ in range(12)])
        clock = FakeClock()
        config = RunConfig(instant_complete=True, heartbeat_interval_video_seconds=30,
                           tick_seconds=10, max_ticks=4, speed=1.0)
        runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                     config, clock=clock, sleeper=clock.sleep)
        runner.start()
        self.assertEqual(session.calls[0]["params"]["isdrag"], 4)
        self.assertEqual(session.calls[0]["params"]["playingTime"], 600)
        self.assertLess(session.calls[1]["params"]["playingTime"], 600)
        self.assertGreater(session.calls[1]["params"]["playingTime"], 0)

    def test_speed_changes_reported_playing_time(self) -> None:
        for speed, expected_seconds in [(1.0, 30), (2.0, 40)]:
            with self.subTest(speed=speed):
                session = FakeSession([FakeResponse(payload={"isPassed": False})])
                clock = FakeClock()
                config = RunConfig(speed=speed,
                                   heartbeat_interval_video_seconds=30,
                                   tick_seconds=10, max_ticks=4)
                runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                             config, clock=clock, sleeper=clock.sleep)
                runner.start()
                self.assertEqual(session.calls[0]["params"]["playingTime"], expected_seconds)

    def test_config_validation(self) -> None:
        # 速度范围已对齐 settings.py v1（0.25–2.0），0.5 是合法值
        for bad in (dict(speed=0.1), dict(speed=2.5),
                    dict(heartbeat_interval_video_seconds=10),
                    dict(heartbeat_interval_video_seconds=120),
                    dict(max_workers=0), dict(max_workers=5), dict(dtype="Slides")):
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    RunConfig(**bad).validate()

    def test_pause_resume_stop(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": False})])
        clock = FakeClock(real_delay=0.003)
        first_packet = threading.Event()

        def on_event(name: str, _payload: dict) -> None:
            if name == "heartbeat.sent":
                first_packet.set()

        config = RunConfig(heartbeat_interval_video_seconds=30,
                           tick_seconds=1, speed=1.0)
        runner = HeartbeatTaskRunner(make_target(initial_seconds=600), make_sender(session, clock=clock),
                                     config, on_event=on_event, clock=clock, sleeper=clock.sleep)
        thread = threading.Thread(target=runner.start, daemon=True)
        thread.start()
        self.assertTrue(first_packet.wait(timeout=2), "首包未在 2s 内发出")
        runner.pause()
        self.assertEqual(runner.state, TaskState.PAUSED.value)
        runner.resume()
        self.assertEqual(runner.state, TaskState.RUNNING.value)
        runner.stop()
        thread.join(timeout=3)
        self.assertEqual(runner.state, TaskState.STOPPED.value)
        self.assertFalse(runner.snapshot.confirmed)

    def test_stop_interrupts_serialized_read_only_status_spacing_wait(self) -> None:
        from studyflow.platforms.xuexitong.pacing import status_provider_from_session
        from studyflow.platforms.xuexitong.service import _SerializedSession
        inner = FakeSession([])
        session = _SerializedSession(inner, min_interval=1.0)
        session._last_get_started = time.monotonic()
        runner = HeartbeatTaskRunner(
            make_target(), make_sender(FakeSession([])),
            RunConfig(status_provider=status_provider_from_session(session)),
        )
        results = []
        worker = threading.Thread(
            target=lambda: results.append(
                runner._read_server_status("heartbeat.test_unavailable")
            ),
            daemon=True,
        )
        worker.start()
        time.sleep(0.05)
        runner.stop()
        worker.join(0.5)
        self.assertFalse(worker.is_alive(),
                         "stop must interrupt a queued read-only status refresh")
        self.assertEqual(results, [None])
        self.assertEqual(inner.calls, [])


    def test_sender_cancellation_interrupts_serialized_session_spacing_wait(self) -> None:
        from studyflow.platforms.xuexitong.service import _SerializedSession
        inner = FakeSession([])
        session = _SerializedSession(inner, min_interval=1.0)
        session._last_get_started = time.monotonic()
        sender = HeartbeatSender(session, limiter=quiet_limiter())
        cancel = threading.Event()
        results = []
        worker = threading.Thread(
            target=lambda: results.append(sender.send(
                build_packet(make_target(), 30), cancel_event=cancel,
            )),
            daemon=True,
        )
        worker.start()
        time.sleep(0.05)
        cancel.set()
        worker.join(0.5)
        self.assertFalse(worker.is_alive(),
                         "stop must interrupt the serialized-session spacing wait")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0].state, SendState.CANCELLED)
        self.assertEqual(inner.calls, [])

    def test_sender_cancellation_interrupts_serialized_session_lock_wait(self) -> None:
        from studyflow.platforms.xuexitong.service import _SerializedSession
        inner = FakeSession([])
        session = _SerializedSession(inner, min_interval=0.0)
        sender = HeartbeatSender(session, limiter=quiet_limiter())
        session._lock.acquire()
        cancel = threading.Event()
        results = []
        worker = threading.Thread(
            target=lambda: results.append(sender.send(
                build_packet(make_target(), 30), cancel_event=cancel,
            )),
            daemon=True,
        )
        try:
            worker.start()
            time.sleep(0.05)
            cancel.set()
            worker.join(0.5)
            self.assertFalse(worker.is_alive(),
                             "stop must interrupt waiting for the serialized-session lock")
            self.assertEqual(len(results), 1)
            self.assertEqual(results[0].state, SendState.CANCELLED)
            self.assertEqual(inner.calls, [])
        finally:
            session._lock.release()
            worker.join(1)


    def test_sender_cancellation_interrupts_waiting_for_shared_send_lock(self) -> None:
        from studyflow.platforms.xuexitong.heartbeat import HeartbeatSender
        session = FakeSession([])
        sender = make_sender(session)
        sender._send_lock.acquire()
        cancel = threading.Event()
        started = threading.Event()
        results = []

        def send_while_lock_is_held() -> None:
            started.set()
            results.append(sender.send(
                build_packet(make_target(), 30), cancel_event=cancel,
            ))

        worker = threading.Thread(target=send_while_lock_is_held, daemon=True)
        try:
            worker.start()
            self.assertTrue(started.wait(1))
            time.sleep(0.05)
            cancel.set()
            worker.join(0.5)
            self.assertFalse(worker.is_alive(),
                             "cancelled sender must not remain blocked on the shared lock")
            self.assertEqual(len(results), 1)
            self.assertEqual(results[0].state, SendState.CANCELLED)
            self.assertFalse(results[0].sent)
            self.assertEqual(session.calls, [])
        finally:
            sender._send_lock.release()
            worker.join(1)


    def test_sender_cancellation_during_rate_limit_skips_http_request(self) -> None:
        from studyflow.platforms.xuexitong.heartbeat import HeartbeatSender, RateLimiter
        session = FakeSession([])
        sender = HeartbeatSender(session, limiter=RateLimiter(0.5))
        cancel = threading.Event()
        results = []

        worker = threading.Thread(
            target=lambda: results.append(sender.send(build_packet(make_target(), 30),
                                                      cancel_event=cancel)),
            daemon=True,
        )
        worker.start()
        time.sleep(0.03)
        cancel.set()
        worker.join(2)
        self.assertFalse(worker.is_alive())
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0].state, SendState.CANCELLED)
        self.assertFalse(results[0].sent)
        self.assertEqual(session.calls, [])

    def test_queue_cancellation_interrupts_runner_rate_wait(self) -> None:
        from studyflow.platforms.xuexitong.heartbeat import HeartbeatSender, RateLimiter
        cancel = threading.Event()
        session = FakeSession([])
        sender = HeartbeatSender(session, limiter=RateLimiter(0.5))
        runner = HeartbeatTaskRunner(
            make_target(initial_seconds=600), sender, RunConfig(),
            cancel_event=cancel,
        )
        thread = threading.Thread(target=runner.start, daemon=True)
        thread.start()
        time.sleep(0.03)
        cancel.set()
        thread.join(2)
        self.assertFalse(thread.is_alive())
        self.assertEqual(runner.state, TaskState.STOPPED.value)
        self.assertEqual(session.calls, [])


    def test_stop_during_forbidden_response_skips_recovery_read(self) -> None:
        entered = threading.Event()
        release = threading.Event()
        status_calls = []

        def on_get(_session):
            entered.set()
            release.wait(2)

        def provider(_target):
            status_calls.append(True)
            return None

        session = FakeSession([FakeResponse(status=403, text="blocked")], on_get=on_get)
        clock = FakeClock()
        runner = HeartbeatTaskRunner(
            make_target(initial_seconds=600), make_sender(session, clock=clock),
            RunConfig(status_provider=provider,
                      verify_after_run=False),
            clock=clock, sleeper=clock.sleep,
        )
        thread = threading.Thread(target=runner.start, daemon=True)
        thread.start()
        self.assertTrue(entered.wait(2))
        runner.stop()
        release.set()
        thread.join(3)
        self.assertFalse(thread.is_alive())
        self.assertEqual(runner.state, TaskState.STOPPED.value)
        self.assertEqual(len(session.calls), 1)
        # One initial read-only calibration is expected; stop must skip the 403 recovery read.
        self.assertEqual(status_calls, [True])


    def test_failed_network_call_is_not_counted_as_sent(self) -> None:
        target = make_target()
        session = FakeSession([OSError("offline")])
        runner = HeartbeatTaskRunner(target, make_sender(session), RunConfig())
        runner._send(build_packet(target, 12))
        self.assertEqual(runner.snapshot.sent_count, 0)
        self.assertEqual(runner.snapshot.last_send_state, SendState.NETWORK_ERROR.value)

    def test_state_persistence_is_scoped_by_account(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            store = StateStore(os.path.join(folder, "state.json"))
            first = TaskSnapshot(task_id="same", account_marker="account-a",
                                 course_key="course", run_id="r1", playing_time=40)
            second = TaskSnapshot(task_id="same", account_marker="account-b",
                                  course_key="course", run_id="r2", playing_time=4)
            store.save(first)
            store.save(second)
            self.assertEqual(store.load("same", "account-a").playing_time, 40)
            self.assertEqual(store.load("same", "account-b").playing_time, 4)
            self.assertIsNone(store.load("same", "unknown"))
            self.assertEqual(len(store.list_by_course("course", "account-a")), 1)
            self.assertEqual(len(store.list_by_run("r2", "account-a")), 0)
            raw = Path(store.path).read_text(encoding="utf-8")
            self.assertNotIn("dtoken", raw)

    def test_corrupt_state_file_is_quarantined_before_replacement(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "state.json")
            Path(path).write_text("{broken-json", encoding="utf-8")
            store = StateStore(path)
            store.save(TaskSnapshot(task_id="safe-task", course_key="course", duration=60))
            backups = list(Path(folder).glob("state.json.corrupt-*"))
            self.assertEqual(len(backups), 1)
            self.assertEqual(backups[0].read_text(encoding="utf-8"), "{broken-json")
            self.assertEqual(store.load("safe-task").task_id, "safe-task")

    def test_state_store_loads_v2_without_inventing_confirmation_source(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "state.json")
            legacy = TaskSnapshot(task_id="legacy-v2", course_key="c1").to_dict()
            legacy.pop("confirmation_source", None)
            legacy["version"] = 2
            Path(path).write_text(json.dumps({"legacy-v2": legacy}), encoding="utf-8")
            snapshot = StateStore(path).load("legacy-v2")
            self.assertIsNotNone(snapshot)
            self.assertEqual(snapshot.confirmation_source, "none")


    def test_state_store_loads_v1_with_safe_defaults(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "state.json")
            legacy = {
                "version": 1, "task_id": "legacy-v1", "course_key": "c1",
                "chapter_id": "ch1", "chapter": "第一章", "title": "视频",
                "object_id": "obj", "job_id": "job", "duration": 100,
                "playing_time": 30, "speed": 1.0, "state": "running",
                "last_send_state": "reported", "sent_count": 2,
                "confirmed": False, "attempts": 2, "updated_at": 100.0,
            }
            Path(path).write_text(json.dumps({"legacy-v1": legacy}), encoding="utf-8")
            snapshot = StateStore(path).load("legacy-v1")
            self.assertIsNotNone(snapshot)
            self.assertEqual(snapshot.run_id, "")
            self.assertEqual(snapshot.server_play_time, 0)
            self.assertEqual(snapshot.confirmation_source, "none")
            self.assertEqual(snapshot.playing_time, 30)

    def test_invalid_snapshot_schema_is_ignored(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "state.json")
            Path(path).write_text(json.dumps({
                "bad": {"version": 2, "task_id": "bad", "duration": True,
                        "playing_time": 0, "server_play_time": 0, "speed": 1.0},
                "overflow": {"version": 1, "task_id": "overflow",
                             "updated_at": 10 ** 400},
            }), encoding="utf-8")
            self.assertEqual(StateStore(path).list_all(), [])

    def test_state_persistence_and_resume(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            store = StateStore(os.path.join(folder, "state.json"))
            session = FakeSession([FakeResponse(payload={"isPassed": False})])
            clock = FakeClock()
            config = RunConfig(heartbeat_interval_video_seconds=30,
                               tick_seconds=10, max_ticks=3, speed=2.0)
            runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                         config, store=store, clock=clock, sleeper=clock.sleep)
            snapshot = runner.start()
            loaded = store.load(snapshot.task_id)
            self.assertIsNotNone(loaded)
            self.assertGreaterEqual(loaded.playing_time, 40)
            self.assertEqual(loaded.last_send_state, SendState.REPORTED.value)
            self.assertEqual(loaded.speed, 2.0)
            self.assertTrue(loaded.resumable)
            raw = Path(store.path).read_text(encoding="utf-8")
            for secret in ("dtoken-abc", "12345678", "d_yHJ"):
                self.assertNotIn(secret, raw)

            resumed = HeartbeatTaskRunner(
                make_target(), make_sender(FakeSession(), clock=clock), config,
                store=store, clock=clock, sleeper=clock.sleep,
                resume_playing_time=loaded.playing_time,
            )
            self.assertEqual(resumed.snapshot.playing_time, loaded.playing_time)
            store.clear(snapshot.task_id)
            self.assertIsNone(store.load(snapshot.task_id))


    def test_state_store_reconciles_orphaned_tasks_and_keeps_server_confirmed(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            store = StateStore(os.path.join(folder, "state.json"))
            store.save(TaskSnapshot(task_id="running", course_key="c1", state="running", updated_at=100))
            store.save(TaskSnapshot(task_id="paused", course_key="c1", state="paused", updated_at=100))
            store.save(TaskSnapshot(task_id="confirmed", course_key="c1", state="running",
                                    server_confirmed=True, updated_at=100))
            changed = store.interrupt_orphaned(now=200)
            self.assertEqual(changed, 3)
            self.assertEqual(store.load("running").state, TaskState.INTERRUPTED.value)
            self.assertEqual(store.load("paused").state, TaskState.INTERRUPTED.value)
            confirmed = store.load("confirmed")
            self.assertEqual(confirmed.state, TaskState.SUCCEEDED.value)
            self.assertTrue(confirmed.confirmed)
            self.assertEqual(confirmed.confirmation_source, "none")
            self.assertEqual(confirmed.end_reason, "server_confirmed_before_restart")

    def test_legacy_local_confirmation_does_not_invent_readback_provenance(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            store = StateStore(os.path.join(folder, "state.json"))
            store.save(TaskSnapshot(task_id="legacy", course_key="c1", state="running",
                                    confirmed=True, server_confirmed=False))
            store.interrupt_orphaned(now=200)
            snapshot = store.load("legacy")
            self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
            self.assertTrue(snapshot.confirmed)
            self.assertFalse(snapshot.server_confirmed)
            self.assertEqual(snapshot.confirmation_source, "none")
            self.assertEqual(snapshot.end_reason, "local_confirmation_before_restart")

    def test_state_store_prunes_old_terminal_history_but_keeps_active(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            store = StateStore(os.path.join(folder, "state.json"))
            now = time.time()
            store.save(TaskSnapshot(task_id="old", course_key="c1", state="succeeded",
                                    updated_at=now - 1))
            store.save(TaskSnapshot(task_id="active", course_key="c1", state="running",
                                    updated_at=now - 1))
            removed = store.prune_terminal(now=now + 181 * 86400, retention_days=180)
            self.assertEqual(removed, 1)
            self.assertIsNone(store.load("old"))
            self.assertEqual(store.load("active").state, "running")


    def test_state_pruning_handles_malformed_timestamps_without_dropping_active(self) -> None:
        data = {
            "bad-string": {"state": "succeeded", "updated_at": "not-a-timestamp"},
            "bad-nan": {"state": "failed", "updated_at": float("nan")},
            "overflow": {"state": "failed", "updated_at": 10 ** 400},
            "valid": {"state": "stopped", "updated_at": 10},
            "active": {"state": "running", "updated_at": "bad"},
        }
        StateStore._prune_data(data, now=100, retention_days=1, max_records=2)
        self.assertLessEqual(len(data), 2)
        self.assertIn("active", data)
        self.assertTrue(all(
            record["state"] not in {"succeeded", "failed", "stopped", "interrupted"}
            or isinstance(record.get("updated_at"), (int, float))
            for record in data.values()
        ))

    def test_stop_during_inflight_send_keeps_stop_state_and_server_evidence(self) -> None:
        entered = threading.Event()
        release = threading.Event()

        def on_get(_session):
            entered.set()
            release.wait(2)

        session = FakeSession([FakeResponse(payload={"isPassed": True})], on_get=on_get)
        clock = FakeClock()
        runner = HeartbeatTaskRunner(
            make_target(initial_seconds=600), make_sender(session, clock=clock),
            RunConfig(verify_after_run=False), clock=clock, sleeper=clock.sleep,
        )
        thread = threading.Thread(target=runner.start, daemon=True)
        thread.start()
        self.assertTrue(entered.wait(2))
        runner.stop()
        release.set()
        thread.join(3)
        self.assertFalse(thread.is_alive())
        self.assertEqual(runner.state, TaskState.STOPPED.value)
        self.assertTrue(runner.snapshot.server_confirmed)
        self.assertFalse(runner.snapshot.confirmed)


class TestChapterQueue(unittest.TestCase):
    @staticmethod
    def queue_config(**overrides: object) -> RunConfig:
        values = dict(max_ticks=6, tick_seconds=0.01,
                      heartbeat_interval_video_seconds=30, max_workers=1)
        values.update(overrides)
        return RunConfig(**values)  # type: ignore[arg-type]

    def test_chapter_order_and_no_duplicate_submit(self) -> None:
        targets = [make_target(object_id="v1", job_id="j1", initial_seconds=600),
                   make_target(object_id="v2", job_id="j2", initial_seconds=600)]
        session = FakeSession([FakeResponse(payload={"isPassed": True}),
                               FakeResponse(payload={"isPassed": True})])
        queue = ChapterQueue(make_sender(session), self.queue_config())
        self.assertTrue(queue.submit_chapter("c1", targets))
        self.assertFalse(queue.submit_chapter("c1", targets))
        results = queue.run()
        self.assertEqual(len(results), 2)
        self.assertEqual([c["params"]["objectId"] for c in session.calls], ["v1", "v2"])
        self.assertTrue(all(s.state == TaskState.SUCCEEDED.value for s in results.values()))

    def test_pause_before_queue_start_blocks_all_chapters(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        queue = ChapterQueue(
            make_sender(session),
            self.queue_config(max_workers=1),
        )
        queue.submit_chapter("c1", [make_target(object_id="later", job_id="j-later", initial_seconds=600)])
        queue.pause_all()
        results = {}

        def execute() -> None:
            results.update(queue.run())

        thread = threading.Thread(target=execute, daemon=True)
        thread.start()
        try:
            time.sleep(0.08)
            self.assertEqual(session.calls, [], "暂停时不得启动队列中的章节")
            self.assertTrue(thread.is_alive())
        finally:
            queue.resume_all()
            thread.join(3)
        self.assertFalse(thread.is_alive())
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(len(results), 1)

    def test_stop_wakes_queued_pause_without_network_work(self) -> None:
        session = FakeSession([])
        queue = ChapterQueue(make_sender(session), self.queue_config())
        queue.submit_chapter("c1", [make_target(object_id="later", job_id="j-later")])
        queue.pause_all()
        thread = threading.Thread(target=queue.run, daemon=True)
        thread.start()
        try:
            time.sleep(0.05)
            queue.stop_all()
            thread.join(3)
        finally:
            queue.resume_all()
        self.assertFalse(thread.is_alive())
        self.assertEqual(session.calls, [])

    def test_chapters_run_concurrently(self) -> None:
        barrier = threading.Barrier(2, timeout=3)
        started: list[str] = []
        lock = threading.Lock()
        original_start = HeartbeatTaskRunner.start

        def observe_start(runner: HeartbeatTaskRunner):
            with lock:
                started.append(runner.target.object_id)
            # Observe worker concurrency before the shared sender serializes session I/O.
            barrier.wait()
            return original_start(runner)

        session = FakeSession([FakeResponse(payload={"isPassed": True}),
                               FakeResponse(payload={"isPassed": True})])
        queue = ChapterQueue(make_sender(session), self.queue_config(max_workers=2))
        queue.submit_chapter("c1", [make_target(object_id="v1", job_id="j1", initial_seconds=600)])
        queue.submit_chapter("c2", [make_target(object_id="v2", job_id="j2", initial_seconds=600)])
        with unittest.mock.patch.object(HeartbeatTaskRunner, "start", observe_start):
            results = queue.run()
        self.assertEqual(set(started), {"v1", "v2"},
                         "两个独立章节必须并发启动")
        self.assertEqual(len(started), 2)
        self.assertEqual(len(results), 2)

    def test_failure_isolation(self) -> None:
        session = FakeSession([FakeResponse(status=500, text="server error"),
                               FakeResponse(payload={"isPassed": True})])
        events: list[str] = []
        clock = FakeClock()
        config = RunConfig(
            tick_seconds=30.0,
            heartbeat_interval_video_seconds=30.0,
            max_workers=1,
            max_network_retries=0,
            verify_after_run=False,
        )
        queue = ChapterQueue(
            make_sender(session, clock=clock), config,
            on_event=lambda name, _payload: events.append(name),
            clock=clock,
            sleeper=clock.sleep,
        )
        queue.submit_chapter("c1", [make_target(object_id="v1", job_id="j1")])
        queue.submit_chapter("c2", [make_target(object_id="v2", job_id="j2")])
        results = queue.run()
        self.assertEqual(len(results), 2)
        states = {s.task_id: s.state for s in results.values()}
        self.assertIn(TaskState.FAILED.value, states.values())
        self.assertIn(TaskState.SUCCEEDED.value, states.values())


class TestSidecarService(unittest.TestCase):
    def make_service(self, folder: str, targets: list, responses: list):
        from studyflow.platforms.xuexitong.service import XuexitongHeartbeatService

        session = FakeSession(responses)
        clock = FakeClock()
        return XuexitongHeartbeatService(
            os.path.join(folder, "state.json"),
            session_factory=lambda: session,
            targets_provider=lambda _key: targets,
            clock=clock,
            sleeper=lambda _seconds: None,
        )

    def test_service_status_and_logs_are_scoped_by_current_account(self) -> None:
        from studyflow.platforms.xuexitong import credentials
        from studyflow.platforms.xuexitong.service import XuexitongHeartbeatService

        with tempfile.TemporaryDirectory() as folder:
            service = XuexitongHeartbeatService(
                os.path.join(folder, "state.json"),
                targets_provider=lambda _key: [],
            )
            account_a = {"_uid": "account-a", "fid": "1024"}
            account_b = {"_uid": "account-b", "fid": "1024"}
            with unittest.mock.patch.object(credentials, "load", return_value=account_a):
                marker_a = service._current_account_marker()
                service.store.save(TaskSnapshot(
                    task_id="account-a-task", run_id="run-a",
                    account_marker=marker_a, course_key="c1", state="interrupted",
                ))
                service._account_marker = marker_a
                service._course_key = "c1"
                service._run_id = "run-a"
                service._record("account.a.event", {})
                status_a = service.status("c1")
                logs_a = service.logs()
            with unittest.mock.patch.object(credentials, "load", return_value=account_b):
                status_b = service.status("c1")
                logs_b = service.logs()

            self.assertEqual(status_a["task_count"], 1)
            self.assertEqual(status_a["tasks"][0]["task_id"], "account-a-task")
            self.assertEqual([event["event"] for event in logs_a["events"]], ["account.a.event"])
            self.assertEqual(status_b["task_count"], 0)
            self.assertEqual(logs_b["events"], [])
            # The account identifier is intentionally present in this account's task ID.
            # Only the pseudonymous marker must never cross the public IPC boundary.
            self.assertNotIn(marker_a, repr(status_a) + repr(logs_a) + repr(status_b) + repr(logs_b))
            self.assertNotIn("account-a", repr(status_b) + repr(logs_b))

    def test_start_status_logs_and_public_output(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            targets = [
                make_target(object_id="v1", job_id="j1", chapter_id="c1", initial_seconds=600),
                make_target(object_id="v2", job_id="j2", chapter_id="c2", initial_seconds=600),
            ]
            service = self.make_service(
                folder, targets,
                [FakeResponse(payload={"isPassed": True}), FakeResponse(payload={"isPassed": True})],
            )
            started = service.handle("xuexitong.heartbeat.start", {
                "course_key": "100001:200002:300003", "speed": 1.5, "jobs": 2,
                  # The end checkpoint is already server-calibrated.
            })
            self.assertTrue(started["ok"])
            self.assertTrue(started["preparing"])
            self.assertEqual(started["task_count"], 0)
            self.assertEqual(started["speed"], 1.5)

            self.assertTrue(service.wait(5), "后台队列未在 5s 内结束")
            status = service.handle("xuexitong.heartbeat.status")
            self.assertEqual(status["task_count"], 2)
            self.assertEqual(status["queue"]["total_chapters"], 2)
            self.assertFalse(status["running"])
            self.assertEqual(status["config"]["speed"], 1.5)
            self.assertEqual(status["config"]["jobs"], 2)
            self.assertEqual(status["heartbeats"]["server_confirmed"], 2)
            self.assertTrue(all(task["server_confirmed"] for task in status["tasks"]))
            self.assertTrue(all(task["state"] == "succeeded" for task in status["tasks"]))

            logs = service.handle("xuexitong.heartbeat.logs", {"limit": 20})
            names = [entry["event"] for entry in logs["events"]]
            self.assertIn("service.started", names)
            self.assertIn("heartbeat.sent", names)
            self.assertIn("service.finished", names)

            serialized = repr(started) + repr(status) + repr(logs)
            for secret in ("dtoken-abc", "12345678", "mooc1.chaoxing.com", "d_yHJ"):
                self.assertNotIn(secret, serialized)

    def test_ipc_error_codes(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            service = self.make_service(folder, [], [])
            self.assertEqual(
                service.handle("xuexitong.heartbeat.start", {})["error"],
                "XUEXITONG_COURSE_REQUIRED",
            )
            self.assertEqual(
                service.handle("nope", {})["error"],
                "XUEXITONG_UNKNOWN_OPERATION",
            )
            self.assertEqual(
                service.handle("xuexitong.heartbeat.start", {
                    "course_key": "1:2:3", "speed": 9.0,
                })["error"],
                "XUEXITONG_INVALID_PARAMETER",
            )
            started = service.handle("xuexitong.heartbeat.start", {
                "course_key": "1:2:3", "instant_complete": True,
            })
            self.assertTrue(started["ok"])
            self.assertTrue(started["instant_complete"])
            self.assertTrue(service.wait(2))
            self.assertEqual(
                service.handle("xuexitong.heartbeat.pause", {})["error"],
                "XUEXITONG_NO_ACTIVE_TASK",
            )
            self.assertTrue(service.handle("xuexitong.heartbeat.status")["ok"])

    def test_stop_during_background_discovery(self) -> None:
        from threading import Event
        from studyflow.platforms.xuexitong.service import XuexitongHeartbeatService

        with tempfile.TemporaryDirectory() as folder:
            entered = Event()
            release = Event()
            session = FakeSession([FakeResponse(payload={"isPassed": True})])

            def discover(_key):
                entered.set()
                release.wait(2)
                return [make_target(object_id="v1", job_id="j1")]

            service = XuexitongHeartbeatService(
                os.path.join(folder, "state.json"),
                session_factory=lambda: session,
                targets_provider=discover,
                clock=FakeClock(),
                sleeper=lambda _seconds: None,
            )
            started = service.handle("xuexitong.heartbeat.start", {
                "course_key": "1:2:3", 
            })
            self.assertTrue(started["ok"])
            self.assertTrue(entered.wait(2), "后台任务发现没有启动")
            pause = service.handle("xuexitong.heartbeat.pause", {"run_id": started["run_id"]})
            self.assertEqual(pause["error"], "XUEXITONG_TASK_PREPARING")
            stopped = service.handle("xuexitong.heartbeat.stop", {"run_id": started["run_id"]})
            self.assertTrue(stopped["ok"])
            release.set()
            self.assertTrue(service.wait(5))
            self.assertFalse(service.handle("xuexitong.heartbeat.status")["running"])
            self.assertEqual(session.calls, [])

    def test_empty_discovery_is_not_reported_as_a_started_queue(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            service = self.make_service(folder, [], [])
            started = service.handle("xuexitong.heartbeat.start", {"course_key": "1:2:3"})
            self.assertTrue(started["ok"])
            self.assertTrue(service.wait(5))
            status = service.handle("xuexitong.heartbeat.status")
            self.assertFalse(status["running"])
            self.assertEqual(status["preparation_error"], "XUEXITONG_NO_PENDING_VIDEO_TASKS")
            self.assertEqual(status["task_count"], 0)


class TestPacingAndParsing(unittest.TestCase):
    """审计整改：统一解析、随机节奏、只读状态校准。"""

    def test_marg_parser_handles_nested_json_and_quoted_brace(self) -> None:
        from studyflow.platforms.xuexitong.taskparse import (
            extract_marg_payload, iter_media_cards,
        )
        html = (
            '<script>var mArg = {"attachments":[{"type":"video","objectId":"o1",'
            '"jobid":"j1","property":{"name":"a};b","rt":0.9},'
            '"otherInfo":"nodeId_1-rt_1&x=2"}],"defaults":{"k":"v"}}; </script>'
        )
        payload = extract_marg_payload(html)
        self.assertIsInstance(payload, dict)
        cards = list(iter_media_cards(payload))
        self.assertEqual(len(cards), 1)
        self.assertEqual(cards[0]["object_id"], "o1")
        self.assertEqual(cards[0]["title"], "a};b")
        self.assertEqual(cards[0]["other_info"], "nodeId_1-rt_1")
        # 旧的浅正则会在字符串里的 '};' 处截断
        shallow = re.search(r"\bmArg\s*=\s*(\{.*?\})\s*;", html, re.S)
        self.assertIsNotNone(shallow)
        with self.assertRaises(json.JSONDecodeError):
            json.loads(shallow.group(1))  # type: ignore[union-attr]
        # mArg 赋值不带分号时浅正则只能截到字符串里的 '};'，平衡解析仍读完整对象
        no_semicolon = html.replace("}}; </script>", "}} </script>")
        self.assertEqual(len(list(iter_media_cards(extract_marg_payload(no_semicolon)))), 1)
        shallow2 = re.search(r"\bmArg\s*=\s*(\{.*?\})\s*;", no_semicolon, re.S)
        self.assertIsNotNone(shallow2)
        with self.assertRaises(json.JSONDecodeError):
            json.loads(shallow2.group(1))  # type: ignore[union-attr]

    def test_stringified_marg_and_field_aliases(self) -> None:
        from studyflow.platforms.xuexitong.taskparse import (
            extract_marg_payload, iter_media_cards,
        )
        payload = extract_marg_payload(
            "mArg = '{\"attachments\":[{\"type\":\"Video\",\"objectid\":\"o2\","
            "\"property\":{\"jobid\":\"j2\",\"name\":\"任务二\"},\"playTime\":30000}]}';"
        )
        self.assertIsInstance(payload, dict)
        cards = list(iter_media_cards(payload))
        self.assertEqual(len(cards), 1)
        self.assertEqual(cards[0]["object_id"], "o2")
        self.assertEqual(cards[0]["job_id"], "j2")
        self.assertEqual(cards[0]["play_time_ms"], 30000)

    def test_random_interval_matches_upstream_range(self) -> None:
        from studyflow.platforms.xuexitong.pacing import PacingPolicy
        policy = PacingPolicy(rng=random.Random(42))
        values = [policy.next_interval() for _ in range(50)]
        self.assertTrue(all(30.0 <= value <= 90.0 for value in values))
        self.assertGreater(len(set(values)), 1, "每次上报必须重新抽取间隔")

    def test_status_playtime_milliseconds_are_converted(self) -> None:
        from studyflow.platforms.xuexitong.pacing import parse_video_status
        status = parse_video_status({
            "status": "success", "dtoken": "d", "duration": 600,
            "playTime": 30000, "isPassed": False,
        }, "o1")
        self.assertIsNotNone(status)
        self.assertEqual(status.play_time, 30)
        seconds = parse_video_status({
            "status": "success", "dtoken": "d", "duration": 600,
            "playTime": 30, "isPassed": True,
        }, "o1")
        self.assertEqual(seconds.play_time, 30)
        self.assertTrue(seconds.passed)
        self.assertIsNone(parse_video_status({"status": "failed"}, "o1"))

    def test_readonly_status_nonfinite_playtime_does_not_hang_or_false_confirm(self) -> None:
        from studyflow.platforms.xuexitong.pacing import parse_video_status
        for invalid in (float("inf"), float("-inf"), float("nan"),
                        "Infinity", "NaN", 10 ** 400, True):
            with self.subTest(invalid=repr(invalid)[:24]):
                status = parse_video_status({
                    "status": "success", "dtoken": "d", "duration": 600,
                    "playTime": invalid, "isPassed": False,
                }, "o1")
                self.assertIsNotNone(status)
                self.assertEqual(status.play_time, 0)
                self.assertFalse(status.passed)

    def test_readonly_status_rejects_invalid_duration(self) -> None:
        from studyflow.platforms.xuexitong.pacing import parse_video_status
        for invalid in (float("inf"), float("-inf"), float("nan"), True):
            with self.subTest(invalid=invalid):
                self.assertIsNone(parse_video_status({
                    "status": "success", "dtoken": "d", "duration": invalid,
                    "playTime": 20, "isPassed": True,
                }, "o1"))

    def test_readonly_http_status_nonfinite_is_unavailable(self) -> None:
        from studyflow.platforms.xuexitong.pacing import fetch_video_status
        for invalid in (float("inf"), float("nan"), "unverified"):
            with self.subTest(invalid=invalid):
                session = FakeSession([FakeResponse(
                    status=invalid, payload={"status": "success", "duration": 600}
                )])
                self.assertIsNone(fetch_video_status(session, "o1"))
                self.assertEqual(len(session.calls), 1)

    def test_calibrate_target_only_moves_forward(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus, calibrate_target
        target = make_target(initial_seconds=10)
        calibrated = calibrate_target(target, VideoStatus("object-001", "new-token", 600, 45, False))
        self.assertEqual(calibrated.dtoken, "new-token")
        self.assertEqual(calibrated.initial_seconds, 45)
        self.assertEqual(calibrate_target(target, VideoStatus("object-001", "", 600, 5, False)), target)

    def test_calibrate_clamps_offset_when_server_duration_shrinks(self) -> None:
        from studyflow.platforms.xuexitong.pacing import (
            VideoStatus, calibrate_target, reconcile_playing_time,
        )
        target = make_target(initial_seconds=590)
        status = VideoStatus(target.object_id, "new-token", 300, 20, False)
        calibrated = calibrate_target(target, status)
        self.assertEqual(calibrated.duration, 300)
        self.assertEqual(calibrated.initial_seconds, 300)
        calibrated.validate()
        self.assertEqual(reconcile_playing_time(590, status), 300)

    def test_status_public_dict_leaks_no_token(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus
        public = VideoStatus("o1", "secret-token", 600, 30, True).public_dict()
        self.assertNotIn("secret-token", repr(public))
        self.assertEqual(public["server_play_time"], 30)


class TestRunnerAuditFixes(unittest.TestCase):
    """审计整改：终点确认、403 恢复、暂停计时、退出边界、队列取消。"""

    def test_settings_contract_is_the_default(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            with unittest.mock.patch.dict(os.environ, {"LOCALAPPDATA": tmp}):
                config = RunConfig.from_settings(None)
        self.assertEqual(config.speed, 1.0)
        self.assertEqual(config.max_workers, 2)
        self.assertTrue(config.randomize_interval)
        self.assertTrue(config.skip_completed)
        self.assertTrue(config.verify_after_run)

    def test_readback_confirmation_has_distinct_provenance(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus
        session = FakeSession([])
        clock = FakeClock()
        status = VideoStatus("object-001", "token", 600, 600, True)
        config = RunConfig(status_provider=lambda _target: status, skip_completed=True)
        runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                     config, clock=clock, sleeper=clock.sleep)
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertTrue(snapshot.server_confirmed)
        self.assertEqual(snapshot.confirmation_source, "readback")
        self.assertEqual(session.calls, [])

    def test_completion_packet_is_only_sent_from_end_checkpoint(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": False})])
        clock = FakeClock()
        config = RunConfig(heartbeat_interval_video_seconds=30, tick_seconds=10,
                           max_ticks=2, speed=1.0, completion_rounds=1)
        runner = HeartbeatTaskRunner(make_target(initial_seconds=590),
                                     make_sender(session, clock=clock), config,
                                     clock=clock, sleeper=clock.sleep,
                                     resume_playing_time=590)
        snapshot = runner.start()
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(session.calls[0]["params"]["playingTime"], 600)
        self.assertEqual(session.calls[0]["params"]["isdrag"], 4)
        self.assertEqual(snapshot.state, TaskState.INTERRUPTED.value)
        self.assertFalse(snapshot.confirmed)
        
    def test_resume_checkpoint_is_clamped_after_duration_refresh(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus
        clock = FakeClock()
        session = FakeSession([FakeResponse(payload={"isPassed": False})])
        status = VideoStatus("object-001", "updated-token", 300, 20, False)
        config = RunConfig(
            heartbeat_interval_video_seconds=30,
            tick_seconds=1, max_ticks=1, status_provider=lambda _target: status,
        )
        runner = HeartbeatTaskRunner(
            make_target(initial_seconds=590), make_sender(session, clock=clock),
            config, clock=clock, sleeper=clock.sleep, resume_playing_time=590,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.duration, 300)
        self.assertLessEqual(snapshot.playing_time, snapshot.duration)
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(session.calls[0]["params"]["playingTime"], 300)

    def test_resume_checkpoint_is_clamped_without_status_provider(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        clock = FakeClock()
        runner = HeartbeatTaskRunner(
            make_target(duration=120, initial_seconds=0),
            make_sender(session, clock=clock),
            RunConfig(
                instant_complete=False,
                heartbeat_interval_video_seconds=30,
                tick_seconds=1,
                max_ticks=1,
                status_provider=None,
                verify_after_run=False,
            ),
            clock=clock,
            sleeper=clock.sleep,
            resume_playing_time=999,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertEqual(snapshot.playing_time, 120)
        self.assertEqual(session.calls[0]["params"]["playingTime"], 120)

    def test_forbidden_refreshes_status_without_retry(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus
        events: list[str] = []
        session = FakeSession([FakeResponse(status=403, text="forbidden")])
        clock = FakeClock()
        calls = {"n": 0}

        def provider(target):
            calls["n"] += 1
            if calls["n"] == 1:
                return None  # 启动前校准不可用，确保只读刷新由 403 触发
            return VideoStatus(target.object_id, "refreshed-token", 600, 45, False)

        config = RunConfig(heartbeat_interval_video_seconds=30,
                           tick_seconds=10, max_ticks=4, speed=1.0,
                           status_provider=provider, verify_after_run=False)
        runner = HeartbeatTaskRunner(
            make_target(), make_sender(session, clock=clock), config,
            clock=clock, sleeper=clock.sleep,
            on_event=lambda name, _payload: events.append(name),
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.FAILED.value)
        self.assertEqual(snapshot.end_reason, SendState.FORBIDDEN.value)
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(snapshot.sent_count, 1)
        self.assertEqual(snapshot.attempts, 1)
        self.assertEqual(runner.target.dtoken, "refreshed-token")
        self.assertIn("heartbeat.forbidden_status_checked", events)
        self.assertNotIn("heartbeat.recovered", events)

    def test_paused_wall_time_is_excluded_from_timeout_budget(self) -> None:
        clock = FakeClock()
        config = RunConfig(tick_seconds=100, max_ticks=3,
                           max_wall_seconds=50, heartbeat_interval_video_seconds=30)

        def resume_after_two_waits(seconds: float) -> None:
            clock.sleep(seconds)
            if clock.t >= 1200.0:
                runner._paused.clear()

        runner = HeartbeatTaskRunner(make_target(), make_sender(FakeSession([]), clock=clock),
                                     config, clock=clock, sleeper=resume_after_two_waits)
        runner._started = True
        runner._paused.set()
        self.assertTrue(runner._wait_while_paused())
        self.assertEqual(runner._paused_wall, 200.0)
        self.assertEqual(runner._ticks, 0, "pausing must not use active-tick limits")

    def test_unconfirmed_round_limit_ends_loop(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": False}) for _ in range(20)])
        clock = FakeClock()
        config = RunConfig(heartbeat_interval_video_seconds=30,
                           tick_seconds=10, max_ticks=0, max_unconfirmed_rounds=2, speed=1.0)
        runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                     config, clock=clock, sleeper=clock.sleep)
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.INTERRUPTED.value)
        self.assertEqual(snapshot.end_reason, "unconfirmed_limit")
        self.assertFalse(snapshot.confirmed)

    def test_stop_before_run_cancels_queued_chapters(self) -> None:
        session = FakeSession([])
        queue = ChapterQueue(make_sender(session), RunConfig(max_workers=1))
        self.assertTrue(queue.submit_chapter("c1", [make_target(object_id="v1", job_id="j1")]))
        queue.stop_all()
        self.assertEqual(queue.run(), {})
        self.assertEqual(session.calls, [])

    def test_server_record_corrects_local_terminal_state(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus
        counter = {"n": 0}

        def provider(target):
            counter["n"] += 1
            return VideoStatus(target.object_id, "d", target.duration, 0, counter["n"] >= 2)

        session = FakeSession([FakeResponse(payload={"isPassed": False}) for _ in range(8)])
        clock = FakeClock()
        config = RunConfig(max_ticks=2, tick_seconds=10,
                           heartbeat_interval_video_seconds=30,
                           status_provider=provider, verify_after_run=True,
                           skip_completed=True)
        runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                     config, clock=clock, sleeper=clock.sleep)
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertTrue(snapshot.server_confirmed)

    def test_readonly_provider_error_is_unverified_and_does_not_abort_runner(self) -> None:
        clock = FakeClock()
        events = []
        calls = []

        def unavailable(target):
            calls.append(target.object_id)
            raise OSError("credential-bearing upstream URL must not reach UI")

        config = RunConfig(
            max_ticks=1, tick_seconds=1,
            heartbeat_interval_video_seconds=30, status_provider=unavailable,
            verify_after_run=True,
        )
        session = FakeSession()
        runner = HeartbeatTaskRunner(
            make_target(), make_sender(session, clock=clock),
            config, clock=clock, sleeper=clock.sleep,
            on_event=lambda name, value: events.append((name, value)),
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.INTERRUPTED.value)
        self.assertFalse(snapshot.server_confirmed)
        self.assertFalse(snapshot.confirmed)
        self.assertEqual(calls, ["object-001", "object-001"])
        event_names = [name for name, _ in events]
        self.assertIn("heartbeat.calibration_unavailable", event_names)
        self.assertIn("heartbeat.verification_unavailable", event_names)
        self.assertIn("task.finished", event_names)
        self.assertNotIn("credential-bearing", repr(events))
        self.assertEqual(session.calls, [])

    def test_malformed_readonly_status_cannot_claim_completion(self) -> None:
        clock = FakeClock()
        responses = [{"passed": True, "play_time": 600}, "passed", None]
        for returned in responses:
            with self.subTest(returned=returned):
                config = RunConfig(
                    max_ticks=1, tick_seconds=1,
                    heartbeat_interval_video_seconds=30,
                    status_provider=lambda _target: returned,
                    verify_after_run=True,
                )
                runner = HeartbeatTaskRunner(
                    make_target(), make_sender(FakeSession(), clock=clock),
                    config, clock=clock, sleeper=clock.sleep,
                )
                snapshot = runner.start()
                self.assertEqual(snapshot.state, TaskState.INTERRUPTED.value)
                self.assertFalse(snapshot.confirmed)
                self.assertFalse(snapshot.server_confirmed)

    def test_run_id_is_attached_to_snapshot(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        clock = FakeClock()
        config = RunConfig(run_id="run-xyz", max_ticks=2)
        runner = HeartbeatTaskRunner(make_target(), make_sender(session, clock=clock),
                                     config, clock=clock, sleeper=clock.sleep)
        self.assertEqual(runner.start().run_id, "run-xyz")


class TestSidecarContractFixes(unittest.TestCase):
    def make_service(self, folder: str, targets: list, responses: list):
        from studyflow.platforms.xuexitong.service import XuexitongHeartbeatService
        session = FakeSession(responses)
        return XuexitongHeartbeatService(
            os.path.join(folder, "state.json"),
            session_factory=lambda: session,
            targets_provider=lambda _key: targets,
            clock=FakeClock(),
            sleeper=lambda _seconds: None,
        )

    def test_run_id_contract_and_status_scope(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            targets = [make_target(object_id="v1", job_id="j1", initial_seconds=600)]
            service = self.make_service(
                folder, targets,
                [FakeResponse(payload={"isPassed": True}) for _ in range(3)],
            )
            started = service.handle("xuexitong.heartbeat.start", {
                "course_key": "100001:200002:300003",
            })
            self.assertTrue(started["ok"])
            run_id = started["run_id"]
            self.assertTrue(run_id)
            mismatch = service.handle("xuexitong.heartbeat.pause", {"run_id": "deadbeef"})
            self.assertEqual(mismatch["error"], "XUEXITONG_RUN_ID_MISMATCH")
            self.assertTrue(service.wait(5))

            service.store.save(TaskSnapshot(
                task_id="foreign-task", run_id="other-run",
                course_key="100001:200002:300003",
                state="running", sent_count=99,
            ))
            status = service.handle("xuexitong.heartbeat.status")
            self.assertEqual(status["heartbeats"]["sent"], 1)
            self.assertTrue(all(task["run_id"] == run_id for task in status["tasks"]))
            self.assertEqual(status["run_id"], run_id)

    def test_ui_settings_are_mapped_into_run_config(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            service = self.make_service(
                folder, [make_target(initial_seconds=600)], [FakeResponse(payload={"isPassed": True})],
            )
            started = service.handle("xuexitong.heartbeat.start", {
                "course_key": "100001:200002:300003",
                
                "settings": {
                    "playback_speed": 1.75, "concurrency": 3,
                    "skip_completed": False, "verify_after_run": False,
                },
            })
            self.assertTrue(started["ok"])
            self.assertEqual(started["speed"], 1.75)
            self.assertEqual(started["jobs"], 3)
            self.assertTrue(service.wait(5))
            self.assertFalse(service.handle("xuexitong.heartbeat.status")["preparing"])


class HeartbeatReliabilityTests(unittest.TestCase):
    """学习通心跳引擎可靠性回归测试（P0-1/P0-2/P0-3/P1-1/P1-2）。"""

    def test_sleep_jump_clamps_play_time_excludes_wall_timeout_and_calibrates(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus

        clock = FakeClock(start=1000.0)
        calibrations: list[str] = []

        def provider(target: VideoTarget) -> VideoStatus:
            calibrations.append(target.dtoken)
            return VideoStatus(
                object_id=target.object_id,
                dtoken="refreshed-dtoken",
                duration=target.duration,
                play_time=0,
                passed=False,
            )

        jumped = False

        def sleep_with_hibernate(seconds: float) -> None:
            nonlocal jumped
            if not jumped:
                jumped = True
                clock.t += 1800.0
            else:
                clock.t += seconds

        session = FakeSession([FakeResponse(payload={"isPassed": False}) for _ in range(5)])
        target = make_target(duration=600)
        config = RunConfig(
            tick_seconds=1.0,
            heartbeat_interval_video_seconds=30.0,
            speed=2.0,
            max_wall_seconds=120.0,
            max_ticks=3,
            status_provider=provider,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            target, make_sender(session, clock=clock), config,
            clock=clock, sleeper=sleep_with_hibernate,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.INTERRUPTED.value)
        self.assertEqual(snapshot.end_reason, "tick_limit")
        # 启动校准 1 次 + 休眠唤醒重校准 1 次，且目标 dtoken 已更新
        self.assertGreaterEqual(len(calibrations), 2)
        self.assertEqual(runner.target.dtoken, "refreshed-dtoken")
        # 单步跳变 1800s 被钳位在 <= tick_seconds * 5 * speed = 10s，外加后续 1 tick = 2s，远小于 duration(600)
        self.assertLessEqual(runner._runtime_playing_time, 12.0)
        self.assertLess(runner._runtime_playing_time, target.duration)

    def test_clock_rollback_does_not_regress_play_time_or_crash(self) -> None:
        clock = FakeClock(start=1000.0)
        step_count = 0

        def sleep_with_rollback(seconds: float) -> None:
            nonlocal step_count
            step_count += 1
            if step_count == 2:
                clock.t -= 30.0
            else:
                clock.t += seconds

        session = FakeSession([FakeResponse(payload={"isPassed": False}) for _ in range(5)])
        config = RunConfig(
            tick_seconds=2.0,
            heartbeat_interval_video_seconds=30.0,
            speed=1.0,
            max_ticks=4,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=300), make_sender(session, clock=clock), config,
            clock=clock, sleeper=sleep_with_rollback,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.INTERRUPTED.value)
        self.assertEqual(snapshot.end_reason, "tick_limit")
        self.assertGreaterEqual(runner._runtime_playing_time, 2.0)

    def test_at_end_backoff_and_interruptible_stop(self) -> None:
        # 1) 验证两轮完课包之间存在 >= 15s 退避（不会 1s 连发）
        clock = FakeClock(start=1000.0)
        send_times: list[float] = []
        session = FakeSession([FakeResponse(payload={"isPassed": False}) for _ in range(5)])
        orig_get = session.get

        def tracking_get(url: str, **kwargs: object) -> FakeResponse:
            send_times.append(clock.t)
            return orig_get(url, **kwargs)

        session.get = tracking_get  # type: ignore[method-assign]
        config = RunConfig(
            tick_seconds=1.0,
            heartbeat_interval_video_seconds=30.0,
            completion_rounds=2,
            max_unconfirmed_rounds=5,
            max_wall_seconds=300.0,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=10, initial_seconds=10),
            make_sender(session, clock=clock),
            config,
            clock=clock,
            sleeper=clock.sleep,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.INTERRUPTED.value)
        self.assertEqual(snapshot.end_reason, "completion_unconfirmed")
        self.assertEqual(len(send_times), 2)
        self.assertGreaterEqual(send_times[1] - send_times[0], 15.0)

        # 2) 验证退避期间调用 stop() 可在 1 个 tick 内立即退出
        clock2 = FakeClock(start=2000.0)
        sleeps_during_backoff = 0
        session2 = FakeSession([FakeResponse(payload={"isPassed": False}) for _ in range(5)])
        runner2_holder: list[HeartbeatTaskRunner] = []

        def stop_on_first_backoff_sleep(seconds: float) -> None:
            nonlocal sleeps_during_backoff
            sleeps_during_backoff += 1
            clock2.t += seconds
            runner2_holder[0].stop()

        runner2 = HeartbeatTaskRunner(
            make_target(duration=10, initial_seconds=10),
            make_sender(session2, clock=clock2),
            config,
            clock=clock2,
            sleeper=stop_on_first_backoff_sleep,
        )
        runner2_holder.append(runner2)
        snap2 = runner2.start()
        self.assertEqual(snap2.state, TaskState.STOPPED.value)
        self.assertEqual(sleeps_during_backoff, 1)

    def test_network_error_does_not_advance_checkpoint(self) -> None:
        clock = FakeClock(start=1000.0)
        session = FakeSession([
            ConnectionError("temporary drop"),
            FakeResponse(payload={"isPassed": True}),
        ])
        sent_events: list[dict[str, object]] = []
        observed_checkpoints: list[int] = []
        runner_holder: list[HeartbeatTaskRunner] = []

        def on_event(event: str, payload: dict[str, object]) -> None:
            if event == "heartbeat.sent":
                sent_events.append(payload)
                observed_checkpoints.append(runner_holder[0].snapshot.playing_time)

        config = RunConfig(
            tick_seconds=10.0,
            heartbeat_interval_video_seconds=30.0,
            max_network_retries=2,
            speed=1.0,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=300, initial_seconds=0),
            make_sender(session, clock=clock),
            config,
            on_event=on_event,
            clock=clock,
            sleeper=clock.sleep,
        )
        runner_holder.append(runner)
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertEqual(len(sent_events), 2)
        # 首包 NETWORK_ERROR 后断点不前进（仍保持 0），退避期间不误涨播放时长，重试携带未漏报区段
        self.assertEqual(sent_events[0]["state"], SendState.NETWORK_ERROR.value)
        self.assertEqual(observed_checkpoints[0], 0)
        self.assertEqual(sent_events[1]["state"], SendState.CONFIRMED.value)
        self.assertEqual(sent_events[1]["playing_time"], 30)

    def test_forbidden_readback_can_confirm_without_resending(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus

        clock = FakeClock(start=1000.0)
        session = FakeSession([FakeResponse(status=403, text="forbidden")])
        target = make_target(duration=120, initial_seconds=120, rt=0.0, other_info="plain-rt_1")
        status_calls = 0

        def provider(t: VideoTarget) -> VideoStatus:
            nonlocal status_calls
            status_calls += 1
            return VideoStatus(
                object_id=t.object_id, dtoken="fresh-dtoken",
                duration=t.duration, play_time=120, passed=status_calls >= 2,
            )

        config = RunConfig(instant_complete=True, status_provider=provider, verify_after_run=False)
        runner = HeartbeatTaskRunner(
            target, make_sender(session, clock=clock), config,
            clock=clock, sleeper=clock.sleep,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertTrue(snapshot.server_confirmed)
        self.assertEqual(snapshot.confirmation_source, "readback")
        self.assertEqual(snapshot.sent_count, 1)
        self.assertEqual(snapshot.attempts, 1)
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(status_calls, 2)

    def test_state_store_concurrent_rw_and_permission_error_retry(self) -> None:
        from unittest import mock

        with tempfile.TemporaryDirectory() as folder:
            state_path = os.path.join(folder, "state.json")
            store = StateStore(state_path)
            errors: list[Exception] = []

            def writer(idx: int) -> None:
                try:
                    for step in range(15):
                        store.save(TaskSnapshot(
                            task_id=f"t-{idx}",
                            course_key="c1",
                            run_id="r1",
                            playing_time=step,
                        ))
                except Exception as exc:
                    errors.append(exc)

            def reader() -> None:
                try:
                    for _ in range(30):
                        store.list_all()
                        store.load("t-0")
                except Exception as exc:
                    errors.append(exc)

            threads = [threading.Thread(target=writer, args=(i,)) for i in range(4)]
            threads.extend(threading.Thread(target=reader) for _ in range(3))
            for th in threads:
                th.start()
            for th in threads:
                th.join(timeout=10)
            self.assertEqual(errors, [])

            # Mock os.replace 前两次抛 PermissionError，第 3 次成功，且无残留 .tmp 文件
            real_replace = os.replace
            attempts = {"count": 0}

            def flaky_replace(src: str, dst: str) -> None:
                attempts["count"] += 1
                if attempts["count"] <= 2:
                    raise PermissionError("locked by antivirus")
                real_replace(src, dst)

            with mock.patch("studyflow.platforms.xuexitong.state.os.replace", side_effect=flaky_replace), \
                 mock.patch("studyflow.platforms.xuexitong.state.time.sleep", return_value=None):
                store.save(TaskSnapshot(task_id="retry-ok", course_key="c1", run_id="r1", playing_time=88))

            self.assertEqual(attempts["count"], 3)
            loaded = store.load("retry-ok")
            self.assertIsNotNone(loaded)
            self.assertEqual(loaded.playing_time, 88)
            leftover_tmp = [name for name in os.listdir(folder) if name.endswith(".tmp")]
            self.assertEqual(leftover_tmp, [])

    def test_service_and_rate_limiter_default_to_monotonic_and_wall_clock(self) -> None:
        import time as _time
        from studyflow.platforms.xuexitong.service import XuexitongHeartbeatService

        limiter = RateLimiter()
        self.assertIs(limiter._clock, _time.monotonic)

        with tempfile.TemporaryDirectory() as folder:
            service = XuexitongHeartbeatService(os.path.join(folder, "state.json"))
            self.assertIs(service._clock, _time.monotonic)
            self.assertIs(service._wall_clock, _time.time)

            fake_clock = FakeClock(start=1234.0)
            injected = XuexitongHeartbeatService(
                os.path.join(folder, "state2.json"), clock=fake_clock,
            )
            self.assertIs(injected._clock, fake_clock)
            self.assertIs(injected._wall_clock, fake_clock)

    def test_service_caches_identity_across_multiple_adapter_targets(self) -> None:
        from types import SimpleNamespace
        from unittest import mock
        from studyflow.platforms.xuexitong.service import XuexitongHeartbeatService

        raw_tasks = [
            SimpleNamespace(
                course_key="100001:200002:300003",
                course_id="100001",
                clazz_id="200002",
                cpi="300003",
                chapter_id=f"ch-{i}",
                chapter=f"第{i}章",
                title=f"视频{i}",
                object_id=f"obj-{i}",
                job_id=f"job-{i}",
                dtoken=f"dt-{i}",
                duration=120,
                other_info="nodeId_1-cpi_300003",
                dtype="Video",
            )
            for i in range(4)
        ]

        with tempfile.TemporaryDirectory() as folder:
            session = FakeSession([FakeResponse(payload={"isPassed": True}) for _ in range(8)])
            clock = FakeClock()
            service = XuexitongHeartbeatService(
                os.path.join(folder, "state.json"),
                session_factory=lambda: session,
                targets_provider=lambda _key: raw_tasks,
                clock=clock,
                sleeper=clock.sleep,
            )
            identity_calls = 0

            def fake_identity() -> tuple[str, str]:
                nonlocal identity_calls
                identity_calls += 1
                return ("90001", "1024")

            try:
                with mock.patch.object(service, "_identity", side_effect=fake_identity):
                    started = service.handle("xuexitong.heartbeat.start", {
                        "course_key": "100001:200002:300003",
                        "verify_after_run": False,
                    })
                    self.assertTrue(started["ok"])
                    self.assertTrue(started["preparing"])
                    self.assertTrue(service.wait(10))
                    self.assertEqual(service.handle("xuexitong.heartbeat.status")["task_count"], 4)
                    self.assertEqual(identity_calls, 1)
            finally:
                # A failed assertion must never leave the non-daemon service worker behind.
                service.handle("xuexitong.heartbeat.stop")
                service.wait(5)


class AuditRemediationTests(unittest.TestCase):
    """Wave 1 审计修复回归测试（9 项学习通隐患）。"""

    def test_taskparse_preserves_missing_rt_and_extracts_att_duration(self) -> None:
        from studyflow.platforms.xuexitong.taskparse import normalize_card_fields

        card = {
            "type": "video",
            "objectId": "obj-1",
            "jobid": "job-1",
            "otherInfo": "nodeId_10-rt_1&x=1",
            "attDuration": None,
            "property": {"name": "测试视频", "attDuration": 180},
        }
        normalized = normalize_card_fields(card)
        self.assertEqual(normalized["rt"], 0.0)
        self.assertEqual(normalized["att_duration"], 180)
        target = make_target(
            rt=normalized["rt"],
            other_info=normalized["other_info"],
            att_duration=normalized["att_duration"],
        )
        self.assertEqual(resolve_rt(target), "1")
        packet = build_packet(target, 60)
        self.assertEqual(packet.params["rt"], "1")
        self.assertEqual(packet.params["attDuration"], 180)

    def test_long_video_over_12_rounds_not_killed_by_unconfirmed_limit(self) -> None:
        # 18 分钟视频，每 60s 发 1 包，超过 12 轮仍在推进，不应被 unconfirmed_limit 误杀
        responses = [FakeResponse(payload={"isPassed": False}) for _ in range(17)]
        responses.append(FakeResponse(payload={"isPassed": True}))
        session = FakeSession(responses)
        clock = FakeClock(start=1000.0)
        config = RunConfig(
            tick_seconds=30.0,
            heartbeat_interval_video_seconds=60.0,
            max_unconfirmed_rounds=12,
            max_wall_seconds=3600.0,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=1080, initial_seconds=0),
            make_sender(session, clock=clock),
            config,
            clock=clock,
            sleeper=clock.sleep,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertEqual(len(session.calls), 18)
        # 首包 isdrag=3，播放中 isdrag=0，完播 isdrag=4
        self.assertEqual(session.calls[0]["params"]["isdrag"], 3)
        self.assertEqual(session.calls[1]["params"]["isdrag"], 0)
        self.assertEqual(session.calls[-1]["params"]["isdrag"], 4)

    def test_403_captcha_and_session_priority(self) -> None:
        session = FakeSession([
            FakeResponse(status=403, text="请完成验证码校验"),
            FakeResponse(status=403, text="https://passport2.chaoxing.com/login"),
            FakeResponse(status=403, text="plain forbidden"),
        ])
        sender = make_sender(session)
        pkt = build_packet(make_target(), 60)
        self.assertEqual(sender.send(pkt).state, SendState.CAPTCHA)
        self.assertEqual(sender.send(pkt).state, SendState.SESSION_EXPIRED)
        self.assertEqual(sender.send(pkt).state, SendState.FORBIDDEN)

    def test_recover_after_forbidden_catches_provider_exception(self) -> None:
        session = FakeSession([FakeResponse(status=403, text="blocked")])
        clock = FakeClock()

        def broken_provider(_target: VideoTarget):
            raise RuntimeError("boom")

        events: list[str] = []
        config = RunConfig(
            status_provider=broken_provider,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(),
            make_sender(session, clock=clock),
            config,
            on_event=lambda name, _p: events.append(name),
            clock=clock,
            sleeper=clock.sleep,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.FAILED.value)
        self.assertIn("heartbeat.recovery_unavailable", events)

    def test_403_recovery_reconciles_refreshed_progress_and_duration(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus

        session = FakeSession([
            FakeResponse(status=403, text="blocked"),
            FakeResponse(payload={"isPassed": False}),
        ])
        clock = FakeClock()
        status_calls = 0

        def provider(target):
            nonlocal status_calls
            status_calls += 1
            if status_calls == 1:
                return VideoStatus(target.object_id, "initial-token", 600, 0, False)
            return VideoStatus(target.object_id, "refreshed-token", 300, 120, False)

        config = RunConfig(
            max_ticks=40, tick_seconds=1.0,
            heartbeat_interval_video_seconds=30.0,
            status_provider=provider, verify_after_run=False,
        )
        events: list[str] = []
        runner = HeartbeatTaskRunner(
            make_target(), make_sender(session, clock=clock), config,
            clock=clock, sleeper=clock.sleep,
            on_event=lambda name, _payload: events.append(name),
        )
        snapshot = runner.start()
        # Prove the second status read actually happened before checking reconciliation.
        self.assertEqual(status_calls, 2)
        self.assertIn("heartbeat.forbidden_status_checked", events)
        self.assertEqual(runner.target.duration, 300)
        self.assertEqual(snapshot.duration, 300)
        self.assertEqual(snapshot.playing_time, 120)
        self.assertEqual(snapshot.server_play_time, 120)
        self.assertEqual(snapshot.sent_count, 1)
        self.assertEqual(snapshot.attempts, 1)
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(runner.target.dtoken, "refreshed-token")

    def test_http_error_uses_exponential_backoff_and_caps_retries(self) -> None:
        session = FakeSession([FakeResponse(status=500, text="err") for _ in range(10)])
        clock = FakeClock(start=100.0)
        config = RunConfig(
            tick_seconds=1.0,
            heartbeat_interval_video_seconds=30.0,
            max_network_retries=3,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=300, initial_seconds=0),
            make_sender(session, clock=clock),
            config,
            clock=clock,
            sleeper=clock.sleep,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.FAILED.value)
        self.assertEqual(snapshot.end_reason, SendState.HTTP_ERROR.value)
        # 首次 + 3 次重试 = 4 次请求（第 4 次超过 max_network_retries=3 终止）
        self.assertEqual(len(session.calls), 4)

    def test_sender_serializes_concurrent_shared_session_requests(self) -> None:
        guard = threading.Lock()
        active = 0
        max_active = 0

        def on_get(_session):
            nonlocal active, max_active
            with guard:
                active += 1
                max_active = max(max_active, active)
            time.sleep(0.02)
            with guard:
                active -= 1

        session = FakeSession(on_get=on_get)
        sender = make_sender(session)
        packet = build_packet(make_target(), 30)
        workers = [threading.Thread(target=sender.send, args=(packet,)) for _ in range(4)]
        for worker in workers:
            worker.start()
        for worker in workers:
            worker.join(2)
        self.assertTrue(all(not worker.is_alive() for worker in workers))
        self.assertEqual(max_active, 1)
        self.assertEqual(len(session.calls), 4)

    def test_sender_default_rate_limiter_uses_monotonic(self) -> None:
        sender = HeartbeatSender(FakeSession([]))
        self.assertIs(sender._limiter._clock, time.monotonic)
        self.assertIs(sender._clock, time.time)

    def test_stop_before_start_is_latched(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        runner = HeartbeatTaskRunner(make_target(), make_sender(session), RunConfig())
        runner.stop()
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.STOPPED.value)
        self.assertEqual(len(session.calls), 0)

    def test_status_provider_uses_audio_headers_for_audio_target(self) -> None:
        from studyflow.platforms.xuexitong.heartbeat import AUDIO_HEADERS, VIDEO_HEADERS
        from studyflow.platforms.xuexitong.pacing import status_provider_from_session

        session = FakeSession([
            FakeResponse(payload={"status": "success", "dtoken": "d1", "duration": 100, "playTime": 10}),
            FakeResponse(payload={"status": "success", "dtoken": "d2", "duration": 100, "playTime": 10}),
        ])
        provider = status_provider_from_session(session, fid="1024")
        provider(make_target(dtype="Audio"))
        provider(make_target(dtype="Video"))
        self.assertEqual(session.calls[0]["headers"], AUDIO_HEADERS)
        self.assertEqual(session.calls[1]["headers"], VIDEO_HEADERS)

    def test_http_429_is_rate_limited_fatal_and_stops_immediately(self) -> None:
        session = FakeSession([FakeResponse(status=429, text="Too Many Requests") for _ in range(5)])
        clock = FakeClock(start=100.0)
        config = RunConfig(
            tick_seconds=10.0,
            heartbeat_interval_video_seconds=30.0,
            max_network_retries=3,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=300, initial_seconds=0),
            make_sender(session, clock=clock),
            config,
            clock=clock,
            sleeper=clock.sleep,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.FAILED.value)
        self.assertEqual(snapshot.end_reason, SendState.RATE_LIMITED.value)
        self.assertEqual(len(session.calls), 1)

    def test_429_rate_limit_aborts_entire_chapter_queue(self) -> None:
        session = FakeSession([
            FakeResponse(status=429, text="Too Many Requests"),
            FakeResponse(payload={"isPassed": True}),
            FakeResponse(payload={"isPassed": True}),
        ])
        events: list[str] = []
        clock = FakeClock(start=100.0)
        config = RunConfig(
            max_workers=1,
            verify_after_run=False,
        )
        queue = ChapterQueue(
            make_sender(session, clock=clock),
            config,
            on_event=lambda name, _p: events.append(name),
            clock=clock,
            sleeper=clock.sleep,
        )
        queue.submit_chapter("c1", [
            make_target(object_id="v1", job_id="j1", chapter_id="c1"),
            make_target(object_id="v2", job_id="j2", chapter_id="c1"),
            make_target(object_id="v3", job_id="j3", chapter_id="c1"),
        ])
        results = queue.run()
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(len(results), 1)
        self.assertEqual(next(iter(results.values())).end_reason, SendState.RATE_LIMITED.value)
        self.assertIn("queue.aborted", events)

    def test_403_forbidden_stops_immediately_by_default_and_aborts_queue(self) -> None:
        session = FakeSession([
            FakeResponse(status=403, text="blocked"),
            FakeResponse(payload={"isPassed": True}),
        ])
        events: list[str] = []
        clock = FakeClock(start=100.0)
        config = RunConfig(
            max_workers=1,
            verify_after_run=False,
        )
        self.assertEqual(config.max_forbidden_retries, 0)
        queue = ChapterQueue(
            make_sender(session, clock=clock),
            config,
            on_event=lambda name, _p: events.append(name),
            clock=clock,
            sleeper=clock.sleep,
        )
        queue.submit_chapter("c1", [
            make_target(object_id="v1", job_id="j1", chapter_id="c1"),
            make_target(object_id="v2", job_id="j2", chapter_id="c1"),
        ])
        results = queue.run()
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(len(results), 1)
        self.assertEqual(next(iter(results.values())).end_reason, SendState.FORBIDDEN.value)
        self.assertIn("queue.aborted", events)

    def test_from_settings_enables_chapter_stagger_and_strict_403(self) -> None:
        cfg = RunConfig.from_settings({"playback_speed": 1.0, "concurrency": 2})
        self.assertEqual(cfg.max_forbidden_retries, 0)
        self.assertEqual(cfg.chapter_stagger_max_seconds, 3.0)

    def test_mid_video_calibration_finishes_early_when_server_already_passed(self) -> None:
        from studyflow.platforms.xuexitong.pacing import VideoStatus

        calls = 0

        def provider(target: VideoTarget) -> VideoStatus:
            nonlocal calls
            calls += 1
            return VideoStatus(
                object_id=target.object_id,
                dtoken=target.dtoken,
                duration=target.duration,
                play_time=60 if calls >= 2 else 0,
                passed=calls >= 2,
            )

        session = FakeSession([FakeResponse(payload={"isPassed": False}) for _ in range(10)])
        clock = FakeClock()
        config = RunConfig(
            tick_seconds=10.0,
            heartbeat_interval_video_seconds=30.0,
            mid_calibration_every_rounds=2,
            status_provider=provider,
            skip_completed=False,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=600, initial_seconds=0),
            make_sender(session, clock=clock),
            config,
            clock=clock,
            sleeper=clock.sleep,
        )
        snapshot = runner.start()
        self.assertEqual(snapshot.state, TaskState.SUCCEEDED.value)
        self.assertEqual(snapshot.end_reason, "server_already_passed")
        self.assertTrue(snapshot.server_confirmed)
        self.assertEqual(len(session.calls), 2)

    def test_event_driven_sleep_wakes_immediately_on_stop(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": False})])
        config = RunConfig(
            tick_seconds=5.0,
            heartbeat_interval_video_seconds=60.0,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=600, initial_seconds=0),
            HeartbeatSender(session),
            config,
        )
        t = threading.Thread(target=runner.start)
        started = time.monotonic()
        t.start()
        time.sleep(0.05)
        runner.stop()
        t.join(timeout=1.0)
        elapsed = time.monotonic() - started
        self.assertFalse(t.is_alive(), "runner must wake promptly instead of waiting full tick_seconds")
        self.assertLess(elapsed, 1.0)

    def test_classify_detects_login_redirect_via_response_url_and_parses_json_first(self) -> None:
        class UrlResponse:
            def __init__(self, status_code: int, text: str, url: str, payload: Any = None) -> None:
                self.status_code = status_code
                self.text = text
                self.url = url
                self._payload = payload

            def json(self) -> Any:
                if self._payload is None:
                    raise ValueError("not json")
                return self._payload

        redirected = UrlResponse(
            200,
            "<html><head><style>" + ("x" * 2500) + "</style></head><body>login</body></html>",
            "https://passport2.chaoxing.com/login?fid=1024",
        )
        self.assertEqual(
            HeartbeatSender._classify(redirected, 200, redirected.text[:2000]),
            SendState.SESSION_EXPIRED,
        )
        valid_json = UrlResponse(
            200,
            '{"isPassed": false, "validate": "ok"}',
            "https://mooc1.chaoxing.com/multimedia/log/a/1/dtoken",
            payload={"isPassed": False, "validate": "ok"},
        )
        self.assertEqual(
            HeartbeatSender._classify(valid_json, 200, valid_json.text),
            SendState.REPORTED,
        )

    def test_reported_at_not_stamped_on_captcha_or_protocol_error_http_200(self) -> None:
        session = FakeSession([FakeResponse(status=200, text="<html>验证码</html>", payload=None)])
        clock = FakeClock()
        config = RunConfig(
            tick_seconds=10.0,
            heartbeat_interval_video_seconds=30.0,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=60, initial_seconds=0),
            make_sender(session, clock=clock),
            config,
            clock=clock,
            sleeper=clock.sleep,
        )
        snap = runner.start()
        self.assertEqual(snap.state, TaskState.FAILED.value)
        self.assertEqual(snap.last_send_state, SendState.CAPTCHA.value)
        self.assertEqual(snap.reported_at, 0.0)

    def test_resume_cannot_overwrite_terminal_state_and_finish_preserves_stopped(self) -> None:
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        clock = FakeClock()
        config = RunConfig(
            tick_seconds=10.0,
            heartbeat_interval_video_seconds=30.0,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=20, initial_seconds=0),
            make_sender(session, clock=clock),
            config,
            clock=clock,
            sleeper=clock.sleep,
        )
        snap = runner.start()
        self.assertEqual(snap.state, TaskState.SUCCEEDED.value)
        runner._paused.set()
        runner.resume()
        self.assertEqual(runner.state, TaskState.SUCCEEDED.value)

    def test_sleep_jump_during_interruptible_wait_does_not_trigger_wall_timeout(self) -> None:
        jump_done = False
        clock = FakeClock()

        def jumping_sleep(seconds: float) -> None:
            nonlocal jump_done
            clock.sleep(seconds)
            if not jump_done and seconds >= 2.0:
                jump_done = True
                clock.sleep(3600.0)

        session = FakeSession([
            FakeResponse(status=500, text="err"),
            FakeResponse(payload={"isPassed": True}),
        ])
        config = RunConfig(
            tick_seconds=10.0,
            heartbeat_interval_video_seconds=30.0,
            max_wall_seconds=120.0,
            verify_after_run=False,
        )
        runner = HeartbeatTaskRunner(
            make_target(duration=30, initial_seconds=0),
            make_sender(session, clock=clock),
            config,
            clock=clock,
            sleeper=jumping_sleep,
        )
        snap = runner.start()
        self.assertEqual(snap.state, TaskState.SUCCEEDED.value)
        self.assertNotEqual(snap.end_reason, "wall_timeout")

    def test_service_control_rejects_after_run_finished(self) -> None:
        from studyflow.platforms.xuexitong import credentials as xxt_credentials
        from studyflow.platforms.xuexitong.service import ServiceError, XuexitongHeartbeatService

        with tempfile.TemporaryDirectory() as tmp:
            clock = FakeClock()
            session = FakeSession([FakeResponse(payload={"isPassed": True})])
            svc = XuexitongHeartbeatService(
                Path(tmp) / "state.json",
                session_factory=lambda: session,
                targets_provider=lambda _course: [make_target(duration=20, initial_seconds=0)],
                clock=clock,
                sleeper=clock.sleep,
            )
            with unittest.mock.patch.object(xxt_credentials, "load", return_value={"_uid": "acct-ctrl", "fid": "1024"}):
                started = svc.start({"course_key": "c:1:2"})
                self.assertTrue(started["ok"])
                self.assertTrue(svc.wait(5.0))
                with self.assertRaises(ServiceError) as ctx:
                    svc.pause()
                self.assertEqual(ctx.exception.code, "XUEXITONG_NO_ACTIVE_TASK")


if __name__ == "__main__":
    unittest.main(verbosity=2)
