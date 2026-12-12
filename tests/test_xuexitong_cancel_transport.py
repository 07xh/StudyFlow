"""Stop means no new network request; all transports below are test doubles."""
import threading
from types import SimpleNamespace
from unittest.mock import Mock

from studyflow.platforms.xuexitong.heartbeat import HeartbeatSender
from studyflow.platforms.xuexitong.service import _SerializedSession


def test_stop_during_sender_wait_never_starts_request():
    stop = threading.Event()
    transport = Mock()
    limiter = Mock()
    limiter.limit_rate.side_effect = lambda **kwargs: stop.set()
    packet = SimpleNamespace(task_id="test", playing_time=0, duration=10,
                             url="https://example.invalid", params={}, headers={})
    result = HeartbeatSender(transport, limiter=limiter).send(packet, cancel_event=stop)
    transport.get.assert_not_called()
    assert result.state.value == "cancelled"
    assert result.attempts == 0


def test_stop_during_serialized_spacing_never_starts_request():
    transport = Mock()
    session = _SerializedSession(transport, min_interval=60)
    session.get("https://example.invalid")
    stop = threading.Event()

    class CancelDuringWait:
        is_set = stop.is_set
        def wait(self, seconds):
            assert seconds > 0
            stop.set()
            return True

    packet = SimpleNamespace(task_id="test", playing_time=0, duration=10,
                             url="https://example.invalid", params={}, headers={})
    sender = HeartbeatSender(session, limiter=Mock(), cancellable_get=session.get_cancellable)
    result = sender.send(packet, cancel_event=CancelDuringWait())
    assert transport.get.call_count == 1
    assert result.state.value == "cancelled"
    assert result.attempts == 0
