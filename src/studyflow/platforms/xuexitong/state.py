"""心跳任务状态持久化：断点续跑，且不落盘任何凭据或令牌。

v2 新增 run_id / server_play_time / end_reason，并保留 v1 记录的读取兼容。
查询接口支持按课程与按运行过滤，避免不同课程、不同任务批次的数据混入统计。
"""
from __future__ import annotations

import json
import math
import os
import tempfile
import threading
import time
from dataclasses import asdict, dataclass
from typing import Any

_SNAPSHOT_FIELDS = frozenset({
    "task_id", "run_id", "account_marker", "course_key", "chapter_id", "chapter", "title", "object_id",
    "job_id", "duration", "playing_time", "speed", "state", "last_send_state",
    "sent_count", "confirmed", "server_confirmed", "server_play_time", "end_reason",
    "attempts", "updated_at",
})

STATE_VERSION = 2
LEGACY_STATE_VERSION = 1


@dataclass
class TaskSnapshot:
    """可恢复的任务快照。刻意不含 dtoken / cookie / enc / userid。"""

    task_id: str
    run_id: str = ""
    account_marker: str = ""  # Hash-derived scope, never the account ID itself.
    course_key: str = ""
    chapter_id: str = ""
    chapter: str = ""
    title: str = ""
    object_id: str = ""
    job_id: str = ""
    duration: int = 0
    playing_time: int = 0
    speed: float = 1.0
    state: str = "pending"
    last_send_state: str = ""
    sent_count: int = 0
    confirmed: bool = False
    server_confirmed: bool = False
    server_play_time: int = 0
    end_reason: str = ""
    attempts: int = 0
    updated_at: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        data = asdict(self)
        data["version"] = STATE_VERSION
        return data

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> TaskSnapshot:
        if not isinstance(data, dict) or data.get("version") not in (STATE_VERSION, LEGACY_STATE_VERSION):
            raise ValueError("UNSUPPORTED_XUEXITONG_STATE_VERSION")
        values = {key: data[key] for key in _SNAPSHOT_FIELDS if key in data}
        if not isinstance(values.get("task_id"), str) or not values["task_id"]:
            raise ValueError("INVALID_XUEXITONG_STATE_TASK_ID")
        string_fields = (
            "run_id", "account_marker", "course_key", "chapter_id", "chapter",
            "title", "object_id", "job_id", "state", "last_send_state", "end_reason",
        )
        if any(key in values and not isinstance(values[key], str) for key in string_fields):
            raise ValueError("INVALID_XUEXITONG_STATE_STRING")
        for key in ("duration", "playing_time", "server_play_time", "sent_count", "attempts"):
            value = values.get(key, 0)
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                raise ValueError("INVALID_XUEXITONG_STATE_INTEGER")
        duration = values.get("duration", 0)
        playing_time = values.get("playing_time", 0)
        server_play_time = values.get("server_play_time", 0)
        if ((duration == 0 and (playing_time > 0 or server_play_time > 0))
                or (duration > 0 and (playing_time > duration or server_play_time > duration))):
            raise ValueError("INVALID_XUEXITONG_STATE_PROGRESS")
        speed = values.get("speed", 1.0)
        if isinstance(speed, bool) or not isinstance(speed, (int, float)) or not math.isfinite(float(speed)):
            raise ValueError("INVALID_XUEXITONG_STATE_SPEED")
        if not 0.25 <= float(speed) <= 2.0:
            raise ValueError("INVALID_XUEXITONG_STATE_SPEED")
        for key in ("confirmed", "server_confirmed"):
            if key in values and not isinstance(values[key], bool):
                raise ValueError("INVALID_XUEXITONG_STATE_BOOLEAN")
        updated_at = values.get("updated_at", 0.0)
        if (isinstance(updated_at, bool) or not isinstance(updated_at, (int, float))
                or not math.isfinite(float(updated_at)) or updated_at < 0):
            raise ValueError("INVALID_XUEXITONG_STATE_TIMESTAMP")
        return cls(**values)

    @property
    def resumable(self) -> bool:
        return self.state in (
            "paused", "pending", "running", "failed", "interrupted",
        ) and not self.server_confirmed


