"""模拟心跳节奏与服务端状态校准。

借鉴上游 Samueli924/chaoxing（GPL-3.0）api/base.py::study_video：
  * 每次上报后重新抽取 wait_time = random.uniform(30, 90) 个「视频秒」，
    而不是固定间隔；心跳间隔以视频时间计，不是墙钟时间。
  * 403 之后通过 /ananas/status/{objectId}?k={fid}&flag=normal 刷新
    dtoken / duration / playTime，用服务端真实记录校准本地累计值。
  * 首包 isdrag=4 申报整段完成，后续 isdrag=3 汇报当前进度。

本模块不发送进度包，只提供节奏策略、只读状态解析和校准结果。
所有网络读取都是只读 GET，可用假 session 完整离线测试。
"""
from __future__ import annotations

import math
import random
from dataclasses import dataclass, replace
from typing import Any, Protocol
from urllib.parse import quote

from .heartbeat import (
    AUDIO_HEADERS, CancellationEvent, STATUS_URL_TEMPLATE, VIDEO_HEADERS, VideoTarget,
)

HEARTBEAT_MIN_VIDEO_SECONDS = 30.0
HEARTBEAT_MAX_VIDEO_SECONDS = 90.0
DEFAULT_MIN_WALL_INTERVAL_SECONDS = 25.0
DEFAULT_MAX_WALL_SECONDS = 3600.0
MAX_DYNAMIC_WALL_SECONDS = 14400.0
DEFAULT_MAX_UNCONFIRMED_ROUNDS = 12
DEFAULT_COMPLETION_ROUNDS = 3
STATUS_TIMEOUT_S: tuple[float, float] = (5.0, 12.0)


def effective_max_wall_seconds(
    duration: float,
    speed: float,
    configured_max_wall: float = DEFAULT_MAX_WALL_SECONDS,
) -> float:
    """按视频时长动态放宽墙钟上限：既防死循环又不误杀 60 分钟以上的长视频。

    若调用方显式指定了小于默认 3600s 的紧上限（如离线测试），则原样遵守。
    """
    if configured_max_wall < DEFAULT_MAX_WALL_SECONDS:
        return configured_max_wall
    safe_speed = max(float(speed), 0.25)
    estimated = (max(0.0, float(duration)) / safe_speed) * 1.35 + 300.0
    return min(MAX_DYNAMIC_WALL_SECONDS, max(configured_max_wall, estimated))


class StatusResponseLike(Protocol):
    status_code: int
    text: str

    def json(self) -> Any: ...


class StatusSessionLike(Protocol):
    def get(
        self,
        url: str,
        *,
        params: dict[str, Any],
        headers: dict[str, str],
        timeout: tuple[float, float],
    ) -> StatusResponseLike: ...


@dataclass(frozen=True)
class VideoStatus:
    """服务端 /ananas/status 的只读快照。play_time 统一为秒。"""

    object_id: str
    dtoken: str
    duration: int
    play_time: int
    passed: bool

    @property
    def usable(self) -> bool:
        return bool(self.dtoken) and self.duration > 0

    def public_dict(self) -> dict[str, Any]:
        """IPC 出口：不含 dtoken、URL、cookie。"""
        return {
            "object_id": self.object_id,
            "duration": self.duration,
            "server_play_time": self.play_time,
            "server_passed": self.passed,
        }


def _as_seconds(value: Any, duration: int) -> int:
    """上游 playTime 有时是毫秒、有时是秒；按「是否超过时长」自适应。

    旧的 duration*100 阈值会把 30 秒（30000ms）误判成 30000 秒再 clamp 到
    duration；只要数值大于总时长就按毫秒降级，直到落回秒区间。
    """
    if isinstance(value, bool):
        return 0
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return 0
    if not math.isfinite(number) or number < 0:
        return 0
    while number > duration and number >= 1000:
        number /= 1000.0
    return min(int(number), duration)


def parse_video_status(payload: Any, object_id: str) -> VideoStatus | None:
    if not isinstance(payload, dict) or payload.get("status") != "success":
        return None
    if isinstance(payload.get("duration"), bool):
        return None
    try:
        duration = int(payload.get("duration") or 0)
    except (TypeError, ValueError, OverflowError):
        return None
    if duration <= 0:
        return None
    return VideoStatus(
        object_id=object_id,
        dtoken=str(payload.get("dtoken") or ""),
        duration=duration,
        play_time=_as_seconds(payload.get("playTime") or 0, duration),
        passed=payload.get("isPassed") is True,
    )


