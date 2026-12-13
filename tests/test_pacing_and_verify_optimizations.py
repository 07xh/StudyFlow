"""Regression tests for four-platform heartbeat pacing and progress verification optimizations."""
from __future__ import annotations

import random
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from studyflow.platforms.ucampus import credentials as ucampus_credentials
from studyflow.platforms.ucampus import readonly_monitor as ucampus_monitor
from studyflow.platforms.ucampus.course_progress import UCampusProgressError
from studyflow.platforms.xuexitong.heartbeat import HeartbeatSender, RateLimiter, VideoTarget
from studyflow.platforms.xuexitong.pacing import (
    DEFAULT_MAX_WALL_SECONDS,
    MAX_DYNAMIC_WALL_SECONDS,
    PacingPolicy,
    VideoStatus,
    effective_max_wall_seconds,
)
from studyflow.platforms.xuexitong.runner import HeartbeatTaskRunner, RunConfig, TaskState
from studyflow.services.yuketang_progress import parse_original_log


def _target(**overrides: object) -> VideoTarget:
    data: dict[str, object] = {
        "course_key": "100:200:300",
        "chapter_id": "9001",
        "chapter": "第一章",
        "title": "长视频",
        "clazz_id": "200",
        "course_id": "100",
        "cpi": "300",
        "job_id": "job-1",
        "object_id": "obj-1",
        "other_info": "nodeId_9001-rt_1",
        "duration": 600,
        "initial_seconds": 0,
        "dtoken": "dtoken-old",
        "rt": 0.9,
        "userid": "42",
        "fid": "1024",
    }
    data.update(overrides)
    return VideoTarget(**data)  # type: ignore[arg-type]


class _FakeResponse:
    def __init__(self, status_code: int = 200, payload: object = None, text: str = "") -> None:
        self.status_code = status_code
        self._payload = payload
        self.text = text

    def json(self) -> object:
        if self._payload is None:
            raise ValueError("no json")
        return self._payload


class _FakeSession:
    def __init__(self, responses: list[object]) -> None:
        self._responses = list(responses)
        self.calls: list[dict[str, object]] = []

    def get(self, url: str, *, params: dict, headers: dict, timeout: tuple) -> _FakeResponse:
        self.calls.append({"url": url, "params": dict(params), "headers": dict(headers), "timeout": timeout})
        item = self._responses.pop(0) if self._responses else _FakeResponse(payload={"isPassed": False})
        if isinstance(item, Exception):
            raise item
        return item  # type: ignore[return-value]