class StateStore:
    """JSON 文件状态库，原子替换写入，可跨进程重启恢复。"""

    def __init__(self, path: str) -> None:
        self.path = os.fspath(path)
        self._lock = threading.Lock()
        parent = os.path.dirname(os.path.abspath(self.path))
        os.makedirs(parent, exist_ok=True)

    @staticmethod
    def _key(task_id: str, account_marker: str = "") -> str:
        # Legacy account-less tests remain readable; production states are
        # namespaced and cannot overwrite another account's same task ID.
        return f"{account_marker}:{task_id}" if account_marker else task_id

    def save(self, snapshot: TaskSnapshot) -> None:
        # Validate before persisting so malformed in-memory state cannot poison
        # the next launch's resume data.
        validated = TaskSnapshot.from_dict(snapshot.to_dict())
        with self._lock:
            data = self._read()
            data[self._key(validated.task_id, validated.account_marker)] = validated.to_dict()
            self._write(data)

    def load(self, task_id: str, account_marker: str = "") -> TaskSnapshot | None:
        with self._lock:
            data = self._read()
        record = data.get(self._key(task_id, account_marker))
        if not isinstance(record, dict):
            return None
        try:
            return TaskSnapshot.from_dict(record)
        except (ValueError, TypeError, KeyError):
            return None

    def list_all(self) -> list[TaskSnapshot]:
        with self._lock:
            data = self._read()
        result: list[TaskSnapshot] = []
        for record in data.values():
            if not isinstance(record, dict):
                continue
            try:
                result.append(TaskSnapshot.from_dict(record))
            except (ValueError, TypeError, KeyError):
                continue
        return result

    def list_resumable(self, *, course_key: str | None = None) -> list[TaskSnapshot]:
        return [
            item for item in self.list_all()
            if item.resumable and (course_key is None or item.course_key == course_key)
        ]

    def list_by_course(self, course_key: str, account_marker: str | None = None) -> list[TaskSnapshot]:
        return [item for item in self.list_all() if item.course_key == course_key
                and (account_marker is None or item.account_marker == account_marker)]

    def list_by_run(self, run_id: str, account_marker: str | None = None) -> list[TaskSnapshot]:
        return [item for item in self.list_all() if item.run_id == run_id
                and (account_marker is None or item.account_marker == account_marker)]

    def clear(self, task_id: str, account_marker: str = "") -> None:
        with self._lock:
            data = self._read()
            data.pop(self._key(task_id, account_marker), None)
            self._write(data)

    def _read(self) -> dict[str, Any]:
        if not os.path.exists(self.path):
            return {}
        try:
            with open(self.path, "r", encoding="utf-8") as handle:
                data = json.load(handle)
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._quarantine_corrupt_file()
            return {}
        except OSError as exc:
            raise RuntimeError("XUEXITONG_STATE_READ_FAILED") from exc
        if not isinstance(data, dict):
            self._quarantine_corrupt_file()
            return {}
        return data

    def _quarantine_corrupt_file(self) -> None:
        """Keep the original snapshot before a later save creates a fresh state."""
        if not os.path.exists(self.path):
            return
        backup = f"{self.path}.corrupt-{time.time_ns()}"
        try:
            os.replace(self.path, backup)
        except OSError as exc:
            raise RuntimeError("XUEXITONG_STATE_QUARANTINE_FAILED") from exc

    def _write(self, data: dict[str, Any]) -> None:
        payload = json.dumps(data, ensure_ascii=False, sort_keys=True)
        fd, temp_path = tempfile.mkstemp(
            prefix="xxt-state-", suffix=".tmp",
            dir=os.path.dirname(os.path.abspath(self.path)),
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(payload)
                handle.flush()
                os.fsync(handle.fileno())
            for attempt in range(5):
                try:
                    os.replace(temp_path, self.path)
                    break
                except PermissionError:
                    if attempt == 4:
                        raise
                    time.sleep(0.02 * (attempt + 1))
        finally:
            if os.path.exists(temp_path):
                os.unlink(temp_path)
