"""学习通本地心跳服务：Windows EXE 内 Python Sidecar 的唯一执行入口。

链路（全部在本机进程内完成，无云端托管、无网页播放器）：
  credentials.load() → adapter.list_video_tasks() → VideoTarget
  → HeartbeatSender（本地生成并发送心跳包）→ ChapterQueue（并发/暂停/恢复）
  → StateStore（断点续跑）→ 统一日志中心事件 → JSONL IPC 公开状态

IPC 输出遵循 docs/IPC_CONTRACT.md：只给公开错误码和状态，
不输出原始异常、Cookie、dtoken、enc、URL 或 Session ID。
"""
from __future__ import annotations

import hashlib
import threading
import time
import uuid
from collections import deque
from collections.abc import Callable
from typing import Any

from . import credentials
from .heartbeat import CancellationEvent, HeartbeatSender, RateLimiter, VideoTarget, identity_from_cookies
from .pacing import VideoStatus, status_provider_from_session
from .runner import ChapterQueue, RunConfig
from .state import StateStore

OPERATIONS = frozenset({
    "xuexitong.heartbeat.start",
    "xuexitong.heartbeat.status",
    "xuexitong.heartbeat.pause",
    "xuexitong.heartbeat.resume",
    "xuexitong.heartbeat.stop",
    "xuexitong.heartbeat.logs",
})

