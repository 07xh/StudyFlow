"""Launch *unchanged* legacy playback executors in isolated child processes.

This module is a process/identity adapter, not a heartbeat implementation.
Zhidao uses its installed ZHS 0.1.5 task launcher; YKT runs the byte-for-byte
upstream main.py from the StudyFlow Windows package. No algorithm replacement.
"""
from __future__ import annotations

import errno
import hashlib
import hmac
import json
import os
import re
import runpy
import signal
import subprocess
import sys
import tempfile
import threading
import time
from contextlib import ExitStack, contextmanager
from pathlib import Path

from studyflow.platforms.yuketang.credentials import load as load_yuketang
from studyflow.platforms.yuketang.legacy_config import (
    default_config_home,
    prepare_environment,
)
from studyflow.platforms.zhidao.courses import progress_key
from studyflow.platforms.zhidao.legacy_runtime import installation_root
from studyflow.platforms.zhidao.zhs_scope import (
    ScopeFailed,
    ScopeInvalid,
    ScopeLimitReached,
    ScopeUnconfirmed,
    scoped_upstream_play,
)
from studyflow.platforms.zhidao.zhs_settings import (
    validate_run_settings as validate_zhs_settings,
)
from studyflow.services.zhs_resource_monitor import create_resource_monitor

COURSE_KEY = re.compile(r"^[a-f0-9]{64}$")
ID = re.compile(r"^[0-9]{1,20}$")
MONITOR_TOKEN = re.compile(r"^[0-9a-f]{32}$")


def _legacy_source() -> Path:
    # PyInstaller copies the original under the bundle's internal directory.
    if getattr(sys, "frozen", False):
        return Path(sys._MEIPASS) / "legacy" / "yuketang" / "main.py"
    return Path(__file__).resolve().parents[3] / "legacy" / "yuketang" / "main.py"


def run_yuketang_original() -> int:
    cfg = load_yuketang()
    if cfg is None:
        return 4
    from studyflow.platforms.yuketang.readonly import is_changjiang_instance
    configured_base = getattr(cfg, "base_url", None) or os.environ.get("YKT_BASE_URL")
    if configured_base:
        try:
            if not is_changjiang_instance(configured_base):
                return 6  # Legacy main.py only supports changjiang.yuketang.cn
        except ValueError:
            return 6
    original = _legacy_source()
    if not original.is_file():
        return 5
    values = {
        "SESSION_ID": cfg.session_id,
        "CSRF_TOKEN": cfg.csrf_token,
        "CLASSROOM_ID": cfg.classroom_id,
        "UNIVERSITY_ID": cfg.university_id,
        "SIGN": cfg.sign,
    }
    # Override an old .env with the currently chosen StudyFlow credential.
    os.environ.update(values)
    root = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
    log_root = root / "StudyFlow" / "legacy-logs"
    # Keep each run isolated, and prune only old per-run directories.
    from studyflow.services.yuketang_progress import RUN_ID, prune_session_logs
    run_id = os.environ.get("STUDYFLOW_YKT_RUN_ID", "")
    scoped_run_id = run_id if RUN_ID.fullmatch(run_id) else ""
    prune_session_logs(log_root, keep_run_id=scoped_run_id or None)
    log_dir = log_root / scoped_run_id if scoped_run_id else log_root
    log_dir.mkdir(parents=True, exist_ok=True)
    os.environ["YKT_HOME"] = str(log_dir)
    # Keep scoped progress logs and load original launcher options.
    try:
        prepare_environment(default_config_home())
    except Exception:
        return 5
    # Upstream main.py configures its own task settings and app logger.
    # Do not import it in the GUI/JSONL process: it redirects stdout/stderr.
    try:
        from studyflow.services.yuketang_worker_observer import (
            attribute_worker_progress,
        )
        # Only annotate output from the original Worker's actual call stack.
        # This never modifies legacy/yuketang/main.py or network payloads.
        with attribute_worker_progress():
            runpy.run_path(str(original), run_name="__main__")
        return 0
    except SystemExit as exc:
        if isinstance(exc.code, int):
            return exc.code
        return 1
    except Exception:
        # Never print a raw exception that could contain request credentials.
        return 1
    finally:
        # Preserve the active run for UI diagnostics; prune it on a later launch.
        prune_session_logs(log_root, keep_run_id=scoped_run_id or None)


