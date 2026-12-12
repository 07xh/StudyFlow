"""Regression for local cancellation; no real platform or transport calls."""
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Event, Thread
import unittest

from unittest.mock import Mock

from test_xuexitong_heartbeat import FakeClock, FakeResponse, FakeSession, make_sender, make_target
from studyflow.platforms.xuexitong.heartbeat import HeartbeatResult, SendState
from studyflow.platforms.xuexitong.runner import HeartbeatTaskRunner, RunConfig, TaskState, VideoStatus
from studyflow.platforms.xuexitong.state import StateStore


class TestStoppedSnapshot(unittest.TestCase):
    def setUp(self) -> None:
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.store = StateStore(str(Path(temp.name) / "state.json"))
        self.events = []

    def make_runner(self, session, **config) -> HeartbeatTaskRunner:
        clock = FakeClock()
        return HeartbeatTaskRunner(
            make_target(duration=5),
            make_sender(session, clock=clock),
            RunConfig(heartbeat_interval_video_seconds=30, tick_seconds=5, max_ticks=4,
                      account_marker="a", run_id="r", **config),
            store=self.store, clock=clock, sleeper=clock.sleep,
            on_event=lambda event, payload: self.events.append((event, payload)),
        )

    def assert_stopped(self, runner):
        self.assertEqual(runner.snapshot.state, TaskState.STOPPED.value)
        persisted = self.store.load(runner.target.task_id, "a")
        self.assertEqual(persisted.to_dict(), runner.snapshot.to_dict())
        self.assertFalse(persisted.confirmed)
        self.assertFalse(persisted.server_confirmed)
        self.assertFalse(persisted.resumable)
        self.assertFalse(any(evt == "task.finished" for evt, _ in self.events))

    def test_stop_before_start_never_reads_or_sends(self):
        provider = Mock(side_effect=AssertionError("unexpected status request"))
        session = FakeSession()
        runner = self.make_runner(session, instant_complete=False, status_provider=provider)
        runner.stop()
        runner.start()
        self.assert_stopped(runner)
        provider.assert_not_called()
        self.assertEqual(session.calls, [])
        self.assertFalse(any(evt == "task.state" and data["state"] == "running"
                             for evt, data in self.events))

    def test_auth_challenge_and_access_denial_never_send_again(self):
        for status, text, reason in (
            (403, "请输入验证码", "captcha"),
            (403, "https://passport2.chaoxing.com/login", "session_expired"),
            (403, "forbidden", "forbidden"),
            (429, "too many requests", "rate_limited"),
            (503, "unavailable", "http_error"),
        ):
            with self.subTest(reason=reason):
                provider = Mock(return_value=VideoStatus("unused", "", 5, 0, False))
                session = FakeSession([FakeResponse(status=status, text=text)])
                runner = self.make_runner(session, instant_complete=False,
                                          status_provider=provider, verify_after_run=True)
                snapshot = runner.start()
                self.assertEqual(snapshot.end_reason, reason)
                self.assertEqual(snapshot.state, TaskState.FAILED.value)
                self.assertEqual(len(session.calls), 1)
                self.assertEqual(provider.call_count, 2 if reason == "http_error" else 1)

    def test_delayed_confirmed_result_does_not_change_stopped_checkpoint(self):
        session = FakeSession([FakeResponse(payload={"isPassed": True})])
        runner = self.make_runner(session, instant_complete=False)
        session.on_get = lambda _: runner.stop()
        runner.start()
        self.assert_stopped(runner)
        self.assertEqual(runner.snapshot.playing_time, 0)
        self.assertEqual(runner.snapshot.sent_count, 0)

    def test_delayed_fatal_result_does_not_finish_stopped_run(self):
        runner = self.make_runner(FakeSession(), instant_complete=False)

        def late_result(_packet):
            runner.stop()
            return HeartbeatResult(
                SendState.SESSION_EXPIRED, False, False, None,
                runner.target.task_id, 0, 5, 0,
            )

        runner.sender.send = Mock(side_effect=late_result)
        runner.start()
        self.assert_stopped(runner)

    def test_stop_while_final_read_is_in_flight_discards_result(self):
        entered, release = Event(), Event()
        reads = []

        def provider(target):
            reads.append(target.task_id)
            if len(reads) == 1:
                return VideoStatus(target.object_id, "", 5, 0, False)
            entered.set()
            if not release.wait(3):
                raise RuntimeError("test read was not released")
            return VideoStatus(target.object_id, "", 5, 5, True)

        runner = self.make_runner(FakeSession([FakeResponse(status=401)]),
                                  instant_complete=False, status_provider=provider,
                                  verify_after_run=True)
        worker = Thread(target=runner.start, daemon=True)
        worker.start()
        try:
            self.assertTrue(entered.wait(2))
            runner.stop()
        finally:
            release.set()
            worker.join(3)
        self.assertFalse(worker.is_alive())
        self.assert_stopped(runner)
        self.assertEqual(runner.snapshot.server_play_time, 0)
        self.assertFalse(any(evt == "heartbeat.verified" for evt, _ in self.events))

    def test_stop_during_initial_read_prevents_stale_local_calibration(self):
        session = FakeSession()

        def provider(target):
            runner.stop()
            return VideoStatus(target.object_id, "", 5, 5, True)

        runner = self.make_runner(session, instant_complete=False, status_provider=provider)
        runner.start()
        self.assert_stopped(runner)
        self.assertEqual(runner.snapshot.server_play_time, 0)
        self.assertEqual(session.calls, [])