def fetch_video_status(
    session: StatusSessionLike,
    object_id: str,
    fid: str = "1024",
    *,
    timeout: tuple[float, float] = STATUS_TIMEOUT_S,
    headers: dict[str, str] | None = None,
    cancel_event: CancellationEvent | None = None,
) -> VideoStatus | None:
    """只读刷新视频元数据；任何异常都降级为 None，不阻断任务状态机。"""
    url = STATUS_URL_TEMPLATE.format(object_id=quote(object_id, safe=""))
    try:
        if cancel_event is not None and cancel_event.is_set():
            return None
        request_kwargs = {
            "params": {"k": fid, "flag": "normal"},
            "headers": dict(headers or VIDEO_HEADERS),
            "timeout": timeout,
        }
        get_cancellable = getattr(session, "get_cancellable", None)
        if cancel_event is not None and callable(get_cancellable):
            response = get_cancellable(
                url, cancel_event=cancel_event, **request_kwargs,
            )
            if response is None:
                return None
        else:
            response = session.get(url, **request_kwargs)
        if cancel_event is not None and cancel_event.is_set():
            return None
    except Exception:
        return None
    try:
        http_status = int(getattr(response, "status_code", 0) or 0)
    except (ValueError, TypeError, OverflowError):
        return None
    if http_status != 200:
        return None
    try:
        payload = response.json() if hasattr(response, "json") else None
    except (ValueError, TypeError, AttributeError):
        return None
    return parse_video_status(payload, object_id)


def calibrate_target(target: VideoTarget, status: VideoStatus) -> VideoTarget:
    """用服务端记录校准本地目标，只允许前进不允许回退。"""
    if not status.usable:
        return target
    return replace(
        target,
        dtoken=status.dtoken or target.dtoken,
        duration=status.duration,
        initial_seconds=min(status.duration, max(target.initial_seconds, status.play_time)),
    )


def reconcile_playing_time(local: int, status: VideoStatus | None) -> int:
    """本地累计与服务端记录的并集：取较大值，且不超过服务端时长。"""
    if status is None:
        return max(0, int(local))
    return min(status.duration, max(0, int(local), status.play_time))


@dataclass
class PacingPolicy:
    """心跳节奏与退出边界。

    max_wall_seconds        : 单任务墙钟总时限，防止无限循环
    max_unconfirmed_rounds  : 连续未获服务端确认的上报轮次上限
    completion_rounds       : 本地到终点后仍允许申报完成的轮次上限
    """

    min_interval_video_seconds: float = HEARTBEAT_MIN_VIDEO_SECONDS
    max_interval_video_seconds: float = HEARTBEAT_MAX_VIDEO_SECONDS
    min_wall_interval_seconds: float = DEFAULT_MIN_WALL_INTERVAL_SECONDS
    fallback_interval_video_seconds: float = 60.0
    max_wall_seconds: float = DEFAULT_MAX_WALL_SECONDS
    max_unconfirmed_rounds: int = DEFAULT_MAX_UNCONFIRMED_ROUNDS
    completion_rounds: int = DEFAULT_COMPLETION_ROUNDS
    rng: random.Random | None = None

    def __post_init__(self) -> None:
        self.rng = self.rng or random.Random()
        self.validate()

    def validate(self) -> None:
        if not HEARTBEAT_MIN_VIDEO_SECONDS <= self.min_interval_video_seconds <= self.max_interval_video_seconds <= HEARTBEAT_MAX_VIDEO_SECONDS:
            raise ValueError("INVALID_XUEXITONG_HEARTBEAT_INTERVAL")
        if (
            self.min_wall_interval_seconds < 0.0
            or self.max_wall_seconds <= 0
            or self.max_unconfirmed_rounds < 1
            or self.completion_rounds < 1
        ):
            raise ValueError("INVALID_XUEXITONG_PACING_LIMIT")

    def next_interval(self, speed: float = 1.0) -> float:
        """随机 30–90 视频秒，并叠加墙钟下限避免高倍速下高频发包。"""
        video_interval = float(self.rng.uniform(  # type: ignore[union-attr]
            self.min_interval_video_seconds, self.max_interval_video_seconds,
        ))
        if self.min_wall_interval_seconds > 0.0 and speed > 0.0:
            return max(video_interval, self.min_wall_interval_seconds * speed)
        return video_interval


class _SessionStatusProvider:
    """Callable read-only provider with an optional interruptible read path."""

    def __init__(self, session: StatusSessionLike, fid: str) -> None:
        self._session = session
        self._fid = fid

    def __call__(self, target: VideoTarget) -> VideoStatus | None:
        return self.read_cancellable(target)

    def read_cancellable(
        self,
        target: VideoTarget,
        *,
        cancel_event: CancellationEvent | None = None,
    ) -> VideoStatus | None:
        headers = AUDIO_HEADERS if getattr(target, "dtype", "Video") == "Audio" else VIDEO_HEADERS
        return fetch_video_status(
            self._session, target.object_id, self._fid,
            headers=headers, cancel_event=cancel_event,
        )


def status_provider_from_session(
    session: StatusSessionLike,
    fid: str = "1024",
) -> _SessionStatusProvider:
    """Create a read-only provider with optional stop-aware session waiting."""
    return _SessionStatusProvider(session, fid)