def _current_course_row(key: str) -> dict:
    """Resolve only a fresh course from the currently authenticated cache."""
    if not isinstance(key, str) or COURSE_KEY.fullmatch(key) is None:
        raise RuntimeError("INVALID_COURSE")
    data_dir = Path.home() / ".zhs"
    try:
        cookie = (data_dir / "cookies.json").read_bytes()
        salt = (data_dir / "zhidao-cache-salt.bin").read_bytes()
        cache_path = data_dir / "zhidao-courses.json"
        if cache_path.stat().st_size > 12 * 1024 * 1024:
            raise RuntimeError("INVALID_CACHE")
        cache = json.loads(cache_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise RuntimeError("SESSION_NOT_READY") from exc
    if len(salt) != 32 or not cookie:
        raise RuntimeError("SESSION_NOT_READY")
    fingerprint = hmac.new(salt, cookie, hashlib.sha256).hexdigest()
    if not isinstance(cache, dict) or cache.get("source") != "zhidao" or cache.get("schemaVersion") != 4:
        raise RuntimeError("INVALID_CACHE")
    if not hmac.compare_digest(str(cache.get("sessionFingerprint") or ""), fingerprint):
        raise RuntimeError("SESSION_CHANGED")
    if not isinstance(cache.get("courses"), list):
        raise RuntimeError("INVALID_CACHE")
    matches = [c for c in cache["courses"]
               if isinstance(c, dict) and c.get("courseType") in ("ai", "shared")
               and progress_key(c) == key and c.get("stale") is not True]
    if len(matches) != 1:
        raise RuntimeError("COURSE_NOT_FOUND")
    return matches[0]


def _ai_course_ids(row: dict) -> tuple[str, str]:
    course_id, class_id = str(row.get("courseId") or ""), str(row.get("classId") or "")
    if not ID.fullmatch(course_id) or not ID.fullmatch(class_id):
        raise RuntimeError("INVALID_COURSE")
    if int(course_id) <= 0 or int(class_id) <= 0:
        raise RuntimeError("INVALID_COURSE")
    return course_id, class_id


def _course_ids_for_current_session(key: str) -> tuple[str, str]:
    """Retain the original AI-course helper for existing integrations."""
    row = _current_course_row(key)
    if row.get("courseType") != "ai":
        raise RuntimeError("COURSE_NOT_AI")
    return _ai_course_ids(row)


# ZHS 0.1.5's parse_play_url captures only [A-Za-z0-9]+. Its parser
# truncates an opaque recruitAndCourseId at '/', '+', '=', or '%' even when
# the URL is correctly percent-encoded. Never pass a truncated identity.
_SHARED_ROUTE = re.compile(r"^[A-Za-z0-9]{1,512}$")


def _shared_play_arguments(row: dict) -> list[str]:
    """Choose only a route ZHS 0.1.5 can resolve without truncation."""
    route = str(row.get("recruitAndCourseId") or "").strip()
    if _SHARED_ROUTE.fullmatch(route):
        url = "https://studyvideoh5.zhihuishu.com/stuStudy?recruitAndCourseId=" + route
        return ["play", "--url", url]
    # Upstream -c resolves courseId to the current session's exact opaque
    # recruitAndCourseId; it avoids the narrower play-URL parser entirely.
    course_id = str(row.get("courseId") or "").strip()
    if ID.fullmatch(course_id) and int(course_id) > 0:
        return ["play", "-c", course_id, "--type", "zhidao"]
    # Do not fabricate or truncate a course identifier on fallback.
    raise RuntimeError("COURSE_ROUTE_UNAVAILABLE")


def _zhs_monitor_source() -> Path:
    """Original read-only console observer, copied byte-for-byte from ZHSDesktop."""
    if getattr(sys, "frozen", False):
        return Path(sys._MEIPASS) / "legacy" / "zhidao" / "ZHS-ConsoleMonitor.py"
    return Path(__file__).resolve().parents[3] / "legacy" / "zhidao" / "ZHS-ConsoleMonitor.py"


class _RefreshingZhsSink:
    """Refresh unchanged numeric output at most every five seconds.

    The vendored observer intentionally suppresses duplicate frames. Without
    periodic refresh, a running CLI reporting the same percentage would look
    stale after the Rust supervisor's 18-second freshness window. This wrapper
    never generates or sends heartbeats; it only refreshes local observations.
    """

    def __init__(self, sink):
        self.sink = sink
        self.last_publish = time.monotonic()
        self.disabled = False
        # stdout and stderr may be written from different ZHS worker threads.
        # Serialize local observer state; never touch the upstream sender.
        self._lock = threading.Lock()

    def mark_resource(self, kind: str, name: object) -> None:
        # Same lock as stdout/stderr observations: a resource switch and a
        # numeric console update cannot publish mismatched snapshots.
        with self._lock:
            if self.disabled or not hasattr(self.sink, "mark_resource"):
                return
            try:
                self.sink.mark_resource(kind, name)
                self.last_publish = time.monotonic()
            except Exception:
                self.disabled = True

    def receive(self, chunk: str) -> None:
        with self._lock:
            # Monitoring is strictly optional. Once its filesystem fails, disable
            # telemetry for this run rather than retrying failed writes on every
            # CLI output chunk. Do not change the original executor's result.
            if self.disabled:
                return
            previous = self.sink.last_snapshot
            now = time.monotonic()
            refresh_due = previous is not None and now - self.last_publish >= 5.0
            has_heartbeat = callable(getattr(self.sink, "heartbeat", None))
            if refresh_due and not has_heartbeat:
                self.sink.last_snapshot = None
            try:
                self.sink.receive(chunk)
                current = self.sink.last_snapshot
                if (refresh_due and has_heartbeat and current is not None
                        and current == previous
                        and getattr(self.sink, "_last_receive_matched", True)):
                    # Only refresh process heartbeat_at on valid frames; never fake progress_changed_at.
                    self.sink.heartbeat()
            except Exception:
                # Original StdoutObserver already isolates observer errors; keep
                # this wrapper best-effort too and stop repeated expensive retries.
                self.sink.last_snapshot = previous
                self.disabled = True
                return
            if current is None:
                # No valid numeric output: unrelated CLI chatter must not reset
                # refresh cadence or revive a last-known percentage.
                self.sink.last_snapshot = previous
            elif refresh_due or current != previous:
                self.last_publish = now


# Per-run *bounded category*, not a traceback: ZHS CLI errors may contain
# cookies, request URLs, headers or user details. Never persist exception text.
_ZHS_DIAGNOSTIC_CODES = frozenset({
    "CAPTCHA_REQUIRED", "TIME_RESTRICTED", "LOGIN_REQUIRED",
    "NETWORK_ERROR", "LOCAL_FILE_MISSING", "FILE_PERMISSION_DENIED",
    "INTERACTIVE_INPUT_REQUIRED", "UPSTREAM_NONZERO_EXIT",
    "EXECUTOR_EXCEPTION", "WORKER_ENTRY_EXCEPTION",
    "ZHS_SESSION_PREFLIGHT_FAILED", "ZHS_COURSE_URL_FAILED",
    "ZHS_COOKIE_RESTORE_FAILED", "ZHS_SESSION_EXPIRED",
    "ZHS_SESSION_UNAVAILABLE",
})


def _classify_zhs_failure(exc: BaseException) -> str:
    name = type(exc).__name__
    if name == "CaptchaRequired":
        return "CAPTCHA_REQUIRED"
    if name == "TimeLimitExceeded":
        return "TIME_RESTRICTED"
    if name in ("AuthenticationError", "LoginError", "LoginExpired", "UnauthorizedError"):
        return "LOGIN_REQUIRED"
    if isinstance(exc, (ConnectionError, TimeoutError)) or name in (
        "ConnectionError", "ReadTimeout", "ConnectTimeout", "HTTPError", "RequestException",
    ):
        return "NETWORK_ERROR"
    if isinstance(exc, FileNotFoundError):
        return "LOCAL_FILE_MISSING"
    if isinstance(exc, PermissionError):
        return "FILE_PERMISSION_DENIED"
    if isinstance(exc, EOFError):
        return "INTERACTIVE_INPUT_REQUIRED"
    return "EXECUTOR_EXCEPTION"


def _write_zhs_diagnostic(monitor_token: str | None, code: str) -> None:
    if (monitor_token is None or MONITOR_TOKEN.fullmatch(monitor_token) is None
            or code not in _ZHS_DIAGNOSTIC_CODES):
        return
    # Local per-run file is consumed and removed by the Rust supervisor on exit.
    # Does not contain course IDs, endpoints, exception strings or credentials.
    try:
        root = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local")) / "StudyFlow"
        root.mkdir(parents=True, exist_ok=True)
        destination = root / f"zhs-diagnostic-{monitor_token}.json"
        payload = json.dumps({"v": 1, "token": monitor_token, "code": code,
                              "at": time.time()}, separators=(",", ":"))
        fd, temporary = tempfile.mkstemp(prefix=".zhs-diag-", suffix=".tmp", dir=root)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as stream:
                stream.write(payload)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary, destination)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)
    except OSError:
        # Telemetry is optional. Never alter the original ZHS exit semantics.
        pass


