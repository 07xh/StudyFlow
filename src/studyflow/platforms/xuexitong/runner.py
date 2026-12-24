"""本地心跳任务运行器：速度、暂停/恢复/停止、断点续跑、章节并发。

方案 B（独立运行器 + 状态机）落在这里；方案 A（持续任务循环）复用同一
HeartbeatSender 与 VideoTarget，不复制第二套请求逻辑。

调度原则：章内任务严格顺序，独立章节并发；单任务失败不中断队列。
完成判据：只有 SendState.CONFIRMED（服务端 isPassed=True）才置 SUCCEEDED。

审计整改（2026-11-16）：
  * 暂停期间不累计播放时间（_last_iter 在暂停等待中持续重置）。
  * 三级退出边界：墙钟总时限 / 未确认轮次上限 / 终点收尾轮次上限。
  * 队列级取消标志，停止后未启动的章节不再启动。
  * run_id 归属，历史状态可按课程与运行过滤。
  * 运行参数从 settings.py 契约映射，不再各用一套默认值。
  * 借鉴上游随机心跳间隔（30–90 视频秒）与 /ananas/status 只读校准。
"""
from __future__ import annotations

import random
import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from enum import Enum
from typing import Any

from .heartbeat import (
    HeartbeatResult,
    HeartbeatSender,
    SendState,
    VideoTarget,
    build_completion_packet,
    build_packet,
)
from .pacing import (
    DEFAULT_COMPLETION_ROUNDS,
    DEFAULT_MAX_UNCONFIRMED_ROUNDS,
    DEFAULT_MAX_WALL_SECONDS,
    DEFAULT_MIN_WALL_INTERVAL_SECONDS,
    HEARTBEAT_MAX_VIDEO_SECONDS,
    HEARTBEAT_MIN_VIDEO_SECONDS,
    PacingPolicy,
    VideoStatus,
    calibrate_target,
    effective_max_wall_seconds,
)
from .state import StateStore, TaskSnapshot

EventSink = Callable[[str, dict[str, Any]], None]


class _CancellationProxy:
    """Expose both runner-local stop and queue-wide cancellation as one waitable signal."""

    def __init__(self, local_event: threading.Event, external_check: Callable[[], bool]) -> None:
        self._local_event = local_event
        self._external_check = external_check

    def is_set(self) -> bool:
        return self._local_event.is_set() or self._external_check()

    def wait(self, timeout: float | None = None) -> bool:
        deadline = None if timeout is None else time.monotonic() + max(0.0, timeout)
        while not self.is_set():
            if deadline is None:
                interval = 0.05
            else:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    return self.is_set()
                interval = min(0.05, remaining)
            self._local_event.wait(interval)
        return True


_PLATFORM_ABORT_STATES = frozenset({
    SendState.FORBIDDEN,
    SendState.RATE_LIMITED,
    SendState.CAPTCHA,
    SendState.SESSION_EXPIRED,
})
_TRANSIENT_BACKOFF_SCHEDULE: tuple[float, ...] = (2.0, 5.0, 12.0)


