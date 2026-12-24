"""Read bounded, redacted progress snapshots from the unchanged Rain Classroom log.

The original executor owns all heartbeat and server queries. This module only
parses lines it already wrote; it never makes requests or estimates a server rate.
A per-launch log directory ensures stale progress from earlier tasks is excluded.
"""
from __future__ import annotations

import copy
import os
import re
import shutil
import threading
import time
from pathlib import Path

RUN_ID = re.compile(r"^[0-9]{1,15}-[0-9]{1,20}$")
MAX_LOG_BYTES = 512 * 1024
_READ_CHUNK_BYTES = 256 * 1024
_CACHE_LOCK = threading.Lock()
_READER_CACHE: dict[str, "_CachedReader"] = {}
FLOAT = r"([0-9]+(?:\.[0-9]+)?)"
SIMULATION = re.compile(r"发送心跳成功\s*-\s*位置:\s*" + FLOAT + r"s/" + FLOAT + r"s\s*\(" + FLOAT + r"%\)")
SERVER = re.compile(r"(服务器进度|最终进度):\s*完成率=" + FLOAT + r"%,\s*最后位置=" + FLOAT + r"s")
SERVER_INITIAL = re.compile(r"当前进度:\s*" + FLOAT + r"%,\s*最后位置:\s*" + FLOAT + r"s")
BATCH_TOTAL = re.compile(r"(?:准备观看|找到)\s*(\d+)\s*个视频")
BATCH_TEST = re.compile(r"测试模式：只处理前\s*(\d+)\s*个视频")
BATCH_CURRENT = re.compile(r"正在处理第\s*(\d+)/(\d+)\s*个视频")
BATCH_DONE = re.compile(
    r"\[主线程\]\s*(?:[✅❌⏹⏭️]\s*)?\((\d+)/(\d+)\)\s*(成功完成|跳过已完成|已停止|失败|处理结果时发生异常)"
)
RICH_TOTAL = re.compile(r"准备浏览\s*(\d+)\s*个图文")
RICH_CURRENT = re.compile(r"正在处理第\s*(\d+)/(\d+)\s*个图文")
RICH_RESULT = re.compile(r"图文浏览结果:\s*共(\d+)篇,\s*成功(\d+)篇,\s*失败(\d+)篇")
BATCH_SUMMARY = re.compile(r"(总视频数|成功观看|跳过（已完成）|失败|手动停止):\s*(\d+)\s*$")
# The original serializer reports heartbeats without any worker/video identity.
# Worker-N is the index of a queued VIDEO (not the permanent thread slot).
# We may show independent task states but never assign an untagged heartbeat to a lane.
WORKER_MAX = re.compile(r"开始并发观看视频.*?(?:最大并发数|并发数):\s*(\d+)")
WORKER_START = re.compile(r"\[Worker-(\d{1,6})\]\s*开始处理视频")
WORKER_WATCHING = re.compile(r"\[Worker-(\d{1,6})\].*?开始观看视频")
WORKER_END = re.compile(
    r"\[Worker-(\d{1,6})\]\s*(?:[✅❌⏹⏭️]\s*)?(配置视频参数失败|视频已完成|视频观看完成|已停止|视频观看失败|处理视频时发生异常)"
)
# Supplemental numeric-only log annotations; each carries its actual worker identity.
# Never distribute untagged heartbeat lines across concurrently running videos.
TAGGED_LOCAL = re.compile(
    r"\[StudyFlow-Worker-(\d{1,6})\]\s+LOCAL\s+position=" + FLOAT
    + r"\s+duration=" + FLOAT + r"\s+percent=" + FLOAT
)
TAGGED_SERVER = re.compile(
    r"\[StudyFlow-Worker-(\d{1,6})\]\s+SERVER\s+source=(initial|periodic|final)"
    + r"\s+percent=" + FLOAT + r"\s+position=" + FLOAT
)
TAGGED_DURATION = re.compile(
    r"\[StudyFlow-Worker-(\d{1,6})\]\s+DURATION\s+seconds=" + FLOAT
)
WORKER_NAME = re.compile(r"\[Worker-(\d{1,6})\]\s*开始处理视频:\s*(.*?)\s*\(ID:\s*([0-9]{1,20})\)")
WORKER_NAME_FALLBACK = re.compile(r"\[Worker-(\d{1,6})\]\s*开始处理视频:\s*(.+)$")
WORKER_SKIPPED_RATE = re.compile(r"\[Worker-(\d{1,6})\].*?视频已完成\s*\(" + FLOAT + r"%\)")
MAX_VIDEO_ROWS = 256
WORKER_RESULT = {
    "配置视频参数失败": "failed",
    "视频已完成": "skipped",
    "视频观看完成": "completed",
    "已停止": "stopped",
    "视频观看失败": "failed",
    "处理视频时发生异常": "failed",
}