@contextmanager
def _observe_zhs_cli_stages(completion_threshold: int | None = None, is_ai: bool = False):
    """Read-only markers around ZHS 0.1.5's existing CLI stages.

    Upstream `play()` can intentionally raise typer.Exit(1) when the
    session preflight returns None or the URL dispatcher raises. Such exits
    carry no exception for the outer supervisor to classify. Wrap only these
    entry points for the lifetime of this dedicated worker invocation; never
    change their arguments, return values, exceptions or network behavior.
    """
    upstream = sys.modules.get("zhs.__main__")
    markers = {"failure": None}
    originals = {}
    if upstream is not None:
        original_load = getattr(upstream, "_load_config_and_session", None)
        if callable(original_load):
            def checked_load(*args, **kwargs):
                # ZHS bootstrap reads local cookies and checks the session
                # before it raises typer.Exit(1). Observe the two decisions
                # without replacing credentials, responses or network calls.
                bootstrap = sys.modules.get("zhs.cli.bootstrap")
                restored = {}
                if bootstrap is not None:
                    restore_cookies = getattr(bootstrap, "try_restore_cookies", None)
                    if callable(restore_cookies):
                        def observed_restore(*a, **kw):
                            outcome = restore_cookies(*a, **kw)
                            if not outcome:
                                markers["failure"] = "ZHS_COOKIE_RESTORE_FAILED"
                            return outcome
                        restored["try_restore_cookies"] = restore_cookies
                        bootstrap.try_restore_cookies = observed_restore
                    verify_session = getattr(bootstrap, "verify_session", None)
                    if callable(verify_session):
                        def observed_verify(*a, **kw):
                            outcome = verify_session(*a, **kw)
                            name = getattr(outcome, "name", None)
                            if name == "EXPIRED":
                                markers["failure"] = "ZHS_SESSION_EXPIRED"
                            elif name == "UNAVAILABLE":
                                markers["failure"] = "ZHS_SESSION_UNAVAILABLE"
                            return outcome
                        restored["verify_session"] = verify_session
                        bootstrap.verify_session = observed_verify
                try:
                    result = original_load(*args, **kwargs)
                    # Per-course local execution target only. The platform's
                    # server completion status is still verified independently.
                    # Adjust in-memory settings after upstream session preflight;
                    # never write or patch ~/.zhs/config.toml or heartbeat payloads.
                    if result is not None and completion_threshold is not None:
                        config, _session = result
                        if is_ai:
                            config.video.ai_threshold = completion_threshold
                        else:
                            config.threshold = completion_threshold / 100.0
                finally:
                    if bootstrap is not None:
                        for name, original in restored.items():
                            setattr(bootstrap, name, original)
                if result is None and markers["failure"] is None:
                    markers["failure"] = "ZHS_SESSION_PREFLIGHT_FAILED"
                return result
            originals["_load_config_and_session"] = original_load
            upstream._load_config_and_session = checked_load
        original_url = getattr(upstream, "_dispatch_play_url", None)
        if callable(original_url):
            def checked_url(*args, **kwargs):
                try:
                    return original_url(*args, **kwargs)
                except Exception:
                    markers["failure"] = "ZHS_COURSE_URL_FAILED"
                    raise
            originals["_dispatch_play_url"] = original_url
            upstream._dispatch_play_url = checked_url
    try:
        yield markers
    finally:
        for name, original in originals.items():
            setattr(upstream, name, original)