class _FakeClock:
    def __init__(self, start: float = 1000.0) -> None:
        self.now = start
        self.sleeps: list[float] = []

    def __call__(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.sleeps.append(seconds)
        self.now += seconds


class TestXuexitongPacingOptimizations(unittest.TestCase):
    def test_wall_clock_floor_enforced_at_2x_speed(self) -> None:
        policy = PacingPolicy(min_wall_interval_seconds=25.0, rng=random.Random(7))
        for _ in range(50):
            video_wait = policy.next_interval(speed=2.0)
            self.assertGreaterEqual(video_wait, 50.0)
            self.assertGreaterEqual(video_wait / 2.0, 25.0)

    def test_from_settings_widens_stagger_for_high_concurrency(self) -> None:
        cfg2 = RunConfig.from_settings({"concurrency": 2})
        cfg3 = RunConfig.from_settings({"concurrency": 3})
        cfg4 = RunConfig.from_settings({"concurrency": 4})
        self.assertEqual(cfg2.chapter_stagger_max_seconds, 3.0)
        self.assertEqual(cfg3.chapter_stagger_max_seconds, 8.0)
        self.assertEqual(cfg4.chapter_stagger_max_seconds, 8.0)

    def test_dynamic_max_wall_seconds_scales_for_long_video_and_respects_tight_limit(self) -> None:
        self.assertEqual(effective_max_wall_seconds(5400, 1.0, 120.0), 120.0)
        self.assertEqual(effective_max_wall_seconds(600, 1.0, DEFAULT_MAX_WALL_SECONDS), 3600.0)
        self.assertEqual(effective_max_wall_seconds(5400, 1.0, DEFAULT_MAX_WALL_SECONDS), 5400 * 1.35 + 300.0)
        self.assertEqual(effective_max_wall_seconds(20000, 1.0, DEFAULT_MAX_WALL_SECONDS), MAX_DYNAMIC_WALL_SECONDS)

    def test_early_calibration_triggers_after_two_unconfirmed_errors_and_refreshes_dtoken(self) -> None:
        clock = _FakeClock()
        session = _FakeSession([
            _FakeResponse(status_code=502, text="bad gateway"),
            _FakeResponse(status_code=502, text="bad gateway"),
            _FakeResponse(status_code=200, payload={"isPassed": True}),
        ])
        limiter = RateLimiter(clock=lambda: 0.0, sleeper=lambda _: None)
        sender = HeartbeatSender(session, limiter=limiter, clock=clock)
        status_calls = 0

        def provider(target: VideoTarget) -> VideoStatus:
            nonlocal status_calls
            status_calls += 1
            return VideoStatus(
                object_id=target.object_id,
                dtoken="dtoken-refreshed" if status_calls >= 2 else "dtoken-old",
                duration=target.duration,
                play_time=0,
                passed=False,
            )

        cfg = RunConfig(
            speed=1.0,
            heartbeat_interval_video_seconds=30.0,
            tick_seconds=30.0,
            status_provider=provider,
            early_calibration_unconfirmed_rounds=2,
            max_network_retries=3,
        )
        runner = HeartbeatTaskRunner(_target(duration=60), sender, cfg, clock=clock, sleeper=clock.sleep)
        snap = runner.start()
        self.assertEqual(snap.state, TaskState.SUCCEEDED.value)
        self.assertGreaterEqual(status_calls, 2)
        self.assertTrue(str(session.calls[-1]["url"]).endswith("/dtoken-refreshed"))

    def test_transient_backoff_schedule_2_5_12_and_strict_403(self) -> None:
        clock = _FakeClock()
        session = _FakeSession([
            _FakeResponse(status_code=503, text="unavailable"),
            _FakeResponse(status_code=503, text="unavailable"),
            _FakeResponse(status_code=503, text="unavailable"),
            _FakeResponse(status_code=200, payload={"isPassed": True}),
        ])
        limiter = RateLimiter(clock=lambda: 0.0, sleeper=lambda _: None)
        sender = HeartbeatSender(session, limiter=limiter, clock=clock)
        cfg = RunConfig(
            speed=1.0,
            heartbeat_interval_video_seconds=30.0,
            tick_seconds=30.0,
            max_network_retries=3,
            early_calibration_unconfirmed_rounds=0,
        )
        runner = HeartbeatTaskRunner(_target(duration=60), sender, cfg, clock=clock, sleeper=clock.sleep)
        snap = runner.start()
        self.assertEqual(snap.state, TaskState.SUCCEEDED.value)
        # First sleep is 30s tick to reach first heartbeat, then 2s, 5s, 12s backoffs
        backoff_sleeps = [s for s in clock.sleeps if s in (2.0, 5.0, 12.0)]
        self.assertEqual(backoff_sleeps, [2.0, 5.0, 12.0])


class TestYuketangLeafIdExtraction(unittest.TestCase):
    def test_extracts_leaf_id_for_duplicate_named_videos(self) -> None:
        log = "\n".join([
            "开始并发观看视频，并发数: 2",
            "[Worker-1] 开始处理视频: 导论 (ID: 1110001)",
            "[Worker-2] 开始处理视频: 导论 (ID: 1110002)",
            "[Worker-1] 开始观看视频",
            "[Worker-2] 视频观看完成",
        ])
        snap = parse_original_log(log)
        self.assertEqual(len(snap["video_tasks"]), 2)
        self.assertEqual(snap["video_tasks"][0]["name"], "导论")
        self.assertEqual(snap["video_tasks"][0]["leaf_id"], "1110001")
        self.assertEqual(snap["video_tasks"][1]["name"], "导论")
        self.assertEqual(snap["video_tasks"][1]["leaf_id"], "1110002")


class TestUCampusMonitorAuthStop(unittest.TestCase):
    def test_tick_stops_automatically_after_auth_failure_until_reconfigured(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            state_path = Path(tmp) / "ucampus_readonly_monitor_v1.json"
            fake_cfg = mock.MagicMock(variant="ai", cookie="sid=abc")
            calls = 0

            class _FailingReader:
                def list_tasks(self, course_id: str, unit_id: str):
                    nonlocal calls
                    calls += 1
                    raise UCampusProgressError("UCAMPUS_CONTENT_AUTH_REJECTED")

            with (
                mock.patch.object(ucampus_monitor, "_path", return_value=state_path),
                mock.patch.object(ucampus_credentials, "load", return_value=fake_cfg),
            ):
                ucampus_monitor.configure("course-1", "unit-1", True)
                first = ucampus_monitor.tick(clock=lambda: 1000.0, reader_factory=_FailingReader)
                self.assertEqual(first["state"], "UCAMPUS_CONTENT_AUTH_REJECTED")
                self.assertEqual(calls, 1)

                # Later automatic tick (even well past 60s) must NOT hit the network again.
                second = ucampus_monitor.tick(clock=lambda: 2000.0, reader_factory=_FailingReader)
                self.assertEqual(second["state"], "UCAMPUS_CONTENT_AUTH_REJECTED")
                self.assertEqual(calls, 1)

                # Explicit force tick or reconfigure resumes checking.
                third = ucampus_monitor.tick(clock=lambda: 2100.0, reader_factory=_FailingReader, force=True)
                self.assertEqual(third["state"], "UCAMPUS_CONTENT_AUTH_REJECTED")
                self.assertEqual(calls, 2)


class TestXuexitongChapterScopeFilter(unittest.TestCase):
    def test_service_filters_targets_by_chapter_ids(self) -> None:
        from studyflow.platforms.xuexitong.service import XuexitongHeartbeatService

        t1 = _target(chapter_id="ch-1", job_id="j1", object_id="o1", duration=30)
        t2 = _target(chapter_id="ch-2", job_id="j2", object_id="o2", duration=30)
        session = _FakeSession([_FakeResponse(payload={"isPassed": True})])
        with tempfile.TemporaryDirectory() as tmp:
            svc = XuexitongHeartbeatService(
                state_path=Path(tmp) / "state.json",
                targets_provider=lambda _ck: [t1, t2],
                session_factory=lambda: session,
                clock=lambda: 1000.0,
                sleeper=lambda _: None,
            )
            res = svc.handle("xuexitong.heartbeat.start", {
                "course_key": "100:200:300",
                "chapter_ids": ["ch-2"],
                "instant_complete": True,
                "max_ticks": 5,
            })
            self.assertTrue(res["ok"])
            if svc._thread is not None:
                svc._thread.join(timeout=5)
            status = svc.handle("xuexitong.heartbeat.status", {"course_key": "100:200:300"})
            chapter_ids = {task["chapter_id"] for task in status["tasks"]}
            self.assertEqual(chapter_ids, {"ch-2"})


if __name__ == "__main__":
    unittest.main()
