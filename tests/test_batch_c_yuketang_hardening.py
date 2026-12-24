"""Regression tests for Batch C Yuketang protocol, progress parsing, and lifecycle hardening."""
from __future__ import annotations

import importlib.util
from pathlib import Path
from types import SimpleNamespace

from studyflow.services.yuketang_progress import parse_original_log

ROOT = Path(__file__).resolve().parents[1]


def _load_yuketang_main():
    spec = importlib.util.spec_from_file_location("yuketang_main_test", ROOT / "legacy/yuketang/main.py")
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_worker_end_and_batch_done_are_not_hijacked_by_video_titles() -> None:
    log = "\n".join([
        "开始并发观看视频，最大并发数: 2",
        "[Worker-1] 开始处理视频: 异常处理与已停止状态 (ID: 1001)",
        "[主线程] ❌ (1/2) 失败 (观看失败): 任务成功完成后的总结",
    ])
    snap = parse_original_log(log)
    assert snap["video_tasks"][0]["state"] == "preparing"
    assert snap["failed"] == 1
    assert snap["success"] == 0


def test_server_initial_caps_percent_and_serial_mode_counts_stopped() -> None:
    assert parse_original_log("当前进度: 150.0%, 最后位置: 20.0s")["server_percent"] is None
    assert parse_original_log("当前进度: 45.5%, 最后位置: 20.0s")["server_percent"] == 45.5
    log = "\n".join([
        "开始批量观看视频",
        "准备观看 2 个视频",
        "正在处理第 1/2 个视频",
        "✅ 视频观看完成",
        "正在处理第 2/2 个视频",
        "⏹ 已停止",
    ])
    snap = parse_original_log(log)
    assert snap["success"] == 1
    assert snap["stopped"] == 1
    assert snap["processed"] == 2


def test_yuketang_videoend_has_contiguous_sequence_and_resets_across_videos(monkeypatch) -> None:
    mod = _load_yuketang_main()
    monkeypatch.setattr(mod.time, "sleep", lambda _s: None)
    monkeypatch.setattr(mod.random, "random", lambda: 0.99)

    sent_batches: list[list[dict]] = []

    class FakeSession:
        def post(self, _url, **_kwargs):
            sent_batches.append(_kwargs["json"]["heart_data"])
            return SimpleNamespace(status_code=200, json=lambda: {"code": 0})

        def get(self, _url, **_kwargs):
            return SimpleNamespace(
                status_code=200,
                json=lambda: {"code": 0, "data": {"1001": {"rate": 1.0, "last_point": 10.0}}},
            )

    hb = mod.YuketangHeartbeat({"sessionid": "test"})
    hb.session = FakeSession()
    hb.set_video_params("u1", "c1", "1001", "s1", "cl1", "cc1", 10, "csrf", "uni", "uv")
    assert hb.simulate_video_watching(total_duration=10, speed=1.0, interval=5, start_position=0) is True
    seqs = [ev["sq"] for batch in sent_batches for ev in batch]
    assert seqs == list(range(1, len(seqs) + 1)), f"sequence gap detected: {seqs}"
    assert sent_batches[-1][-1]["et"] == "videoend"

    # Reusing the same instance in serial mode must reset sequence to 0.
    hb.set_video_params("u1", "c1", "1002", "s1", "cl1", "cc1", 10, "csrf", "uni", "uv")
    assert hb.sequence == 0
    assert hb.session_first_position is None


def test_yuketang_aborts_immediately_on_401_heartbeat(monkeypatch) -> None:
    mod = _load_yuketang_main()
    sleeps = 0

    def fake_sleep(_s):
        nonlocal sleeps
        sleeps += 1

    monkeypatch.setattr(mod.time, "sleep", fake_sleep)

    class DeadSession:
        def post(self, _url, **_kwargs):
            return SimpleNamespace(status_code=401, json=lambda: {})

    hb = mod.YuketangHeartbeat({"sessionid": "test"})
    hb.session = DeadSession()
    hb.set_video_params("u1", "c1", "1001", "s1", "cl1", "cc1", 600, "csrf", "uni", "uv")
    assert hb.simulate_video_watching(total_duration=600, speed=1.0, interval=5, start_position=0) is False
    assert sleeps == 0