def prune_session_logs(
    root: str | os.PathLike[str] | None = None,
    *,
    keep_run_id: str | None = None,
    now: float | None = None,
    retention_days: int = 30,
    max_total_bytes: int = 100 * 1024 * 1024,
) -> dict[str, int]:
    """Bound historical per-run logs without touching the active run or legacy root files."""
    if retention_days < 1 or max_total_bytes < 1:
        raise ValueError("INVALID_LOG_RETENTION")
    if root is None:
        base = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
        root_path = base / "StudyFlow" / "legacy-logs"
    else:
        root_path = Path(root)
    try:
        children = list(root_path.iterdir())
    except OSError:
        return {"removed": 0, "remaining_bytes": 0}

    current_time = time.time() if now is None else float(now)
    cutoff = current_time - retention_days * 24 * 60 * 60
    candidates: list[tuple[float, Path, int]] = []
    total_bytes = 0
    for child in children:
        if (child.name == keep_run_id or RUN_ID.fullmatch(child.name) is None
                or child.is_symlink() or not child.is_dir()):
            continue
        try:
            modified = child.stat().st_mtime
            size = sum(item.stat().st_size for item in child.rglob("*")
                       if item.is_file() and not item.is_symlink())
        except OSError:
            continue
        candidates.append((modified, child, size))
        total_bytes += size

    removed = 0
    for modified, child, size in sorted(candidates, key=lambda item: item[0]):
        if modified >= cutoff and total_bytes <= max_total_bytes:
            continue
        try:
            shutil.rmtree(child)
        except OSError:
            continue
        total_bytes = max(0, total_bytes - size)
        removed += 1
    return {"removed": removed, "remaining_bytes": total_bytes}


def empty_progress(available: bool = False) -> dict:
    return {
        "available": available,
        "simulation_percent": None,
        "simulation_position": None,
        "simulation_duration": None,
        "server_percent": None,
        "server_position": None,
        "server_source": None,
        "total": None,
        "processed": 0,
        "current_index": None,
        "success": 0,
        "skipped": 0,
        "failed": 0,
        "stopped": 0,
        "concurrent": None,
        "worker_slots": [],
        "video_tasks": [],
        "rich_total": None,
        "rich_current": None,
        "rich_processed": 0,
        "rich_success": 0,
        "rich_failed": 0,
    }


def _number(value: str, cap: float = 10_000_000.0) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if 0 <= number <= cap else None


