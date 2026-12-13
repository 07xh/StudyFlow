"""心跳任务状态持久化：断点续跑，且不落盘任何凭据或令牌。

v2 新增 run_id / server_play_time / end_reason；v3 增加确认来源与孤儿任务恢复，兼容读取 v1/v2。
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
    "sent_count", "confirmed", "server_confirmed", "confirmation_source", "server_play_time", "end_reason",
    "attempts", "updated_at", "reported_at", "progress_seen_at", "confirmed_at",
})

STATE_VERSION = 3
PREVIOUS_STATE_VERSION = 2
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
    confirmation_source: str = "none"  # write_response | readback | none
    server_play_time: int = 0
    end_reason: str = ""
    attempts: int = 0
    updated_at: float = 0.0
    reported_at: float = 0.0
    progress_seen_at: float = 0.0
    confirmed_at: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        data = asdict(self)
        data["version"] = STATE_VERSION
        return data

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> TaskSnapshot:
        if not isinstance(data, dict) or data.get("version") not in (STATE_VERSION, PREVIOUS_STATE_VERSION, LEGACY_STATE_VERSION):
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
        speed = values.get("speed", 1.0)
        if isinstance(speed, bool) or not isinstance(speed, (int, float)):
            raise ValueError("INVALID_XUEXITONG_STATE_SPEED")
        try:
            speed_value = float(speed)
        except (OverflowError, TypeError, ValueError) as exc:
            raise ValueError("INVALID_XUEXITONG_STATE_SPEED") from exc
        if not math.isfinite(speed_value) or not 0.25 <= speed_value <= 2.0:
            raise ValueError("INVALID_XUEXITONG_STATE_SPEED")
        for key in ("confirmed", "server_confirmed"):
            if key in values and not isinstance(values[key], bool):
                raise ValueError("INVALID_XUEXITONG_STATE_BOOLEAN")
        confirmation_source = values.get("confirmation_source", "none")
        if confirmation_source not in ("none", "write_response", "readback"):
            raise ValueError("INVALID_XUEXITONG_CONFIRMATION_SOURCE")
        for timestamp_key in ("updated_at", "reported_at", "progress_seen_at", "confirmed_at"):
            raw_timestamp = values.get(timestamp_key, 0.0)
            if isinstance(raw_timestamp, bool) or not isinstance(raw_timestamp, (int, float)):
                raise ValueError("INVALID_XUEXITONG_STATE_TIMESTAMP")
            try:
                timestamp_value = float(raw_timestamp)
            except (OverflowError, TypeError, ValueError) as exc:
                raise ValueError("INVALID_XUEXITONG_STATE_TIMESTAMP") from exc
            if not math.isfinite(timestamp_value) or timestamp_value < 0:
                raise ValueError("INVALID_XUEXITONG_STATE_TIMESTAMP")
            values[timestamp_key] = timestamp_value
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
        with self._lock:
            data = self._read()
            data[self._key(snapshot.task_id, snapshot.account_marker)] = snapshot.to_dict()
            self._prune_data(data, time.time())
            self._write(data)

    def interrupt_orphaned(self, *, now: float | None = None) -> int:
        """Mark nonterminal snapshots from a previous sidecar process as interrupted."""
        current_time = time.time() if now is None else float(now)
        changed = 0
        with self._lock:
            data = self._read()
            for key, record in list(data.items()):
                if not isinstance(record, dict):
                    continue
                try:
                    snapshot = TaskSnapshot.from_dict(record)
                except (ValueError, TypeError, KeyError):
                    continue
                if snapshot.state not in ("pending", "running", "paused"):
                    continue
                if snapshot.server_confirmed:
                    snapshot.state = "succeeded"
                    snapshot.confirmed = True
                    snapshot.end_reason = snapshot.end_reason or "server_confirmed_before_restart"
                elif snapshot.confirmed:
                    # Preserve legacy local completion semantics without
                    # mislabelling it as server-confirmed evidence.
                    snapshot.state = "succeeded"
                    snapshot.end_reason = snapshot.end_reason or "local_confirmation_before_restart"
                else:
                    snapshot.state = "interrupted"
                    snapshot.confirmed = False
                    snapshot.end_reason = "process_restarted"
                snapshot.updated_at = current_time
                data[key] = snapshot.to_dict()
                changed += 1
            if changed:
                self._prune_data(data, current_time)
                self._write(data)
        return changed

    def prune_terminal(self, *, now: float | None = None,
                       retention_days: int = 180, max_records: int = 10000) -> int:
        if retention_days < 1 or max_records < 1:
            raise ValueError("INVALID_XUEXITONG_STATE_RETENTION")
        current_time = time.time() if now is None else float(now)
        with self._lock:
            data = self._read()
            before = len(data)
            self._prune_data(data, current_time, retention_days=retention_days,
                             max_records=max_records)
            removed = before - len(data)
            if removed:
                self._write(data)
            return removed

    @staticmethod
    def _prune_data(data: dict[str, Any], now: float, *,
                    retention_days: int = 180, max_records: int = 10000) -> None:
        terminal = {"succeeded", "failed", "stopped", "interrupted"}
        cutoff = now - retention_days * 24 * 60 * 60
        def updated_timestamp(record: dict[str, Any]) -> float:
            value = record.get("updated_at", 0)
            if type(value) not in (int, float):
                return 0.0
            try:
                numeric = float(value)
            except (OverflowError, TypeError, ValueError):
                return 0.0
            return numeric if math.isfinite(numeric) and numeric >= 0 else 0.0

        for key, record in list(data.items()):
            if not isinstance(record, dict) or record.get("state") not in terminal:
                continue
            updated = updated_timestamp(record)
            if 0 < updated < cutoff:
                data.pop(key, None)
        if len(data) <= max_records:
            return
        terminal_rows = sorted(
            ((updated_timestamp(record), key)
             for key, record in data.items()
             if isinstance(record, dict) and record.get("state") in terminal),
            key=lambda item: item[0],
        )
        for _updated, key in terminal_rows:
            if len(data) <= max_records:
                break
            data.pop(key, None)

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