_SESSION_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/json,*/*",
    "Referer": "https://mooc1.chaoxing.com/ananas/modules/video/index.html?v=2025-0725-1842",
}


class _SerializedSession:
    """Serialize GET access shared by concurrent chapter runners and status checks."""

    def __init__(self, session: Any, *, min_interval: float = 0.25) -> None:
        self._session = session
        self._lock = threading.RLock()
        self._min_interval = max(0.0, float(min_interval))
        self._last_get_started = 0.0

    def get_cancellable(
        self, *args: Any, cancel_event: CancellationEvent, **kwargs: Any,
    ) -> Any | None:
        """Serialize a GET while allowing stop to interrupt lock and spacing waits."""
        while not cancel_event.is_set():
            if self._lock.acquire(timeout=0.05):
                if cancel_event.is_set():
                    self._lock.release()
                    return None
                break
        else:
            return None
        try:
            now = time.monotonic()
            delay = self._min_interval - (now - self._last_get_started)
            if delay > 0:
                cancel_event.wait(delay)
                if cancel_event.is_set():
                    return None
            if cancel_event.is_set():
                return None
            self._last_get_started = time.monotonic()
            return self._session.get(*args, **kwargs)
        finally:
            self._lock.release()

    def get(self, *args: Any, **kwargs: Any) -> Any:
        with self._lock:
            now = time.monotonic()
            delay = self._min_interval - (now - self._last_get_started)
            if delay > 0:
                time.sleep(delay)
            self._last_get_started = time.monotonic()
            return self._session.get(*args, **kwargs)

    def close(self) -> None:
        with self._lock:
            close = getattr(self._session, "close", None)
            if callable(close):
                close()

    def __getattr__(self, name: str) -> Any:
        return getattr(self._session, name)


class ServiceError(Exception):
    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


class XuexitongHeartbeatService:
    """单实例服务；所有公开方法返回可直接 JSON 序列化的 dict。"""

    def __init__(
        self,
        state_path: str,
        *,
        events_limit: int = 500,
        clock: Callable[[], float] | None = None,
        wall_clock: Callable[[], float] | None = None,
        sleeper: Callable[[float], None] = time.sleep,
        session_factory: Callable[[], Any] | None = None,
        targets_provider: Callable[[str], list[Any]] | None = None,
        status_provider: Callable[[VideoTarget], VideoStatus | None] | None = None,
    ) -> None:
        self.store = StateStore(state_path)
        self.store.interrupt_orphaned()
        self.store.prune_terminal()
        if clock is None:
            self._clock = time.monotonic
            self._wall_clock = wall_clock or time.time
        else:
            self._clock = clock
            self._wall_clock = wall_clock or clock
        self._sleeper = sleeper
        self._session_factory = session_factory
        self._targets_provider = targets_provider
        self._status_provider = status_provider
        self._events: deque[dict[str, Any]] = deque(maxlen=events_limit)
        self._lock = threading.Lock()
        self._queue: ChapterQueue | None = None
        self._thread: threading.Thread | None = None
        self._starting = False
        self._preparation_cancelled = threading.Event()
        self._preparation_error = ""
        self._session: _SerializedSession | None = None
        self._config: RunConfig | None = None
        self._course_key = ""
        self._run_id = ""
        self._account_marker = ""

    def handle(self, operation: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        """JSONL IPC 分发入口。由 services/bridge.py 的 operation 白名单调用。"""
        request = payload or {}
        try:
            if operation == "xuexitong.heartbeat.start":
                return self.start(request)
            if operation == "xuexitong.heartbeat.status":
                return self.status(request.get("course_id") or request.get("course_key"))
            if operation == "xuexitong.heartbeat.pause":
                return self.pause(request.get("run_id"))
            if operation == "xuexitong.heartbeat.resume":
                return self.resume(request.get("run_id"))
            if operation == "xuexitong.heartbeat.stop":
                return self.stop(request.get("run_id"))
            if operation == "xuexitong.heartbeat.logs":
                return self.logs(int(request.get("limit", 50)), request.get("course_id"))
            raise ServiceError("XUEXITONG_UNKNOWN_OPERATION")
        except ServiceError as exc:
            return {"ok": False, "error": exc.code}
        except (ValueError, TypeError, KeyError):
            return {"ok": False, "error": "XUEXITONG_INVALID_PARAMETER"}
        except Exception:
            return {"ok": False, "error": "XUEXITONG_INTERNAL_ERROR"}

    def start(self, request: dict[str, Any]) -> dict[str, Any]:
        """Reserve a run and return immediately; course discovery runs in the worker."""
        course_key = str(request.get("course_key") or "")
        if not course_key:
            raise ServiceError("XUEXITONG_COURSE_REQUIRED")
        run_id = uuid.uuid4().hex
        overrides: dict[str, Any] = {"run_id": run_id}
        numeric_keys = (
            ("speed", "speed", float),
            ("jobs", "max_workers", int),
            ("heartbeat_interval_video_seconds", "heartbeat_interval_video_seconds", float),
            ("max_ticks", "max_ticks", int),
            ("max_wall_seconds", "max_wall_seconds", float),
            ("max_unconfirmed_rounds", "max_unconfirmed_rounds", int),
            ("completion_rounds", "completion_rounds", int),
        )
        for request_key, config_key, caster in numeric_keys:
            if request_key in request:
                overrides[config_key] = caster(request[request_key])
        if "instant_complete" in request:
            overrides["instant_complete"] = bool(request["instant_complete"])
        if "dtype" in request:
            overrides["dtype"] = str(request["dtype"])
        try:
            config = RunConfig.from_settings(request.get("settings"), **overrides)
        except (ValueError, TypeError, KeyError) as exc:
            raise ServiceError("XUEXITONG_INVALID_PARAMETER") from exc

        account_marker = self._current_account_marker()
        config.account_marker = account_marker
        with self._lock:
            if self._starting or (self._thread is not None and self._thread.is_alive()):
                raise ServiceError("XUEXITONG_TASK_ALREADY_RUNNING")
            self._starting = True
            self._preparation_cancelled.clear()
            self._preparation_error = ""
            self._queue = None
            self._session = None
            self._config = config
            self._course_key = course_key
            self._run_id = run_id
            self._account_marker = account_marker
            worker = threading.Thread(
                target=self._prepare_and_run,
                args=(course_key, request, config, run_id, account_marker),
                daemon=True,
                name=f"xuexitong-{run_id[:8]}",
            )
            self._thread = worker

        self._record("service.preparing", {
            "course_key": course_key, "speed": config.speed, "jobs": config.max_workers,
            "dtype": str(request.get("dtype") or "all"),
        })
        try:
            worker.start()
        except Exception as exc:
            with self._lock:
                self._starting = False
                self._thread = None
                self._preparation_error = "XUEXITONG_INTERNAL_ERROR"
            raise ServiceError("XUEXITONG_INTERNAL_ERROR") from exc
        return {
            "ok": True, "started": True, "preparing": True,
            "run_id": run_id, "course_key": course_key,
            "task_count": 0, "chapter_count": 0,
            "speed": config.speed, "jobs": config.max_workers,
            "instant_complete": config.instant_complete,
        }

    def _prepare_and_run(
        self, course_key: str, request: dict[str, Any],
        config: RunConfig, run_id: str, account_marker: str,
    ) -> None:
        session: _SerializedSession | None = None
        queue: ChapterQueue | None = None
        try:
            if self._preparation_cancelled.is_set():
                return
            session = _SerializedSession(self._make_session())
            config.status_provider = self._resolve_status_provider(session)
            try:
                raw_targets = self._discover_targets(
                    course_key, skip_completed=config.skip_completed,
                )
            except RuntimeError as exc:
                code = str(exc)
                if code == "XUEXITONG_DISCOVERY_CANCELLED" and self._preparation_cancelled.is_set():
                    self._record("service.cancelled", {"run_id": run_id, "phase": "discovery"})
                    return
                allowed = {
                    "XUEXITONG_SESSION_MISSING", "XUEXITONG_SESSION_EXPIRED",
                    "XUEXITONG_SESSION_REJECTED", "XUEXITONG_CARDS_UNAVAILABLE",
                    "XUEXITONG_VIDEO_STATUS_UNAVAILABLE", "XUEXITONG_RATE_LIMITED",
                }
                raise ServiceError(code if code in allowed else "XUEXITONG_TASK_DISCOVERY_FAILED") from exc
            if self._preparation_cancelled.is_set():
                self._record("service.cancelled", {"run_id": run_id, "phase": "discovery"})
                return
            if not isinstance(raw_targets, (list, tuple)):
                raise ServiceError("XUEXITONG_TASK_DISCOVERY_FAILED")
            if not raw_targets:
                raise ServiceError("XUEXITONG_NO_PENDING_VIDEO_TASKS")

            targets: list[VideoTarget] = []
            cached_identity: tuple[str, str] | None = None
            for item in raw_targets:
                if isinstance(item, VideoTarget):
                    targets.append(item)
                else:
                    if cached_identity is None:
                        cached_identity = self._identity()
                    userid, fid = cached_identity
                    targets.append(VideoTarget.from_adapter_task(item, userid=userid, fid=fid))
            if "dtype" in request:
                selected = str(request["dtype"])
                targets = [t for t in targets if getattr(t, "dtype", "Video") == selected]
                if not targets:
                    raise ServiceError("XUEXITONG_NO_TARGET_FOR_DTYPE")
            if "chapter_ids" in request and request["chapter_ids"] is not None:
                raw_chapter_ids = request["chapter_ids"]
                if not isinstance(raw_chapter_ids, list) or not all(
                    isinstance(cid, str) and cid for cid in raw_chapter_ids
                ):
                    raise ServiceError("XUEXITONG_INVALID_PARAMETER")
                allowed_chapters = set(raw_chapter_ids)
                targets = [t for t in targets if t.chapter_id in allowed_chapters]
                if not targets:
                    raise ServiceError("XUEXITONG_NO_PENDING_VIDEO_TASKS")
            for target in targets:
                try:
                    target.validate()
                except ValueError as exc:
                    raise ServiceError("XUEXITONG_INVALID_TARGET") from exc

            limiter = RateLimiter(clock=self._clock, sleeper=self._sleeper)
            sender = HeartbeatSender(session, limiter=limiter, clock=self._wall_clock)
            queue = ChapterQueue(
                sender, config, store=self.store,
                on_event=self._record, clock=self._clock, sleeper=self._sleeper,
            )
            chapters: dict[str, list[VideoTarget]] = {}
            for target in targets:
                chapters.setdefault(target.chapter_id, []).append(target)
            if not chapters:
                raise ServiceError("XUEXITONG_NO_PENDING_VIDEO_TASKS")
            for chapter_id, chapter_targets in chapters.items():
                queue.submit_chapter(chapter_id, chapter_targets)

            cancelled_before_queue = False
            with self._lock:
                if self._preparation_cancelled.is_set():
                    cancelled_before_queue = True
                else:
                    self._queue = queue
                    self._session = session
                    self._starting = False
            if cancelled_before_queue:
                self._record("service.cancelled", {"run_id": run_id, "phase": "queue"})
                return
            self._record("service.started", {
                "course_key": course_key, "task_count": queue.task_count,
                "chapter_count": len(chapters), "speed": config.speed,
                "jobs": config.max_workers, "dtype": str(request.get("dtype") or "all"),
            })
            results = queue.run()
            self._record("service.finished", {"task_count": len(results)})
        except ServiceError as exc:
            with self._lock:
                self._preparation_error = exc.code
            self._record("service.failed", {"error": exc.code})
        except Exception:
            with self._lock:
                self._preparation_error = "XUEXITONG_INTERNAL_ERROR"
            self._record("service.failed", {"error": "XUEXITONG_INTERNAL_ERROR"})
        finally:
            if queue is not None:
                queue.interrupt_unfinished("service_exit")
            with self._lock:
                self._starting = False
                if self._session is session:
                    self._session = None
            if session is not None:
                try:
                    session.close()
                except Exception:
                    self._record("service.session_close_failed", {})

    def wait(self, timeout: float = 5.0) -> bool:
        """等待后台队列结束；EXE 关闭与测试清理前调用，避免状态文件被并发写入。"""
        with self._lock:
            thread = self._thread
        if thread is None:
            return True
        thread.join(timeout)
        return not thread.is_alive()

    def _current_account_marker(self) -> str:
        """A pseudonymous account scope; neither user ID nor Cookie is stored."""
        if self._session_factory is not None:
            return ""
        try:
            userid, _fid = self._identity()
        except (ServiceError, ValueError):
            return "__not_signed_in__"
        return hashlib.sha256(("studyflow-xuexitong-state-v1:" + userid).encode()).hexdigest()

    def status(self, course_key: str | None = None) -> dict[str, Any]:
        if course_key is not None and (not isinstance(course_key, str) or
                                       not 1 <= len(course_key) <= 96):
            raise ServiceError("XUEXITONG_INVALID_PARAMETER")
        account_marker = self._current_account_marker()
        with self._lock:
            config = self._config
            thread = self._thread
            active_course = self._course_key
            run_id = self._run_id
            active_account = self._account_marker
            queue = self._queue
            preparing = self._starting
            preparation_error = self._preparation_error
        active_scope = ((course_key is None or course_key == active_course)
                        and active_account == account_marker and bool(run_id))
        running = bool(active_scope and thread is not None and thread.is_alive())
        preparing = bool(active_scope and preparing)
        paused = bool(running and not preparing and queue is not None and queue.paused)
        selected_course = course_key or active_course
        queue_metrics: dict[str, int] | None = None
        if active_scope and queue is not None:
            # Use the actual in-memory chapter queue, not configured jobs or
            # persisted task count, so never-started chapters are also visible.
            snapshots = queue.status_snapshots(running=running)
            chapter_ids = {item.chapter_id for item in snapshots}
            active_ids = {item.chapter_id for item in snapshots if item.state == "running"}
            paused_ids = {item.chapter_id for item in snapshots if item.state == "paused"}
            pending_ids = {item.chapter_id for item in snapshots if item.state == "pending"}
            queued_ids = (pending_ids - active_ids - paused_ids) if running else set()
            queue_metrics = {
                "total_chapters": len(chapter_ids),
                "active_chapters": len(active_ids) if running else 0,
                "paused_chapters": len(paused_ids) if running else 0,
                "queued_chapters": len(queued_ids),
                "pending_tasks": sum(1 for item in snapshots if item.state == "pending") if running else 0,
                "running_tasks": sum(1 for item in snapshots if item.state == "running") if running else 0,
            }
        elif active_scope:
            snapshots = self.store.list_by_run(run_id, account_marker)
        elif selected_course:
            snapshots = self.store.list_by_course(selected_course, account_marker)
        else:
            snapshots = []
        tasks = [self._public_snapshot(item) for item in snapshots]
        return {
            "ok": True, "running": running, "paused": paused,
            "preparing": preparing,
            "preparation_error": preparation_error if active_scope else "",
            "run_id": run_id if active_scope else "",
            "course_key": selected_course,
            "config": {
                "speed": config.speed if active_scope and config else 1.0,
                "jobs": config.max_workers if active_scope and config else 2,
                "instant_complete": config.instant_complete if active_scope and config else False,
                "randomize_interval": config.randomize_interval if active_scope and config else False,
            },
            "task_count": len(tasks), "tasks": tasks,
            "queue": queue_metrics,
            "heartbeats": {
                "sent": sum(item.sent_count for item in snapshots),
                "server_confirmed": sum(1 for item in snapshots if item.server_confirmed),
            },
            "queue_controls": {
                "pause": running and not paused and not preparing,
                "resume": paused,
                "stop": running,
            },
        }

    def pause(self, run_id: str | None = None) -> dict[str, Any]:
        return self._control("pause", run_id)

    def resume(self, run_id: str | None = None) -> dict[str, Any]:
        return self._control("resume", run_id)

    def stop(self, run_id: str | None = None) -> dict[str, Any]:
        return self._control("stop", run_id)

    def logs(self, limit: int = 50, course_key: str | None = None) -> dict[str, Any]:
        # Isolate diagnostics by account and course; account marker is never exposed.
        account_marker = self._current_account_marker()
        with self._lock:
            events = [
                {key: value for key, value in event.items() if key != "_account_marker"}
                for event in self._events
                if event.get("_account_marker") == account_marker
                and (course_key is None or event.get("course_key") == course_key)
            ]
        count = max(0, min(limit, 500))
        return {"ok": True, "events": events[-count:] if count else []}

    def _control(self, action: str, run_id: str | None = None) -> dict[str, Any]:
        with self._lock:
            queue = self._queue
            current = self._run_id
            preparing = self._starting
            if run_id and current and str(run_id) != current:
                raise ServiceError("XUEXITONG_RUN_ID_MISMATCH")
            if preparing:
                if action != "stop":
                    raise ServiceError("XUEXITONG_TASK_PREPARING")
                self._preparation_cancelled.set()
            elif queue is None:
                raise ServiceError("XUEXITONG_NO_ACTIVE_TASK")
        if preparing:
            self._record("service.stop_requested", {"run_id": current, "phase": "discovery"})
            return {"ok": True, "action": "stop", "run_id": current, "preparing": True}
        getattr(queue, f"{action}_all")()
        self._record(f"service.{action}", {"run_id": current})
        return {"ok": True, "action": action, "run_id": current}

    def _resolve_status_provider(self, session: Any):
        """生产路径才启用 /ananas/status 只读刷新；离线注入不额外发 GET。"""
        if self._status_provider is not None:
            return self._status_provider
        if self._session_factory is not None:
            return None
        try:
            _userid, fid = self._identity()
        except Exception:
            fid = "1024"
        return status_provider_from_session(session, fid)

    def _run(self, queue: ChapterQueue) -> None:
        try:
            results = queue.run()
            self._record("service.finished", {"task_count": len(results)})
        except Exception:
            self._record("service.failed", {"error": "XUEXITONG_INTERNAL_ERROR"})
        finally:
            queue.interrupt_unfinished("service_exit")

    def _make_session(self) -> Any:
        if self._session_factory is not None:
            return self._session_factory()
        cookies = credentials.load()
        if not cookies:
            raise ServiceError("XUEXITONG_SESSION_MISSING")
        import requests
        session = requests.Session()
        session.cookies.update(cookies)
        session.headers.update(_SESSION_HEADERS)
        return session

    def _identity(self) -> tuple[str, str]:
        cookies = credentials.load()
        if not cookies:
            raise ServiceError("XUEXITONG_SESSION_MISSING")
        return identity_from_cookies(cookies)

    def _discover_targets(self, course_key: str, *, skip_completed: bool = True) -> list[Any]:
        if self._targets_provider is not None:
            return self._targets_provider(course_key)
        from .adapter import XuexitongAdapter
        return XuexitongAdapter().list_video_tasks(
            course_key, skip_completed=skip_completed,
            cancel_event=self._preparation_cancelled,
        )

    def _record(self, event: str, payload: dict[str, Any]) -> None:
        with self._lock:
            self._events.append({"event": event, "at": round(self._wall_clock(), 3), **payload,
                                 "run_id": self._run_id, "course_key": self._course_key,
                                 "_account_marker": self._account_marker})

    @staticmethod
    def _public_snapshot(snapshot: Any) -> dict[str, Any]:
        return {
            "task_id": snapshot.task_id,
            "run_id": snapshot.run_id,
            "course_key": snapshot.course_key,
            "chapter_id": snapshot.chapter_id,
            "chapter": snapshot.chapter,
            "title": snapshot.title,
            "state": snapshot.state,
            "playing_time": snapshot.playing_time,
            "duration": snapshot.duration,
            "speed": snapshot.speed,
            "last_send_state": snapshot.last_send_state,
            "sent_count": snapshot.sent_count,
            "request_attempts": snapshot.attempts,
            "server_confirmed": snapshot.server_confirmed,
            "confirmation_source": snapshot.confirmation_source,
            "server_play_time": snapshot.server_play_time,
            "reported_at": snapshot.reported_at,
            "progress_seen_at": snapshot.progress_seen_at,
            "confirmed_at": snapshot.confirmed_at,
            "end_reason": snapshot.end_reason,
            "confirmed": snapshot.confirmed,
            "resumable": snapshot.resumable,
        }