def _run_bundled_zhs_args(arguments: list[str], monitor_token: str | None = None,
                          options: dict | None = None, is_ai: bool = False,
                          target_resource=None) -> int | None:
    """Run upstream ZHS 0.1.5 CLI unchanged; None means no bundled runtime."""
    from importlib.metadata import PackageNotFoundError, version
    try:
        if version("zhs") != "0.1.5":
            return None
        from zhs.__main__ import app as zhs_app
    except (ImportError, PackageNotFoundError, ValueError):
        return None
    original_stdout = sys.stdout
    original_stderr = sys.stderr
    sink = None
    stage = {"failure": None}
    try:
        if monitor_token:
            try:
                original = _zhs_monitor_source()
                if original.is_file():
                    observer = runpy.run_path(str(original), run_name="studyflow_vendor_zhs_monitor")
                    root = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
                    sink = _RefreshingZhsSink(
                        create_resource_monitor(
                            observer["NumericTelemetry"], monitor_token, directory=root / "StudyFlow"
                        )
                    )
                    # Rich-based CLIs may emit progress to stderr, not stdout.
                    # Each observer forwards output unchanged and stores numbers only.
                    sys.stdout = observer["StdoutObserver"](original_stdout, sink)
                    sys.stderr = observer["StdoutObserver"](original_stderr, sink)
            except (OSError, ValueError, KeyError):
                sink = None
                sys.stdout = original_stdout
                sys.stderr = original_stderr
        # Per-run scope only controls the original traversal; not heartbeat sender.
        with _observe_zhs_cli_stages(
            options.get("completion_threshold") if options is not None else None, is_ai
        ) as stage:
            scope_extra = {"target_resource": target_resource} if target_resource is not None else {}
            with scoped_upstream_play(
                options, is_ai,
                on_resource=sink.mark_resource if sink is not None else None,
                **scope_extra,
            ):
                result = zhs_app(args=arguments, standalone_mode=False)
        # Click/Typer may return an exit code when standalone_mode is false.
        code = result if isinstance(result, int) else 0
        if code != 0:
            _write_zhs_diagnostic(monitor_token, stage["failure"] or "UPSTREAM_NONZERO_EXIT")
        return code
    except ScopeLimitReached:
        return 12
    except ScopeFailed as exc:
        _write_zhs_diagnostic(monitor_token, _classify_zhs_failure(exc.__cause__ or exc))
        return 13
    except ScopeUnconfirmed:
        # An incomplete server resource would have been skipped without an update.
        return 16
    except ScopeInvalid:
        return 14
    except SystemExit as exc:
        code = exc.code if isinstance(exc.code, int) else 1
        if code != 0:
            _write_zhs_diagnostic(monitor_token, stage["failure"] or "UPSTREAM_NONZERO_EXIT")
        return code
    except EOFError:
        # A hidden, noninteractive process cannot answer an upstream prompt.
        _write_zhs_diagnostic(monitor_token, "INTERACTIVE_INPUT_REQUIRED")
        return 9
    except Exception as exc:
        # Click's Exit(code) is not SystemExit; do not mark an exit(0) as a failure.
        if type(exc).__name__ == "Exit" and isinstance(getattr(exc, "exit_code", None), int):
            if exc.exit_code != 0:
                _write_zhs_diagnostic(monitor_token, stage["failure"] or "UPSTREAM_NONZERO_EXIT")
            return exc.exit_code
        _write_zhs_diagnostic(monitor_token, _classify_zhs_failure(exc))
        return 1
    finally:
        # The Rust supervisor reads the final numeric observation before
        # deleting it. Removing this in the worker loses the last frame.
        sys.stdout = original_stdout
        sys.stderr = original_stderr


