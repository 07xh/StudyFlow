"""Regression tests for Batch B engine hardening (Zhidao patch, mastery auto, queue, UCampus monitor)."""
from __future__ import annotations

import json
import threading
from pathlib import Path

import pytest

from studyflow.platforms.ucampus import readonly_monitor
from studyflow.platforms.zhidao import zhs_mastery_auto as mastery_auto
from studyflow.platforms.zhidao import zhs_mastery_service as mastery_service
from studyflow.services import bridge, zhs_queue, zhs_upstream_patch


def test_hike_video_patch_exempts_final_report_from_5s_cooldown(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    sample = (
        "def play():\n"
        "        interval = 30\n\n"
        "        while played_time <= end_time:\n"
        "            if played_time >= end_time or not (int(played_time - prev_time) % interval):\n"
        "                if True:\n"
        "                    prev_time = ret_time\n"
        "        wipe_line()\n\n"
        "        # 人类延迟\n"
    )
    monkeypatch.setitem(
        zhs_upstream_patch.UPSTREAM_GIT_BLOBS,
        "hike/video.py",
        zhs_upstream_patch.git_blob_sha(sample),
    )
    patched = zhs_upstream_patch.transform("hike/video.py", sample)
    assert "if played_time >= end_time or (" in patched
    assert "and time.monotonic() - last_attempt >= 5.0" in patched


def test_mastery_auto_pausing_blocks_manual_writes_and_recovers_as_interrupted(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    course_key = "a" * 64
    monkeypatch.setattr(mastery_auto, "DATA", tmp_path)
    monkeypatch.setattr(mastery_auto, "STATUS_PATH", tmp_path / "status.json")
    path = mastery_auto._course_status_path(course_key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"course_key": course_key, "state": "pausing"}), encoding="utf-8")

    recovered = mastery_auto._loaded(course_key)
    assert recovered["state"] == "interrupted"

    monkeypatch.setattr(mastery_auto, "status", lambda _ck: {"course_key": course_key, "state": "pausing"})
    reply = bridge.dispatch({
        "id": "pausing-lock",
        "version": 1,
        "operation": "zhidao.mastery.round.start",
        "course_key": course_key,
        "knowledge_id": "12345",
    })
    assert reply == {"id": "pausing-lock", "ok": False, "error": "MASTERY_AUTO_RUNNING"}


def test_mastery_auto_control_rejects_terminal_and_stopping_overrides(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    course_key = "b" * 64
    monkeypatch.setattr(mastery_auto, "DATA", tmp_path)
    monkeypatch.setattr(mastery_auto, "STATUS_PATH", tmp_path / "status.json")
    alive = threading.Event()
    worker = threading.Thread(target=alive.wait, args=(5.0,), daemon=True)
    worker.start()
    try:
        with mastery_auto._LOCK:
            mastery_auto._THREAD = worker
            mastery_auto._STOP.clear()
            mastery_auto._STATUS.clear()
            mastery_auto._STATUS.update({"course_key": course_key, "state": "completed"})
        with pytest.raises(mastery_service.MasteryError) as exc:
            mastery_auto.control(course_key, "stop")
        assert exc.value.code == "MASTERY_AUTO_NOT_RUNNING"

        with mastery_auto._LOCK:
            mastery_auto._STOP.set()
            mastery_auto._STATUS["state"] = "stopping"
        out = mastery_auto.control(course_key, "resume")
        assert out["state"] == "stopping"
    finally:
        alive.set()
        worker.join(timeout=2.0)
        with mastery_auto._LOCK:
            mastery_auto._THREAD = None
            mastery_auto._STOP.clear()
            mastery_auto._STATUS.clear()


def test_zhs_queue_baseline_progress_preserves_float() -> None:
    # 12.5 must not be truncated to 12, otherwise unchanged 12.5 > 12 would look like progress.
    assert zhs_queue._progress_delta_status(12.5, 12.5) == 16
    assert zhs_queue._progress_delta_status(12.5, 12) == 0


def test_ucampus_readonly_monitor_force_tick_bypasses_60s_cooldown(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    state_file = tmp_path / "ucampus-monitor.json"
    monkeypatch.setattr(readonly_monitor, "_path", lambda: state_file)
    monkeypatch.setattr(readonly_monitor, "_session_marker", lambda: "f" * 64)

    now = 1_000_000.0
    readonly_monitor.configure("course-v2:test", "unit-1", True)

    calls = 0

    class FakeReader:
        def list_tasks(self, course_id: str, unit_id: str):
            nonlocal calls
            calls += 1
            return [{"id": "t1", "required": True, "completed": True}]

    readonly_monitor.tick(reader_factory=FakeReader, clock=lambda: now - 5.0)
    assert calls == 1
    readonly_monitor.tick(force=False, reader_factory=FakeReader, clock=lambda: now)
    assert calls == 1
    out = readonly_monitor.tick(force=True, reader_factory=FakeReader, clock=lambda: now)
    assert calls == 2
    assert out["state"] == "verified"