class IncrementalLogParser:
    """Stateful incremental parser so logs >512 KB never lose header/slot state."""

    def __init__(self) -> None:
        self.result = empty_progress(False)
        self.rich_summary = False
        self.video_summary = False
        self.worker_slots: list[dict] = []
        self.active_workers: dict[int, int] = {}
        self.tasks: dict[int, dict] = {}
        self._has_content = False

    def _video_task(self, index: int) -> dict | None:
        if index < 1 or index > 100_000:
            return None
        if index not in self.tasks:
            if len(self.tasks) >= MAX_VIDEO_ROWS:
                candidates = sorted(i for i in self.tasks if i not in self.active_workers)
                if not candidates or (index < candidates[0] and index not in self.active_workers):
                    return None
                self.tasks.pop(candidates[0])
            self.tasks[index] = {
                "video_index": index, "name": None, "leaf_id": None, "state": "preparing",
                "simulation_percent": None, "simulation_position": None,
                "simulation_duration": None, "server_percent": None,
                "server_position": None, "server_source": None,
            }
        return self.tasks[index]

    def feed_line(self, raw: str) -> None:
        line = raw.strip()
        if not line:
            return
        self._has_content = True
        result = self.result
        result["available"] = True
        if "开始批量观看视频" in line or "开始并发观看视频" in line:
            for field in ("simulation_percent", "simulation_position", "simulation_duration",
                          "server_percent", "server_position", "server_source",
                          "total", "current_index"):
                result[field] = None
            for field in ("processed", "success", "skipped", "failed", "stopped"):
                result[field] = 0
            self.worker_slots = []
            self.active_workers.clear()
            self.tasks.clear()
        if "开始并发观看视频" in line:
            concurrent_match = WORKER_MAX.search(line)
            if concurrent_match:
                count = max(1, min(32, int(concurrent_match.group(1))))
                self.worker_slots = [
                    {"slot": index, "video_index": None, "state": "waiting"}
                    for index in range(1, count + 1)
                ]
        match = WORKER_START.search(line)
        if match:
            named_with_id = WORKER_NAME.search(line)
            named = named_with_id or WORKER_NAME_FALLBACK.search(line)
            detail = self._video_task(int(match.group(1)))
            if detail is not None:
                detail["state"] = "preparing"
                if named:
                    name = re.sub(r"[\x00-\x1f\x7f]", "", named.group(2)).strip()
                    name = re.sub(r"\s*\(ID:\s*[^)]{0,60}\)\s*$", "", name).strip()
                    detail["name"] = name[:120] if name else None
                if named_with_id:
                    detail["leaf_id"] = named_with_id.group(3)
        if match and self.worker_slots:
            video_index = int(match.group(1))
            if video_index not in self.active_workers:
                occupied = set(self.active_workers.values())
                slot_index = next(
                    (idx for idx in range(len(self.worker_slots)) if idx not in occupied), None
                )
                if slot_index is not None:
                    self.active_workers[video_index] = slot_index
                    self.worker_slots[slot_index] = {
                        "slot": slot_index + 1, "video_index": video_index,
                        "state": "preparing",
                    }
        match = WORKER_WATCHING.search(line)
        if match:
            detail = self._video_task(int(match.group(1)))
            if detail is not None:
                detail["state"] = "watching"
            slot_index = self.active_workers.get(int(match.group(1)))
            if slot_index is not None:
                self.worker_slots[slot_index]["state"] = "watching"
        match = WORKER_END.search(line)
        if match:
            video_index = int(match.group(1))
            detail = self._video_task(video_index)
            if detail is not None:
                detail["state"] = WORKER_RESULT[match.group(2)]
                skipped = WORKER_SKIPPED_RATE.search(line)
                if skipped:
                    rate = _number(skipped.group(2), 100)
                    if rate is not None:
                        detail["server_percent"] = rate
                        detail["server_source"] = "initial"

            slot_index = self.active_workers.pop(video_index, None)
            if slot_index is not None:
                self.worker_slots[slot_index]["state"] = WORKER_RESULT[match.group(2)]
        tagged = TAGGED_LOCAL.search(line)
        if tagged:
            index = int(tagged.group(1))
            detail = self._video_task(index)
            if detail is not None:
                position, duration, rate = (_number(x) for x in tagged.groups()[1:])
                if (position is not None and duration is not None and duration > 0
                        and rate is not None and rate <= 100 and position <= duration + 1):
                    detail["simulation_position"] = position
                    detail["simulation_duration"] = duration
                    detail["simulation_percent"] = rate
        tagged = TAGGED_SERVER.search(line)
        if tagged:
            index = int(tagged.group(1))
            detail = self._video_task(index)
            if detail is not None:
                source, percent_text, position_text = tagged.groups()[1:]
                rate, pos = _number(percent_text, 100), _number(position_text)
                if rate is not None and pos is not None:
                    detail["server_percent"] = rate
                    detail["server_position"] = pos
                    detail["server_source"] = source
        tagged = TAGGED_DURATION.search(line)
        if tagged:
            detail = self._video_task(int(tagged.group(1)))
            if detail is not None:
                duration = _number(tagged.group(2))
                if duration is not None and duration > 0:
                    detail["simulation_duration"] = duration
        if "开始批量浏览图文内容" in line:
            self.rich_summary = False
        if "图文批量浏览完成" in line:
            self.rich_summary = True
        if "开始批量观看视频" in line or "开始并发观看视频" in line:
            self.rich_summary = False
            self.video_summary = False
        if "批量观看完成" in line or "并发观看完成" in line:
            self.video_summary = True
        match = RICH_TOTAL.search(line)
        if match:
            result["rich_total"] = min(int(match.group(1)), 100_000)
        match = RICH_CURRENT.search(line)
        if match:
            result["rich_current"] = int(match.group(1))
            result["rich_total"] = min(int(match.group(2)), 100_000)
            result["rich_processed"] = max(result["rich_processed"], int(match.group(1)) - 1)
        match = RICH_RESULT.search(line)
        if match:
            result["rich_total"], result["rich_success"], result["rich_failed"] = (
                min(int(number), 100_000) for number in match.groups()
            )
            result["rich_processed"] = result["rich_success"] + result["rich_failed"]
        if self.rich_summary:
            for label, field in (("总图文数:", "rich_total"),
                                 ("成功浏览:", "rich_success")):
                match = re.search(re.escape(label) + r"\s*(\d+)\s*$", line)
                if match:
                    result[field] = min(int(match.group(1)), 100_000)
            if "失败:" in line:
                match = re.search(r"失败:\s*(\d+)\s*$", line)
                if match:
                    result["rich_failed"] = min(int(match.group(1)), 100_000)
            result["rich_processed"] = result["rich_success"] + result["rich_failed"]
        if "开始并发观看视频" in line:
            result["concurrent"] = True
        elif "开始批量观看视频" in line:
            result["concurrent"] = False

        if ("正在处理第" in line and "个视频" in line) or re.search(r"\[Worker-\d+\]\s*开始处理视频", line):
            result["server_percent"] = None
            result["server_position"] = None
            result["server_source"] = None
        if "开始模拟观看视频" in line:
            result["simulation_percent"] = None
            result["simulation_position"] = None
            result["simulation_duration"] = None

        match = SIMULATION.search(line)
        if match:
            position, duration, rate = (_number(v) for v in match.groups())
            if (position is not None and duration is not None and duration > 0
                    and rate is not None and rate <= 100 and position <= duration + 1):
                result["simulation_position"] = position
                result["simulation_duration"] = duration
                result["simulation_percent"] = rate

        match = SERVER.search(line)
        if match:
            label, rate_text, position_text = match.groups()
            rate, position = _number(rate_text, 100), _number(position_text)
            if rate is not None and position is not None:
                result["server_percent"] = rate
                result["server_position"] = position
                result["server_source"] = "final" if label == "最终进度" else "periodic"
        else:
            match = SERVER_INITIAL.search(line)
            if match:
                rate, position = _number(match.group(1), 100), _number(match.group(2))
                if rate is not None and position is not None:
                    result["server_percent"] = rate
                    result["server_position"] = position
                    result["server_source"] = "initial"

        match = BATCH_TOTAL.search(line) or BATCH_TEST.search(line)
        if match:
            result["total"] = min(int(match.group(1)), 100_000)
        match = BATCH_CURRENT.search(line)
        if match:
            result["current_index"] = int(match.group(1))
            result["total"] = min(int(match.group(2)), 100_000)
        match = BATCH_DONE.search(line)
        if match:
            result["processed"] = int(match.group(1))
            result["total"] = min(int(match.group(2)), 100_000)
            outcome = match.group(3)
            if outcome == "成功完成":
                result["success"] += 1
            elif outcome == "跳过已完成":
                result["skipped"] += 1
            elif outcome == "已停止":
                result["stopped"] += 1
            else:
                result["failed"] += 1
        elif result["concurrent"] is False:
            if "✅ 视频观看完成" in line:
                result["success"] += 1
            elif "❌ 视频观看失败" in line or "❌ 配置视频参数失败" in line:
                result["failed"] += 1
            elif "✅ 视频已完成 (" in line and "跳过" in line:
                result["skipped"] += 1
            elif "⏹ 已停止" in line:
                result["stopped"] += 1
            result["processed"] = (
                result["success"] + result["failed"] + result["skipped"] + result["stopped"]
            )

        match = BATCH_SUMMARY.search(line)
        if match:
            field = {
                "总视频数": "total", "成功观看": "success",
                "跳过（已完成）": "skipped", "失败": "failed",
                "手动停止": "stopped",
            }[match.group(1)]
            if match.group(1) != "失败" or self.video_summary:
                result[field] = min(int(match.group(2)), 100_000)

    def snapshot(self) -> dict:
        out = copy.deepcopy(self.result)
        slots = copy.deepcopy(self.worker_slots)
        tasks_copy = copy.deepcopy(self.tasks)
        if self.video_summary:
            out["processed"] = (out["success"] + out["skipped"]
                                + out["failed"] + out["stopped"])
        if out["total"] is not None:
            out["processed"] = min(out["processed"], out["total"])
        if self.video_summary:
            for video_index, slot_index in self.active_workers.items():
                if 0 <= slot_index < len(slots):
                    slots[slot_index]["state"] = "unknown"
                detail = tasks_copy.get(video_index)
                if detail is not None and detail["state"] in ("preparing", "watching"):
                    detail["state"] = "unknown"
        if out["concurrent"] is True:
            active_rows = [
                tasks_copy[idx] for idx in self.active_workers
                if idx in tasks_copy
            ]
            srv_vals = [r["server_percent"] for r in active_rows if r["server_percent"] is not None]
            sim_vals = [r["simulation_percent"] for r in active_rows if r["simulation_percent"] is not None]
            out["concurrent_server_percent"] = round(sum(srv_vals) / len(srv_vals), 2) if srv_vals else None
            out["concurrent_simulation_percent"] = round(sum(sim_vals) / len(sim_vals), 2) if sim_vals else None
        out["worker_slots"] = slots
        out["video_tasks"] = [tasks_copy[index] for index in sorted(tasks_copy)]
        return out