def _run_bundled_zhs(course_id: str, class_id: str, monitor_token: str | None = None) -> int | None:
    """Compatibility wrapper for the original AI-course invocation."""
    return _run_bundled_zhs_args(
        ["play", "-c", f"{course_id}:{class_id}", "--type", "ai"], monitor_token
    )


def _terminate_owned_fallback_tree(child: subprocess.Popen) -> None:
    """Terminate only the fresh process group owned by this legacy fallback."""
    if os.name == "nt":
        if child.poll() is None:
            # taskkill /T is PID-scoped and covers descendants when the parent
            # could not assign this worker to a Windows Job Object.
            from studyflow.services.zhs_queue import terminate
            terminate(child)
        return

    # The fallback is launched with start_new_session=True, so its PID is the
    # process-group ID. Send TERM first, then KILL any surviving descendants
    # even if the group leader itself exited promptly.
    try:
        os.killpg(child.pid, signal.SIGTERM)
    except ProcessLookupError:
        if child.poll() is None:
            child.terminate()
    except OSError:
        if child.poll() is None:
            child.terminate()
    try:
        # Leave time for the supervising worker's three-second graceful wait.
        child.wait(timeout=2)
    except subprocess.TimeoutExpired:
        pass
    try:
        os.killpg(child.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    except OSError:
        if child.poll() is None:
            child.kill()
    if child.poll() is None:
        child.wait()


def _wait_for_owned_fallback(child: subprocess.Popen, poll_interval: float = 0.1) -> int:
    """Watch parent-lease loss while waiting; reap the exact owned child tree."""
    from studyflow.services import zhs_queue

    while True:
        if zhs_queue._PARENT_DISCONNECTED.is_set():
            _terminate_owned_fallback_tree(child)
            return 15
        try:
            return child.wait(timeout=poll_interval)
        except subprocess.TimeoutExpired:
            continue


def run_zhidao_original(course_key: str, monitor_token: str | None = None, zhs_options: dict | None = None,
                        target_resource=None) -> int:
    if monitor_token is not None and MONITOR_TOKEN.fullmatch(monitor_token) is None:
        return 2
    try:
        options = validate_zhs_settings(zhs_options) if zhs_options is not None else None
    except ValueError:
        return 2
    try:
        course = _current_course_row(course_key)
        is_ai = course["courseType"] == "ai"
        if is_ai:
            course_id, class_id = _ai_course_ids(course)
            arguments = ["play", "-c", f"{course_id}:{class_id}", "--type", "ai"]
        else:
            arguments = _shared_play_arguments(course)
    except RuntimeError as exc:
        if str(exc) in ("INVALID_COURSE", "COURSE_NOT_FOUND", "COURSE_NOT_AI", "COURSE_ROUTE_UNAVAILABLE"):
            return 6
        return 4

    # Documented upstream flags only: no replacement heartbeat sender.
    if options is not None:
        # Shared ZHS uses speed + uniform(-0.15, 0.15); clamp its base.
        effective_speed = min(options["speed"], options["speed_cap"] - (0.15 if not is_ai else 0.0))
        arguments.extend(["--speed", str(round(effective_speed, 4))])
        if options["limit_minutes"]:
            arguments.extend(["--limit", str(options["limit_minutes"])])
        if is_ai and options["learn_optional"]:
            arguments.append("--learn-optional")
    # Old AI wrapper is retained for callers without custom options.
    if target_resource is not None:
        bundled = _run_bundled_zhs_args(arguments, monitor_token, options, is_ai, target_resource)
    elif options is None and is_ai:
        bundled = _run_bundled_zhs(course_id, class_id, monitor_token)
    elif options is None:
        # Old callers keep the two-argument upstream compatibility wrapper.
        bundled = _run_bundled_zhs_args(arguments, monitor_token)
    else:
        bundled = _run_bundled_zhs_args(arguments, monitor_token, options, is_ai)
    if bundled is not None:
        return bundled

    # Older ZHSDesktop installs are a fallback only; no upstream files edited.
    installed = installation_root()
    if is_ai:
        # The original .cmd fallback does not support flags. Do not silently drop custom settings.
        if options is not None:
            return 5  # The original .cmd cannot honor scoped or bounded options.
        executable = installed / "Zhidao-Task.cmd"
        command = [str(executable), "play-ai", course_id, class_id]
    else:
        if options is not None:
            return 5
        executable = installed / ".venv" / "Scripts" / "zhs.exe"
        command = [str(executable), *arguments]
    if not executable.is_file():
        return 5
    try:
        from studyflow.services import zhs_queue
        if zhs_queue._PARENT_DISCONNECTED.is_set():
            return 15
        child_env = os.environ.copy()
        # The nested legacy executable is not the Tauri-owned bridge worker;
        # do not let it inherit the outer worker's stdin-lease watchdog flag.
        child_env.pop("STUDYFLOW_WATCH_PARENT_PIPE", None)
        child = subprocess.Popen(
            command,
            cwd=Path.home(),
            stdin=subprocess.DEVNULL,
            env=child_env,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            start_new_session=(os.name != "nt"),
        )
        return _wait_for_owned_fallback(child)
    except OSError:
        return 1



class _WorkerLockBusy(OSError):
    """A different live worker owns the per-platform OS lock."""


@contextmanager
def _exclusive_worker(platform: str):
    """Hold an OS-owned lock for the whole legacy worker lifetime.

    Survives parent crashes as long as the child remains alive. Do not delete
    or trust the lock-file PID; only the active OS lock is meaningful.
    """
    if platform not in ("zhidao", "yuketang"):
        raise ValueError("Unsupported worker")
    root = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local")) / "StudyFlow"
    root.mkdir(parents=True, exist_ok=True)
    with (root / f"legacy-worker-{platform}.lock").open("a+b") as stream:
        stream.seek(0, os.SEEK_END)
        if stream.tell() == 0:
            stream.write(b"\0")
            stream.flush()
        stream.seek(0)
        if os.name == "nt":
            import msvcrt
            try:
                msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError as exc:
                if exc.errno in (errno.EACCES, errno.EAGAIN):
                    raise _WorkerLockBusy(exc.errno, "active platform worker") from None
                raise
            try:
                yield
            finally:
                stream.seek(0)
                msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
        else:
            import fcntl
            try:
                fcntl.flock(stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            except OSError as exc:
                if exc.errno in (errno.EACCES, errno.EAGAIN):
                    raise _WorkerLockBusy(exc.errno, "active platform worker") from None
                raise
            try:
                yield
            finally:
                fcntl.flock(stream.fileno(), fcntl.LOCK_UN)


def _run_exclusive(platform: str, callback) -> int:
    # Windows can release an exited worker's OS lock just after the supervisor
    # reaps the process tree. Retry *only lock acquisition*, never the task
    # callback: replaying a started task would risk duplicate work.
    for attempt in range(8):
        with ExitStack() as stack:
            try:
                # Only entering the context is lock acquisition. Errors from
                # callback() must NOT be misreported as lock failure (code 11).
                stack.enter_context(_exclusive_worker(platform))
            except _WorkerLockBusy:
                if attempt == 7:
                    return 10  # A live other worker still owns the lock.
                time.sleep(0.15)
                continue
            except OSError as exc:
                # Windows can transiently deny opening a file during AV scans
                # or concurrent status reads. Never retry an already-started
                # task callback; this loop covers lock acquisition only.
                transient = isinstance(exc, PermissionError) or getattr(
                    exc, "winerror", None
                ) in (32, 33)
                if transient and attempt < 7:
                    time.sleep(0.15)
                    continue
                return 11
            return callback()
    return 10


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if args == ["--legacy-yuketang"]:
        if os.environ.get("STUDYFLOW_WATCH_PARENT_PIPE") == "1":
            # The parent owns the only write end. EOF is a crash/kill signal;
            # terminate only this worker if its Job Object was unavailable.
            from studyflow.services.zhs_queue import watch_parent_pipe
            try:
                watch_parent_pipe(grace_seconds=0.2)
            except (OSError, ValueError):
                return 15
        return _run_exclusive("yuketang", run_yuketang_original)
    if len(args) in (2, 3, 4) and args[0] == "--legacy-zhidao":
        if os.environ.get("STUDYFLOW_WATCH_PARENT_PIPE") == "1":
            # The Tauri parent holds the only write end. If it exits without
            # releasing the Windows Job Object, EOF still terminates this
            # exact task, releasing the platform lock and child-worker pipes.
            from studyflow.services.zhs_queue import watch_parent_pipe
            try:
                watch_parent_pipe()
            except (OSError, ValueError):
                return 15  # Never run an unowned task if the lease is missing.

        if len(args) == 4:
            try:
                if len(args[3]) > 16384:
                    return 2
                options = validate_zhs_settings(json.loads(args[3]))
            except (ValueError, TypeError):
                return 2
        else:
            options = None
        token = args[2] if len(args) >= 3 else None
        try:
            if options is not None and token:
                if not token or MONITOR_TOKEN.fullmatch(token) is None:
                    return 2
                from studyflow.services.zhs_queue import run_queue
                return _run_exclusive("zhidao", lambda: run_queue(args[1], token, options))
            return _run_exclusive("zhidao", lambda: run_zhidao_original(args[1], token, options))
        except Exception:
            # A failure outside upstream CLI must still be visible as a safe
            # category; never persist exception strings from account/cache code.
            _write_zhs_diagnostic(token, "WORKER_ENTRY_EXCEPTION")
            return 1
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
