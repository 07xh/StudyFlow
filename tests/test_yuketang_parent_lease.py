"""Offline parent-ownership contract using inert stand-ins for legacy workers."""
from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
LEASE = "STUDYFLOW_WATCH_PARENT_PIPE"


def _worker(body, *, stdin=subprocess.PIPE):
    script = (
        "import pathlib, sys, time; "
        "from studyflow.services import legacy_playback as legacy; "
        "legacy._run_exclusive = lambda platform, run: run(); "
        f"legacy.run_yuketang_original = lambda: ({body})[-1]; "
        "sys.exit(legacy.main(['--legacy-yuketang']))"
    )
    return subprocess.Popen(
        [sys.executable, "-c", script],
        cwd=ROOT,
        env={**os.environ, "PYTHONPATH": str(ROOT / "src"), LEASE: "1"},
        stdin=stdin,
    )


def _finish(child):
    if child.stdin is not None:
        child.stdin.close()
    if child.poll() is None:
        child.kill()
    child.wait(timeout=5)


def test_rain_worker_exits_after_only_owner_closes_pipe(tmp_path):
    marker = tmp_path / "worker-ready"
    child = _worker(f"pathlib.Path({str(marker)!r}).touch(), time.sleep(30), 0")
    try:
        deadline = time.monotonic() + 8
        while not marker.exists() and child.poll() is None and time.monotonic() < deadline:
            time.sleep(.02)
        assert marker.exists(), "inert worker did not start while the lease was held"
        child.stdin.close()
        assert child.wait(timeout=5) == 15
    finally:
        _finish(child)


def test_rain_worker_with_invalid_managed_stdin_never_calls_legacy_worker():
    child = _worker("None, 42", stdin=subprocess.DEVNULL)
    try:
        assert child.wait(timeout=5) == 15
    finally:
        _finish(child)


def test_rain_worker_normal_exit_preserves_original_result_while_lease_is_held():
    child = _worker("None, 42")
    try:
        assert child.wait(timeout=5) == 42
    finally:
        _finish(child)


def test_rust_uses_parent_pipe_for_both_validated_platforms():
    path = ROOT / "src-tauri/src/legacy_tasks.rs"
    rust = path.read_text(encoding="utf-8")
    launch = rust.split("fn legacy_start_blocking", 1)[1].split(
        "command.stdout(Stdio::null())", 1)[0]
    lease = launch.rsplit('command.arg("--legacy-yuketang")', 1)[1]
    assert 'command.env("STUDYFLOW_WATCH_PARENT_PIPE", "1");' in lease
    assert "command.stdin(Stdio::piped());" in lease
    assert "command.stdin(Stdio::null());" not in lease