class _CachedReader:
    def __init__(self, ino: int) -> None:
        self.ino = ino
        self.offset = 0
        self.partial = b""
        self.parser = IncrementalLogParser()


def parse_original_log(text: str) -> dict:
    """Produce numeric-only UI data; never expose log lines or identifiers."""
    parser = IncrementalLogParser()
    for raw in text.splitlines():
        parser.feed_line(raw)
    return parser.snapshot()


_MAX_PARTIAL_LINE_BYTES = 64 * 1024


def read_session_progress(run_id: str) -> dict:
    if not isinstance(run_id, str) or RUN_ID.fullmatch(run_id) is None:
        raise ValueError("INVALID_REQUEST")
    base = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
    path = base / "StudyFlow" / "legacy-logs" / run_id / "刷课日志.log"
    try:
        st = path.stat()
    except OSError:
        return empty_progress()

    cache_key = str(path.resolve())
    with _CACHE_LOCK:
        cached = _READER_CACHE.get(cache_key)
        if cached is None or cached.ino != st.st_ino or st.st_size < cached.offset:
            cached = _CachedReader(st.st_ino)
            if len(_READER_CACHE) >= 32:
                _READER_CACHE.pop(next(iter(_READER_CACHE)))
            _READER_CACHE[cache_key] = cached
        try:
            with path.open("rb") as log:
                log.seek(cached.offset)
                while True:
                    chunk = log.read(_READ_CHUNK_BYTES)
                    if not chunk:
                        break
                    cached.offset += len(chunk)
                    buf = cached.partial + chunk
                    lines = buf.split(b"\n")
                    partial = lines.pop()
                    cached.partial = partial if len(partial) <= _MAX_PARTIAL_LINE_BYTES else b""
                    for raw_line in lines:
                        cached.parser.feed_line(raw_line.decode("utf-8", errors="replace"))
        except (OSError, ValueError):
            if cached.offset > 0:
                return cached.parser.snapshot()
            return empty_progress()
        # Flush trailing line without newline into a temporary view without losing offset
        if cached.partial:
            trailing = cached.partial.decode("utf-8", errors="replace")
            snap_parser = copy.deepcopy(cached.parser)
            snap_parser.feed_line(trailing)
            return snap_parser.snapshot()
        return cached.parser.snapshot()