class TaskState(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    PAUSED = "paused"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    STOPPED = "stopped"
    INTERRUPTED = "interrupted"


@dataclass
class RunConfig:
    """自定义运行参数。速度范围对齐 settings.py v1（0.25–2.0）。"""

    speed: float = 1.0
    instant_complete: bool = False
    tick_seconds: float = 1.0
    heartbeat_interval_video_seconds: float = 60.0
    dtype: str = "Video"
    max_network_retries: int = 3
    max_forbidden_retries: int = 0
    max_ticks: int = 0
    max_workers: int = 4
    # 随机节奏与退出边界
    randomize_interval: bool = False
    min_interval_video_seconds: float = HEARTBEAT_MIN_VIDEO_SECONDS
    max_interval_video_seconds: float = HEARTBEAT_MAX_VIDEO_SECONDS
    min_wall_interval_seconds: float = DEFAULT_MIN_WALL_INTERVAL_SECONDS
    max_wall_seconds: float = DEFAULT_MAX_WALL_SECONDS
    max_unconfirmed_rounds: int = DEFAULT_MAX_UNCONFIRMED_ROUNDS
    completion_rounds: int = DEFAULT_COMPLETION_ROUNDS
    rng: random.Random | None = None
    # 归属与只读核验
    run_id: str = ""
    account_marker: str = ""
    status_provider: Callable[[VideoTarget], VideoStatus | None] | None = None
    skip_completed: bool = True
    verify_after_run: bool = True
    # 长视频中途定期向服务端校准（按成功上报轮数计数，0 表示关闭）
    mid_calibration_every_rounds: int = 8
    # 连续未获服务端确认达到该轮数时提前只读校准刷新 dtoken（0 表示关闭）
    early_calibration_unconfirmed_rounds: int = 2
    # 多章节并发启动错峰上限（秒，0 表示关闭）
    chapter_stagger_max_seconds: float = 0.0

    def validate(self) -> None:
        if not 0.25 <= self.speed <= 2.0:
            raise ValueError("INVALID_XUEXITONG_SPEED")
        if not HEARTBEAT_MIN_VIDEO_SECONDS <= self.heartbeat_interval_video_seconds <= HEARTBEAT_MAX_VIDEO_SECONDS:
            raise ValueError("INVALID_XUEXITONG_HEARTBEAT_INTERVAL")
        if not HEARTBEAT_MIN_VIDEO_SECONDS <= self.min_interval_video_seconds <= self.max_interval_video_seconds <= HEARTBEAT_MAX_VIDEO_SECONDS:
            raise ValueError("INVALID_XUEXITONG_HEARTBEAT_INTERVAL")
        if self.tick_seconds <= 0:
            raise ValueError("INVALID_XUEXITONG_TICK")
        if self.dtype not in ("Video", "Audio"):
            raise ValueError("INVALID_XUEXITONG_DTYPE")
        if not 1 <= self.max_workers <= 4:
            raise ValueError("INVALID_XUEXITONG_JOBS")
        if self.max_network_retries < 0 or self.max_forbidden_retries != 0:
            raise ValueError("INVALID_XUEXITONG_RETRY")
        if (
            self.min_wall_interval_seconds < 0.0
            or self.max_wall_seconds <= 0
            or self.max_unconfirmed_rounds < 1
            or self.completion_rounds < 1
            or self.mid_calibration_every_rounds < 0
            or self.early_calibration_unconfirmed_rounds < 0
            or self.chapter_stagger_max_seconds < 0.0
        ):
            raise ValueError("INVALID_XUEXITONG_PACING_LIMIT")
        if self.max_ticks < 0:
            raise ValueError("INVALID_XUEXITONG_TICK")

    @classmethod
    def from_settings(
        cls,
        settings: dict[str, Any] | None = None,
        **overrides: Any,
    ) -> RunConfig:
        """把 UI 保存的 settings.py v1 契约映射到心跳运行器。

        playback_speed -> speed；concurrency -> max_workers；
        skip_completed / verify_after_run 原样传递。生产路径默认开启
        上游式随机心跳间隔；显式 overrides 优先（供 IPC 与测试使用）。
        """
        raw = settings
        if raw is None:
            try:
                from .settings import read as read_settings
                raw = read_settings()
            except ImportError:
                # Sidecar 单文件打包或离线测试时可能没有 settings.py；
                # 退到与 settings.DEFAULTS 完全一致的契约，不引入新默认值。
                raw = {
                    "playback_speed": 1.0, "concurrency": 2,
                    "skip_completed": True, "verify_after_run": True,
                }
        concurrency = int(raw.get("concurrency", 2))
        default_stagger = 8.0 if concurrency >= 3 else 3.0
        config = cls(
            speed=float(raw.get("playback_speed", 1.0)),
            max_workers=concurrency,
            max_forbidden_retries=int(raw.get("max_forbidden_retries", 0)),
            skip_completed=bool(raw.get("skip_completed", True)),
            verify_after_run=bool(raw.get("verify_after_run", True)),
            chapter_stagger_max_seconds=float(raw.get("chapter_stagger_max_seconds", default_stagger)),
            randomize_interval=True,
            rng=random.Random(),
        )
        for key, value in overrides.items():
            if value is not None and hasattr(config, key):
                setattr(config, key, value)
        config.validate()
        return config

    def pacing(self) -> PacingPolicy:
        return PacingPolicy(
            min_interval_video_seconds=self.min_interval_video_seconds,
            max_interval_video_seconds=self.max_interval_video_seconds,
            min_wall_interval_seconds=self.min_wall_interval_seconds,
            fallback_interval_video_seconds=self.heartbeat_interval_video_seconds,
            max_wall_seconds=self.max_wall_seconds,
            max_unconfirmed_rounds=self.max_unconfirmed_rounds,
            completion_rounds=self.completion_rounds,
            rng=self.rng,
        )

    def next_interval(self) -> float:
        if not self.randomize_interval:
            return self.heartbeat_interval_video_seconds
        return self.pacing().next_interval(self.speed)


class HeartbeatTaskRunner:
    """单视频任务的独立状态机。start() 阻塞直到任务终结或被控制。"""

    def __init__(
        self,
        target: VideoTarget,
        sender: HeartbeatSender,
        config: RunConfig | None = None,
        *,
        store: StateStore | None = None,
        on_event: EventSink | None = None,
        clock: Callable[[], float] = time.monotonic,
        sleeper: Callable[[float], None] = time.sleep,
        resume_playing_time: int | None = None,
        cancel_event: threading.Event | None = None,
        on_platform_abort: Callable[[str], None] | None = None,
    ) -> None:
        config = config or RunConfig()
        config.validate()
        target.validate()
        self.target = target
        self.sender = sender
        self.config = config
        self.store = store
        self._on_event = on_event
        self._clock = clock
        self._sleeper = sleeper
        self._cancel_event = cancel_event
        self._on_platform_abort = on_platform_abort
        self._paused = threading.Event()
        self._stopped = threading.Event()
        self._started = threading.Event()
        self._ticks = 0
        self._network_retries = 0
        self._http_retries = 0
        self._resumed_since_last_send = False
        self._last_iter = clock()
        self._paused_wall = 0.0
        if resume_playing_time is None:
            initial_playing_time = target.initial_seconds
        else:
            if isinstance(resume_playing_time, bool) or not isinstance(resume_playing_time, int):
                raise ValueError("INVALID_XUEXITONG_RESUME_PLAYING_TIME")
            # A saved checkpoint may outlive a server duration correction. Keep
            # the first resumed packet inside the currently known target range.
            initial_playing_time = min(target.duration, max(0, resume_playing_time))
        self._snapshot = TaskSnapshot(
            task_id=target.task_id,
            run_id=config.run_id,
            account_marker=config.account_marker,
            course_key=target.course_key,
            chapter_id=target.chapter_id,
            chapter=target.chapter,
            title=target.title,
            object_id=target.object_id,
            job_id=target.job_id,
            duration=target.duration,
            playing_time=initial_playing_time,
            speed=config.speed,
            state=TaskState.PENDING.value,
            updated_at=time.time(),
        )
        self._state_lock = threading.RLock()
        self._previous_readback_position: int | None = None
        # UI-only estimate, never written to the resume state file.
        self._runtime_playing_time = float(self._snapshot.playing_time)

    @property
    def snapshot(self) -> TaskSnapshot:
        with self._state_lock:
            return TaskSnapshot(**self._snapshot.__dict__.copy())

    @property
    def status_snapshot(self) -> TaskSnapshot:
        """Live local-time view, not evidence of playback or server completion."""
        with self._state_lock:
            item = TaskSnapshot(**self._snapshot.__dict__.copy())
            runtime_time = self._runtime_playing_time
        if item.state in (TaskState.RUNNING.value, TaskState.PAUSED.value):
            item.playing_time = max(
                item.playing_time,
                min(item.duration, int(runtime_time)),
            )
        return item

    @property
    def state(self) -> str:
        with self._state_lock:
            return self._snapshot.state

    def pause(self) -> None:
        with self._state_lock:
            if self._stopped.is_set() or self._is_terminal():
                return
            # A queue may pause between runner registration and start().
            # Latch the request even before _started becomes true.
            self._paused.set()
            should_transition = self._started.is_set()
        if should_transition:
            self._transition(TaskState.PAUSED)

    def resume(self) -> None:
        with self._state_lock:
            if not self._paused.is_set() or self._stopped.is_set() or self._is_terminal():
                return
            self._paused.clear()
            self._resumed_since_last_send = True
            self._last_iter = self._clock()
            should_transition = self._started.is_set()
        if should_transition:
            self._transition(TaskState.RUNNING)

    def stop(self) -> None:
        with self._state_lock:
            if self._is_terminal():
                return
            # Latch stop even before start() runs so a pre-start stop_all() is never lost.
            self._stopped.set()
            self._paused.clear()
            should_transition = self._started.is_set()
        if should_transition:
            self._transition(TaskState.STOPPED)

    def start(self) -> TaskSnapshot:
        if self._started.is_set():
            raise RuntimeError("XUEXITONG_TASK_ALREADY_STARTED")
        self._started.set()
        if self._stopped.is_set() or self._cancelled():
            self._transition(TaskState.STOPPED)
            return self.snapshot
        self._transition(TaskState.RUNNING)
        if self._paused.is_set():
            self._transition(TaskState.PAUSED)
        # Respect a pause/stop latched before this runner entered start().
        if not self._wait_while_paused():
            return self.snapshot
        self._calibrate_from_server()
        if self._is_terminal() or not self._wait_while_paused():
            return self.snapshot

        # Preserve the original optional first-packet completion path.
        # It does not mutate the local simulated checkpoint unless the server
        # explicitly confirms the completion response.
        if self.config.instant_complete and self._snapshot.playing_time < self.target.duration:
            result = self._send(
                build_completion_packet(
                    self.target,
                    dtype=getattr(self.target, "dtype", self.config.dtype),
                ),
                apply_progress=False,
            )
            # Stop/cancel owns the local lifecycle even if the request returned
            # a late positive response while it was in flight.
            if self._stopped.is_set() or self._cancelled():
                if not self._stopped.is_set():
                    self.stop()
                return self.snapshot
            if result.completed:
                with self._state_lock:
                    self._snapshot.playing_time = result.playing_time
                self._finish(TaskState.SUCCEEDED, "confirmed")
                return self.snapshot
            if result.state.fatal:
                self._finish(TaskState.FAILED, result.state.value)
                self._maybe_abort_batch(result.state)
                return self.snapshot

        play_time = float(self._snapshot.playing_time)
        self._runtime_playing_time = play_time
        last_log_time = play_time
        last_reported_play_time = int(play_time)
        first_heartbeat = True
        self._last_iter = self._clock()
        start_wall = self._clock()
        self._paused_wall = 0.0
        wait_time = self.config.next_interval()
        duration = float(self.target.duration)
        effective_wall_limit = effective_max_wall_seconds(
            duration, self.config.speed, self.config.max_wall_seconds,
        )
        stalled_rounds = 0
        completion_rounds = 0
        reported_rounds = 0

        while not self._stopped.is_set() and not self._cancelled():
            if not self._wait_while_paused():
                break

            now = self._clock()
            raw_delta = now - self._last_iter
            sleep_threshold = max(60.0, self.config.tick_seconds * 5.0)
            if raw_delta < 0.0:
                step_delta = 0.0
            elif raw_delta > sleep_threshold:
                # 系统休眠唤醒：休眠时长不计入墙钟超时，不推进虚拟播放时间并向服务端校准
                self._paused_wall += raw_delta
                step_delta = 0.0
            else:
                step_delta = min(raw_delta, self.config.tick_seconds * 5.0)
            play_time = min(duration, play_time + step_delta * self.config.speed)
            self._runtime_playing_time = play_time
            self._last_iter = now
            if raw_delta > sleep_threshold:
                self._calibrate_from_server()
                if self._is_terminal():
                    return self.snapshot
                duration = float(self.target.duration)
                effective_wall_limit = effective_max_wall_seconds(
                    duration, self.config.speed, self.config.max_wall_seconds,
                )
                play_time = min(duration, max(play_time, float(self._snapshot.playing_time)))
                self._runtime_playing_time = play_time
            # 墙钟总时限只统计实际运行时间，暂停等待不计入（审计 P1）；长视频按时长动态放宽
            if now - start_wall - self._paused_wall > effective_wall_limit:
                self._finish(TaskState.INTERRUPTED, "wall_timeout")
                return self.snapshot
            at_end = play_time >= duration

            if play_time - last_log_time >= wait_time or at_end:
                if at_end:
                    drag = 4
                elif first_heartbeat or self._resumed_since_last_send:
                    drag = 3
                else:
                    drag = 0
                packet = build_packet(
                    self.target, int(play_time), completion=at_end,
                    dtype=getattr(self.target, "dtype", self.config.dtype),
                    isdrag=drag,
                )
                result = self._send(packet)
                # A stop accepted while the request was in flight owns the local
                # lifecycle state. Keep factual response evidence, but never let
                # a late response resurrect a stopped task.
                if self._stopped.is_set() or self._cancelled():
                    if not self._stopped.is_set():
                        self.stop()
                    return self.snapshot
                # HTTP throttling/latency is not virtual playback time. A 403 recovery
                # may also have refreshed the target duration and checkpoint.
                duration = float(self.target.duration)
                play_time = min(duration, max(play_time, float(self._snapshot.playing_time)))
                self._runtime_playing_time = play_time
                if result.completed:
                    self._finish(TaskState.SUCCEEDED, "confirmed")
                    return self.snapshot
                if result.state.fatal or not self._allow_retry(result.state):
                    self._finish(TaskState.FAILED, result.state.value)
                    self._maybe_abort_batch(result.state)
                    return self.snapshot
                if result.state is SendState.REPORTED:
                    first_heartbeat = False
                    self._resumed_since_last_send = False
                    self._network_retries = 0
                    self._http_retries = 0
                    reported_rounds += 1
                    reported_sec = int(play_time)
                    if reported_sec > last_reported_play_time:
                        stalled_rounds = 0
                        last_reported_play_time = reported_sec
                    else:
                        stalled_rounds += 1
                    last_log_time = play_time
                    self._snapshot.playing_time = reported_sec
                else:
                    stalled_rounds += 1
                if stalled_rounds >= self.config.max_unconfirmed_rounds:
                    self._finish(TaskState.INTERRUPTED, "unconfirmed_limit")
                    return self.snapshot
                # 连续未获服务端确认达到阈值时，提前触发只读 /ananas/status 校准刷新 dtoken
                if (
                    self.config.early_calibration_unconfirmed_rounds > 0
                    and stalled_rounds > 0
                    and stalled_rounds % self.config.early_calibration_unconfirmed_rounds == 0
                    and self.config.status_provider is not None
                    and not (result.state is SendState.REPORTED and at_end)
                ):
                    self._calibrate_from_server(complete_if_passed=True)
                    if self._is_terminal():
                        return self.snapshot
                    duration = float(self.target.duration)
                    effective_wall_limit = effective_max_wall_seconds(
                        duration, self.config.speed, self.config.max_wall_seconds,
                    )
                    play_time = min(duration, max(play_time, float(self._snapshot.playing_time)))
                    self._runtime_playing_time = play_time
                if result.state in (SendState.HTTP_ERROR, SendState.NETWORK_ERROR, SendState.PROTOCOL_ERROR):
                    retry_num = max(self._http_retries, self._network_retries, 1)
                    base_backoff = _TRANSIENT_BACKOFF_SCHEDULE[
                        min(retry_num - 1, len(_TRANSIENT_BACKOFF_SCHEDULE) - 1)
                    ]
                    backoff = (
                        base_backoff * self.config.rng.uniform(0.85, 1.15)
                        if self.config.rng is not None
                        else base_backoff
                    )
                    if not self._sleep_interruptible(backoff):
                        return self.snapshot
                    self._last_iter = self._clock()
                    if not self._consume_tick():
                        self._finish(TaskState.INTERRUPTED, "tick_limit")
                        return self.snapshot
                    continue
                if at_end:
                    completion_rounds += 1
                    if completion_rounds >= self.config.completion_rounds:
                        self._finish(TaskState.INTERRUPTED, "completion_unconfirmed")
                        return self.snapshot
                    backoff = (
                        self.config.rng.uniform(15.0, 30.0)
                        if self.config.rng is not None
                        else 15.0
                    )
                    if not self._sleep_interruptible(backoff):
                        return self.snapshot
                    self._calibrate_from_server(complete_if_passed=True)
                    if self._is_terminal():
                        return self.snapshot
                    duration = float(self.target.duration)
                    play_time = min(duration, play_time)
                    self._runtime_playing_time = play_time
                    if not self._consume_tick():
                        self._finish(TaskState.INTERRUPTED, "tick_limit")
                        return self.snapshot
                    continue
                if (
                    result.state is SendState.REPORTED
                    and self.config.mid_calibration_every_rounds > 0
                    and reported_rounds % self.config.mid_calibration_every_rounds == 0
                    and self.config.status_provider is not None
                ):
                    self._calibrate_from_server(complete_if_passed=True)
                    if self._is_terminal():
                        return self.snapshot
                    duration = float(self.target.duration)
                    play_time = min(duration, max(play_time, float(self._snapshot.playing_time)))
                    self._runtime_playing_time = play_time
                wait_time = self.config.next_interval()

            if not self._consume_tick():
                self._finish(TaskState.INTERRUPTED, "tick_limit")
                return self.snapshot
            self._sleep_tick(self.config.tick_seconds)

        return self.snapshot

    def _read_server_status(self, unavailable_event: str) -> VideoStatus | None:
        """Keep optional, read-only verification errors out of task scheduling.

        A failed/invalid GET is not confirmation of success or failure. The
        exception might contain a credential-bearing URL, so never log it.
        """
        provider = self.config.status_provider
        if provider is None or self._stopped.is_set() or self._cancelled():
            return None
        try:
            read_cancellable = getattr(provider, "read_cancellable", None)
            if callable(read_cancellable):
                status = read_cancellable(
                    self.target,
                    cancel_event=_CancellationProxy(self._stopped, self._cancelled),
                )
            else:
                status = provider(self.target)
        except Exception:
            status = None
        if self._stopped.is_set() or self._cancelled():
            return None
        if not isinstance(status, VideoStatus):
            self._emit(unavailable_event, {"task_id": self.target.task_id})
            return None
        return status

    def _advance_clock_after_wait(self, before: float) -> float:
        """休眠/阻塞网络调用结束后推进时钟；若检测到系统休眠跳变则计入 _paused_wall。"""
        now = self._clock()
        delta = now - before
        sleep_threshold = max(60.0, self.config.tick_seconds * 5.0)
        if delta > sleep_threshold:
            self._paused_wall += delta
        self._last_iter = now
        return now

    def _calibrate_from_server(self, *, complete_if_passed: bool = False) -> None:
        """启动前及休眠/终点退避后只读刷新：用服务端 dtoken/duration/playTime 校准本地目标。"""
        before = self._clock()
        status = self._read_server_status("heartbeat.calibration_unavailable")
        self._advance_clock_after_wait(before)
        if status is None:
            return
        self._note_server_play_time(status.play_time)
        self._emit("heartbeat.calibrated", {"task_id": self.target.task_id, **status.public_dict()})
        if status.passed:
            self._mark_server_confirmed("readback")
            if self.config.skip_completed or complete_if_passed:
                self._finish(TaskState.SUCCEEDED, "server_already_passed")
                return
        calibrated = calibrate_target(self.target, status)
        if calibrated != self.target:
            with self._state_lock:
                self.target = calibrated
                self._snapshot.duration = calibrated.duration
                # A refreshed server duration may be shorter than a persisted resume offset.
                # Keep the checkpoint valid before build_packet() validates this target.
                self._snapshot.playing_time = min(
                    calibrated.duration,
                    max(self._snapshot.playing_time, calibrated.initial_seconds),
                )

    def _mark_server_confirmed(self, source: str) -> None:
        """首次明确确认的时刻及其来源成对记录，不被后续核验覆盖。"""
        with self._state_lock:
            self._snapshot.server_confirmed = True
            if not self._snapshot.confirmed_at:
                self._snapshot.confirmed_at = time.time()
                self._snapshot.confirmation_source = source

    def _note_server_play_time(self, play_time: int) -> None:
        """只读回查到服务端位置；只有确实变大才算「看到进度变化」，其余不动。"""
        with self._state_lock:
            previous = self._previous_readback_position
            if previous is not None and play_time > previous:
                self._snapshot.progress_seen_at = time.time()
            self._previous_readback_position = play_time
            self._snapshot.server_play_time = play_time

    def _verify_at_end(self, reason: str) -> bool:
        """结束时用只读 status 接口核对服务端记录；返回是否已被服务端判定通过。

        本地申报成功（sent / reported）与服务端正式记录是两个口径，
        这里只用 status 纠正任务级终态，不推断整门课程是否完成。
        """
        if reason in ("server_already_passed", "confirmed"):
            return False
        if not self.config.verify_after_run or self.config.status_provider is None:
            return False
        status = self._read_server_status("heartbeat.verification_unavailable")
        if status is None:
            return False
        self._note_server_play_time(status.play_time)
        if status.passed:
            self._mark_server_confirmed("readback")
        self._emit("heartbeat.verified", {"task_id": self.target.task_id, **status.public_dict()})
        return status.passed

    def _send(self, packet: Any, *, apply_progress: bool = True) -> HeartbeatResult:
        before = self._clock()
        result = self.sender.send(
            packet,
            cancel_event=_CancellationProxy(self._stopped, self._cancelled),
        )
        if (result.state is SendState.FORBIDDEN
                and not self._stopped.is_set() and not self._cancelled()):
            result = self._recover_after_forbidden(result)
        with self._state_lock:
            self._snapshot.sent_count += int(result.sent)
            self._snapshot.attempts += result.attempts
            self._snapshot.last_send_state = result.state.value
            # 仅在有效 JSON 心跳应答（REPORTED / CONFIRMED）时记录 reported_at，
            # 验证码、登录过期或协议异常即使 HTTP 200 也不得误记为已上报。
            if result.state in (SendState.REPORTED, SendState.CONFIRMED):
                self._snapshot.reported_at = time.time()
            if result.server_confirmed:
                self._mark_server_confirmed("write_response")
            if apply_progress and result.state in (SendState.REPORTED, SendState.CONFIRMED):
                self._snapshot.playing_time = max(self._snapshot.playing_time, result.playing_time)
                self._runtime_playing_time = max(
                    self._runtime_playing_time, float(self._snapshot.playing_time)
                )
        self._advance_clock_after_wait(before)
        self._persist()
        self._emit("heartbeat.sent", result.public_dict())
        return result

    def _recover_after_forbidden(self, result: HeartbeatResult) -> HeartbeatResult:
        """403 后只读核对平台状态；未确认完成时保留拒绝结果，不重发。"""
        if (self.config.status_provider is None
                or self._stopped.is_set() or self._cancelled()):
            return result
        before = self._clock()
        status = self._read_server_status("heartbeat.recovery_unavailable")
        if status is None or not status.usable:
            self._advance_clock_after_wait(before)
            if status is not None:
                self._emit("heartbeat.recovery_unavailable", {"task_id": self.target.task_id})
            return result

        calibrated = calibrate_target(self.target, status)
        with self._state_lock:
            self.target = calibrated
            self._snapshot.duration = calibrated.duration
            self._note_server_play_time(status.play_time)
            reconciled = min(
                calibrated.duration,
                max(self._snapshot.playing_time, calibrated.initial_seconds, status.play_time),
            )
            self._snapshot.playing_time = reconciled
            self._runtime_playing_time = float(reconciled)
        self._advance_clock_after_wait(before)
        self._emit("heartbeat.forbidden_status_checked", {
            "task_id": self.target.task_id,
            **status.public_dict(),
        })

        # Only an independent readback may convert a rejected write into a
        # confirmed state. It must never cause another heartbeat request.
        if status.passed:
            self._mark_server_confirmed("readback")
            return HeartbeatResult(
                state=SendState.CONFIRMED, sent=result.sent, server_confirmed=True,
                http_status=None, task_id=self.target.task_id,
                playing_time=reconciled, duration=calibrated.duration,
                sent_at=time.time(), response_excerpt="", rt=result.rt,
                attempts=result.attempts,
            )
        return result

    def _allow_retry(self, state: SendState) -> bool:
        if state is SendState.NETWORK_ERROR:
            self._network_retries += 1
            return self._network_retries <= self.config.max_network_retries
        if state in (SendState.HTTP_ERROR, SendState.PROTOCOL_ERROR):
            self._http_retries += 1
            return self._http_retries <= self.config.max_network_retries
        return True

    def _sleep_tick(self, seconds: float) -> None:
        """事件驱动休眠：真实 time.sleep 路径下 stop/cancel 立即唤醒，测试注入假时钟保持原语义。"""
        if seconds <= 0.0:
            return
        if self._sleeper is time.sleep:
            deadline = time.monotonic() + seconds
            while not self._stopped.is_set() and not self._cancelled():
                remaining = deadline - time.monotonic()
                if remaining <= 0.0:
                    return
                self._stopped.wait(min(remaining, 0.1))
            return
        self._sleeper(seconds)

    def _sleep_interruptible(self, seconds: float) -> bool:
        remaining = max(0.0, seconds)
        while remaining > 0.0 and not self._stopped.is_set() and not self._cancelled():
            if not self._wait_while_paused():
                return False
            step = min(self.config.tick_seconds, remaining)
            before = self._clock()
            self._sleep_tick(step)
            self._advance_clock_after_wait(before)
            remaining -= step
        return not self._stopped.is_set() and not self._cancelled()

    def _cancelled(self) -> bool:
        return self._cancel_event is not None and self._cancel_event.is_set()

    def _wait_while_paused(self) -> bool:
        while self._paused.is_set() and not self._stopped.is_set() and not self._cancelled():
            before = self._clock()
            # Paused time must not consume the execution tick budget.
            self._sleep_tick(self.config.tick_seconds)
            now = self._clock()
            # 暂停期间既不计入播放时间，也不计入墙钟超时预算
            self._paused_wall += max(0.0, now - before)
            self._last_iter = now
        return not self._stopped.is_set() and not self._cancelled()

    def _consume_tick(self) -> bool:
        self._ticks += 1
        return not (self.config.max_ticks and self._ticks >= self.config.max_ticks)

    def _is_terminal(self) -> bool:
        with self._state_lock:
            return self._snapshot.state in (
                TaskState.SUCCEEDED.value, TaskState.FAILED.value,
                TaskState.STOPPED.value, TaskState.INTERRUPTED.value,
            )

    def _transition(self, state: TaskState) -> None:
        with self._state_lock:
            if self._is_terminal() and state is not TaskState.STOPPED:
                return
            self._snapshot.state = state.value
            self._snapshot.updated_at = time.time()
            snap = TaskSnapshot(**self._snapshot.__dict__.copy())
        if self.store is not None:
            self.store.save(snap)
        self._emit("task.state", {"task_id": self.target.task_id, "state": state.value})

    def _finish(self, state: TaskState, reason: str = "") -> None:
        # 服务端只读记录优先：本地判中断/失败，但 status 已通过时纠正为成功
        verified_passed = self._verify_at_end(reason)
        with self._state_lock:
            if verified_passed:
                effective = TaskState.SUCCEEDED
            elif self._stopped.is_set() and self._snapshot.state == TaskState.STOPPED.value:
                effective = TaskState.STOPPED
            else:
                effective = state
            self._snapshot.state = effective.value
            self._snapshot.confirmed = effective is TaskState.SUCCEEDED
            self._snapshot.end_reason = reason
            self._snapshot.updated_at = time.time()
            snap = TaskSnapshot(**self._snapshot.__dict__.copy())
        if self.store is not None:
            self.store.save(snap)
        self._emit("task.finished", {
            "task_id": self.target.task_id,
            "run_id": snap.run_id,
            "state": effective.value,
            "end_reason": reason,
            "server_confirmed": snap.server_confirmed,
            "server_play_time": snap.server_play_time,
            "reported_at": snap.reported_at,
            "progress_seen_at": snap.progress_seen_at,
            "confirmed_at": snap.confirmed_at,
            "playing_time": snap.playing_time,
            "duration": snap.duration,
        })

    def _persist(self) -> None:
        if self.store is not None:
            with self._state_lock:
                self._snapshot.updated_at = time.time()
                snap = TaskSnapshot(**self._snapshot.__dict__.copy())
            self.store.save(snap)

    def _maybe_abort_batch(self, state: SendState) -> None:
        if state in _PLATFORM_ABORT_STATES and self._on_platform_abort is not None:
            self._on_platform_abort(state.value)

    def _emit(self, event: str, payload: dict[str, Any]) -> None:
        if self._on_event is not None:
            self._on_event(event, payload)


class ChapterQueue:
    """章节并发队列：章内顺序，章间并发，单任务失败隔离，防重复启动。"""

    def __init__(
        self,
        sender: HeartbeatSender,
        config: RunConfig | None = None,
        *,
        store: StateStore | None = None,
        on_event: EventSink | None = None,
        clock: Callable[[], float] = time.monotonic,
        sleeper: Callable[[float], None] = time.sleep,
    ) -> None:
        self.sender = sender
        self.config = config or RunConfig()
        self.config.validate()
        self.store = store
        self._on_event = on_event
        self._clock = clock
        self._sleeper = sleeper
        self._lock = threading.Lock()
        self._chapters: dict[str, list[VideoTarget]] = {}
        # Identity spans all chapters in this queue; snapshots and runners
        # must never compete for the same task_id.
        self._scheduled_task_ids: set[str] = set()
        self._runners: dict[str, HeartbeatTaskRunner] = {}
        self._cancelled = threading.Event()
        self._paused = threading.Event()

    def submit_chapter(self, chapter_id: str, targets: list[VideoTarget]) -> bool:
        with self._lock:
            if chapter_id in self._chapters:
                return False
            # One queue can receive overlapping card pages or provider data.
            # Keep distinct jobs in their original order, but never dispatch
            # the same course/chapter/object/job identity twice.
            unique: list[VideoTarget] = []
            for target in targets:
                if target.task_id in self._scheduled_task_ids:
                    continue
                self._scheduled_task_ids.add(target.task_id)
                unique.append(target)
            self._chapters[chapter_id] = unique
            return True

    @property
    def task_count(self) -> int:
        with self._lock:
            return sum(len(targets) for targets in self._chapters.values())

    @property
    def paused(self) -> bool:
        """Expose queue-wide suspension without allowing callers to mutate it."""
        return self._paused.is_set()

    def pause_all(self) -> None:
        # The queue-wide flag prevents not-yet-started chapters from running.
        with self._lock:
            self._paused.set()
            runners = list(self._runners.values())
        for runner in runners:
            runner.pause()

    def resume_all(self) -> None:
        with self._lock:
            self._paused.clear()
            runners = list(self._runners.values())
        for runner in runners:
            runner.resume()

    def stop_all(self) -> None:
        """队列级取消：先置标志，未启动的章节不会再创建运行器。"""
        with self._lock:
            self._cancelled.set()
            self._paused.clear()
            runners = list(self._runners.values())
        for runner in runners:
            runner.stop()
        if self._on_event is not None:
            self._on_event("queue.cancelled", {})

    def reset(self) -> None:
        """显式复位取消标志；仅在新建运行批次时调用，run() 不自动清除。"""
        self._cancelled.clear()
        self._paused.clear()

    def _wait_for_queue_resume(self) -> bool:
        # wait() on the cancel event also lets stop_all wake a paused queue.
        while self._paused.is_set() and not self._cancelled.is_set():
            self._cancelled.wait(0.1)
        return not self._cancelled.is_set()

    def run(self) -> dict[str, TaskSnapshot]:
        # 不清除 _cancelled：stop_all() 可能先于工作线程进入 run()，
        # 自动 clear 会让「启动后立即停止」失效（审计 P1）。
        with self._lock:
            chapters = dict(self._chapters)
        results: dict[str, TaskSnapshot] = {}
        with ThreadPoolExecutor(max_workers=self.config.max_workers) as pool:
            futures = {
                chapter_id: pool.submit(self._run_chapter, chapter_id, targets, index)
                for index, (chapter_id, targets) in enumerate(chapters.items())
            }
            for chapter_id, future in futures.items():
                try:
                    for snapshot in future.result():
                        results[snapshot.task_id] = snapshot
                except Exception as exc:
                    if self._on_event is not None:
                        self._on_event("chapter.failed", {
                            "chapter_id": chapter_id,
                            "error": type(exc).__name__,
                        })
        return results

    def _abort_batch(self, reason: str) -> None:
        if not self._cancelled.is_set():
            if self._on_event is not None:
                self._on_event("queue.aborted", {"reason": reason})
            self.stop_all()

    def _run_chapter(
        self,
        chapter_id: str,
        targets: list[VideoTarget],
        chapter_index: int = 0,
    ) -> list[TaskSnapshot]:
        snapshots: list[TaskSnapshot] = []
        if (
            chapter_index > 0
            and self.config.chapter_stagger_max_seconds > 0.0
            and not self._cancelled.is_set()
        ):
            rng = self.config.rng or random
            delay = rng.uniform(0.0, self.config.chapter_stagger_max_seconds)
            if delay > 0.0:
                if self._sleeper is time.sleep:
                    self._cancelled.wait(delay)
                else:
                    self._sleeper(delay)
        for target in targets:
            if not self._wait_for_queue_resume():
                break
            target.validate()
            resumed = self.store.load(target.task_id, self.config.account_marker) if self.store is not None else None
            # 断点只在同一课程内恢复，禁止把别的课程/批次的进度带进本任务
            resume_at = (
                resumed.playing_time
                if resumed and resumed.resumable and resumed.course_key == target.course_key
                else None
            )
            runner = HeartbeatTaskRunner(
                target,
                self.sender,
                self.config,
                store=self.store,
                on_event=self._on_event,
                clock=self._clock,
                sleeper=self._sleeper,
                resume_playing_time=resume_at,
                cancel_event=self._cancelled,
                on_platform_abort=self._abort_batch,
            )
            with self._lock:
                self._runners[target.task_id] = runner
                # pause_all / stop_all cannot interleave before this pre-start latch.
                if self._cancelled.is_set():
                    runner.stop()
                elif self._paused.is_set():
                    runner.pause()
            snapshots.append(runner.start())
        return snapshots


    def status_snapshots(self, *, running: bool) -> list[TaskSnapshot]:
        """Read-only status of every scheduled task, including never-started chapters.

        The persistent state store only contains tasks after runner.start(); it
        cannot describe queued chapters. These synthetic pending snapshots are
        returned to the UI only and are never written to disk.
        """
        with self._lock:
            chapters = [(chapter, tuple(targets)) for chapter, targets in self._chapters.items()]
            runners = dict(self._runners)
        items: list[TaskSnapshot] = []
        for _chapter, targets in chapters:
            for target in targets:
                runner = runners.get(target.task_id)
                if runner is not None:
                    snapshot = runner.status_snapshot
                    # A terminated queue must not appear to be still running.
                    if not running and snapshot.state in ("running", "paused", "pending"):
                        snapshot.state = "interrupted"
                    items.append(snapshot)
                    continue
                items.append(TaskSnapshot(
                    task_id=target.task_id,
                    run_id=self.config.run_id,
                    account_marker=self.config.account_marker,
                    course_key=target.course_key,
                    chapter_id=target.chapter_id,
                    chapter=target.chapter,
                    title=target.title,
                    duration=target.duration,
                    speed=self.config.speed,
                    state="pending" if running and not self._cancelled.is_set() else "not_started",
                ))
        return items

    def interrupt_unfinished(self, reason: str = "service_exit") -> None:
        """Persist a terminal interruption for any runner left live by a queue exception."""
        for runner in self._current_runners():
            if not runner._is_terminal():
                runner._finish(TaskState.INTERRUPTED, reason)

    def _current_runners(self) -> list[HeartbeatTaskRunner]:
        with self._lock:
            return list(self._runners.values())
