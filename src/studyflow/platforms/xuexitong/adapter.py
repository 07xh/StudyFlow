"""Real Xuexitong course, chapter and video task discovery.

The adapter returns no preview courses. Authentication stays in Windows
DPAPI session store; video tokens are kept inside the packaged Python process.
"""
from __future__ import annotations

import math
import re
import threading
from dataclasses import dataclass
from typing import Any
from urllib.parse import quote

import requests
from bs4 import BeautifulSoup

from studyflow.core.models import Course, Platform
from studyflow.core.platform_api import ConnectionInfo

from . import credentials
from .taskparse import (
    CATALOG_KINDS,
    extract_marg_payload,
    iter_attachments,
    iter_media_cards,
    normalize_card_fields,
)

COURSES_URL = "https://mooc2-ans.chaoxing.com/mooc2-ans/visit/courselistdata"
CHAPTERS_URL = "https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/studentcourse"
CARDS_URL = "https://mooc1.chaoxing.com/mooc-ans/knowledge/cards"
STATUS_URL = "https://mooc1.chaoxing.com/ananas/status/"


@dataclass(frozen=True)
class VideoTask:
    course_key: str
    chapter_id: str
    chapter: str
    title: str
    clazz_id: str
    course_id: str
    cpi: str
    job_id: str
    object_id: str
    other_info: str
    duration: int
    initial_seconds: int
    dtoken: str
    rt: float
    face_enc: str = ""
    att_duration: int = 0
    att_duration_enc: str = ""
    dtype: str = "Video"


def _session() -> requests.Session:
    cookies = credentials.load()
    if not cookies:
        raise RuntimeError("XUEXITONG_SESSION_MISSING")
    session = requests.Session()
    session.cookies.update(cookies)
    session.headers.update({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/json,*/*",
        "Referer": "https://mooc2-ans.chaoxing.com/mooc2-ans/visit/interaction",
    })
    return session


def _checked(response: requests.Response) -> str:
    if response.status_code != 200 or response.is_redirect:
        raise RuntimeError("XUEXITONG_RESPONSE_UNAVAILABLE")
    body = response.text
    # An HTML login page must never be mistaken for an authenticated empty course list.
    if "passport2.chaoxing.com" in body or "login.chaoxing.com" in body:
        raise RuntimeError("XUEXITONG_SESSION_EXPIRED")
    return body


def _course_ids(course_key: str) -> tuple[str, str, str]:
    if not isinstance(course_key, str) or not re.fullmatch(r"[0-9]{1,24}:[0-9]{1,24}:[0-9]{1,24}", course_key):
        raise ValueError("INVALID_XUEXITONG_COURSE")
    return tuple(course_key.split(":"))


def _embedded_marg(text: str) -> dict[str, Any] | None:
    """Decode a JSON object assigned to mArg without truncating nested braces.

    Delegates to the shared parser so chapter cards and video tasks use the
    exact same extraction rules (see taskparse.py).
    """
    return extract_marg_payload(text)


class XuexitongAdapter:
    def connection_info(self) -> ConnectionInfo:
        try:
            stored = credentials.load()
        except credentials.SessionStorageError:
            return ConnectionInfo(Platform.XUEXITONG, False, "本机登录凭据存储异常，请检查用户权限")
        if stored is None:
            return ConnectionInfo(Platform.XUEXITONG, False, "未导入学习通登录会话")
        try:
            self._course_html()
            return ConnectionInfo(Platform.XUEXITONG, True, "学习通课程接口已响应")
        except Exception:
            return ConnectionInfo(Platform.XUEXITONG, False, "会话失效或课程接口不可用")

    def _course_html(self) -> str:
        with _session() as session:
            response = session.post(COURSES_URL, data={
                "courseType": 1, "courseFolderId": 0, "query": "", "superstarClass": 0,
            }, timeout=(5, 12), allow_redirects=False)
            return _checked(response)

    @staticmethod
    def _parse_courses(html: str, seen: set[str]) -> list[Course]:
        """Parse only server-returned courses; deduplicate across folders."""
        soup = BeautifulSoup(html, "html.parser")
        courses: list[Course] = []
        for item in soup.select("div.course"):
            if item.select_one("a.not-open-tip,div.not-open-tip"):
                continue
            course_id = item.select_one("input.courseId")
            clazz_id = item.select_one("input.clazzId")
            course_name = item.select_one("span.course-name")
            link = item.select_one("a[href]")
            if not all((course_id, clazz_id, course_name, link)):
                continue
            cpi_match = re.search(r"(?:[?&])cpi=([0-9]+)(?:&|$)", link.get("href", ""))
            if not cpi_match:
                continue
            cid = course_id.get("value", "")
            clazz = clazz_id.get("value", "")
            cpi = cpi_match.group(1)
            key = f"{cid}:{clazz}:{cpi}"
            try:
                _course_ids(key)
            except ValueError:
                continue
            title = (course_name.get("title") or course_name.get_text(strip=True) or "").strip()[:200]
            if not title or key in seen:
                continue
            seen.add(key)
            courses.append(Course(platform=Platform.XUEXITONG, course_id=key, title=title))
        return courses

    def list_courses(self) -> list[Course]:
        """Include course-folder contents, not only the default root listing.

        A failed folder read is reported as an error instead of presenting an
        incomplete root-only list as a successful full course synchronization.
        """
        html = self._course_html()
        seen: set[str] = set()
        courses = self._parse_courses(html, seen)
        soup = BeautifulSoup(html, "html.parser")
        folder_ids: list[str] = []
        for item in soup.select("ul.file-list > li[fileid]"):
            folder_id = str(item.get("fileid", "")).strip()
            if (folder_id.isascii() and folder_id.isdecimal()
                    and 1 <= len(folder_id) <= 24 and folder_id not in folder_ids):
                folder_ids.append(folder_id)
        if len(folder_ids) > 50:
            raise RuntimeError("XUEXITONG_TOO_MANY_FOLDERS")
        if folder_ids:
            with _session() as session:
                for folder_id in folder_ids:
                    response = session.post(
                        COURSES_URL,
                        data={"courseType": 1, "courseFolderId": folder_id,
                              "query": "", "superstarClass": 0},
                        timeout=(5, 12), allow_redirects=False,
                    )
                    courses.extend(self._parse_courses(_checked(response), seen))
        return courses

    def list_chapters(self, course_key: str, *, session: requests.Session | None = None) -> list[dict[str, Any]]:
        return self.read_course_catalog(course_key, session=session, include_progress=False)["chapters"]

    def read_course_catalog(self, course_key: str, *, session: requests.Session | None = None,
                            include_progress: bool = True) -> dict[str, Any]:
        course_id, clazz_id, cpi = _course_ids(course_key)
        owned = session is None
        session = session or _session()
        try:
            response = session.get(CHAPTERS_URL, params={"courseid": course_id, "clazzid": clazz_id, "cpi": cpi, "ut": "s"}, timeout=(5, 14), allow_redirects=False)
            html = _checked(response)
            soup = BeautifulSoup(html, "html.parser")
            result = []
            seen = set()
            group_titles = {}
            for unit in soup.select("div.chapter_unit"):
                for heading in unit.select("h2, h3, h4, .chapter_title, .chapter-title"):
                    if heading.find_parent("li") or heading.find_parent("div", class_="chapter_unit") is not unit:
                        continue
                    label = heading.get_text(" ", strip=True)
                    if label:
                        group_titles[id(unit)] = label[:180]
                        break
            for item in soup.select("div.chapter_unit li"):
                node = item.select_one("div[id^=cur]")
                title_node = item.select_one("a.clicktitle")
                chapter_id = (node.get("id") or "")[3:] if node else ""
                if not chapter_id.isdigit() or chapter_id in seen:
                    continue
                seen.add(chapter_id)
                status = item.get_text(" ", strip=True)
                # Catalog only: lack of a status marker does not mean unfinished.
                # Ignore the chapter title; words in a title are not status evidence.
                outside_title = lambda el: title_node is None or (
                    el is not title_node and not any(parent is title_node for parent in el.parents)
                )
                markers = {str(node).strip() for node in item.strings
                           if node.parent is not None and outside_title(node.parent)}
                for el in item.find_all(True):
                    if outside_title(el):
                        markers.update(str(el.get(key, "")).strip() for key in ("title", "aria-label"))
                locked_marker = bool(markers & {"未解锁", "章节未解锁"})
                marked_done = bool(markers & {"已完成", "任务点已完成", "章节已完成"})
                marked_pending = bool(markers & {"未完成", "任务点未完成", "章节未完成", "待学习", "未学习", "待完成"}) or any(
                    any(token in marker for token in ("未完成", "待完成", "待学习", "未学习"))
                    for marker in markers
                )
                if not marked_pending:
                    # Chaoxing catalog renders remaining unfinished task counts via
                    # input.jobUnfinishCount or orange count badges (catalog_points_er / orangeNew / orange).
                    for el in item.find_all(True):
                        if not outside_title(el):
                            continue
                        classes = set(el.get("class") or ())
                        if el.name == "input" and ("jobUnfinishCount" in classes or el.get("name") == "jobUnfinishCount"):
                            val = str(el.get("value", "")).strip()
                            if val.isdigit() and int(val) > 0:
                                marked_pending = True
                                break
                        if classes & {"catalog_points_er", "orangeNew", "orange", "catalog_sbar_unfinish"}:
                            txt = el.get_text("", strip=True)
                            if txt.isdigit() and int(txt) > 0:
                                marked_pending = True
                                break
                completion_status = (
                    marked_done if not locked_marker and marked_done != marked_pending else None
                )
                result.append({
                    "id": chapter_id, "title": (title_node.get_text(" ", strip=True) if title_node else f"章节 {len(result) + 1}")[:180],
                    "completed": "已完成" in status, "locked": "解锁" in status and "未解锁" in status,
                    "completion_status": completion_status,
                    **({"group": group} if (group := group_titles.get(id(
                        item.find_parent("div", class_="chapter_unit")
                    ))) else {}),
                })
            progress = None
            if include_progress:
                # Read only the labeled counter in the official chapter header.
                matches = [
                    match
                    for header in soup.select(".chapter_head .xs_head_name")
                    for match in re.finditer(
                        r"已完成任务点\s*[:：]\s*([0-9]{1,6})\s*[/／]\s*([0-9]{1,6})(?=\s|$)",
                        header.get_text(" ", strip=True),
                    )
                ]
                if len(matches) == 1:
                    completed, total = map(int, matches[0].groups())
                    if 0 <= completed <= total and total > 0:
                        progress = {"completed": completed, "total": total}
            return {"chapters": result, "progress": progress}
        finally:
            if owned:
                session.close()

    def list_chapter_tasks(self, course_key: str, chapter_id: str) -> list[dict[str, Any]]:
        """Read one real chapter's task cards without requesting media tokens.

        This is a bounded, course-scoped metadata operation. It neither
        starts playback nor sends learning-progress reports.
        """
        course_id, clazz_id, cpi = _course_ids(course_key)
        if not isinstance(chapter_id, str) or not re.fullmatch(r"[0-9]{1,24}", chapter_id):
            raise ValueError("INVALID_XUEXITONG_CHAPTER")
        with _session() as session:
            chapters = self.list_chapters(course_key, session=session)
            target = next((item for item in chapters if item["id"] == chapter_id), None)
            if target is None:
                raise LookupError("XUEXITONG_CHAPTER_NOT_FOUND")
            if target["locked"]:
                return []
            result: list[dict[str, Any]] = []
            seen: set[str] = set()
            for card_num in range(7):
                response = session.get(
                    CARDS_URL,
                    params={
                        "clazzid": clazz_id, "courseid": course_id, "knowledgeid": chapter_id,
                        "ut": "s", "cpi": cpi, "v": "2025-0424-1038-3",
                        "mooc2": 1, "num": card_num,
                    },
                    timeout=(5, 12), allow_redirects=False,
                )
                if response.status_code != 200 or response.is_redirect:
                    raise RuntimeError("XUEXITONG_CARDS_UNAVAILABLE")
                data = _embedded_marg(_checked(response))
                if not data:
                    continue
                # Shared decoder also handles mArg.defaults / mArg.data cards.
                for index, card in enumerate(iter_attachments(data)):
                    normalized = normalize_card_fields(card)
                    kind = normalized["type"]
                    if kind not in CATALOG_KINDS:
                        continue
                    prop = card.get("property")
                    if not isinstance(prop, dict):
                        prop = {}
                    # Preserve large server IDs as strings; never convert them to JS numbers.
                    identifier = (normalized["job_id"] or
                                  str(prop.get("_jobid") or prop.get("mid") or
                                      normalized["object_id"] or f"{card_num}-{index}"))[:160]
                    key = kind + ":" + identifier
                    if key in seen:
                        continue
                    seen.add(key)
                    result.append({
                        "id": key,
                        "type": kind,
                        "title": normalized["title"],
                        "chapter_id": chapter_id,
                        "completed": normalized["completed"],
                    })
            return result

    def list_video_tasks(
        self, course_key: str, *, skip_completed: bool = True,
        cancel_event: threading.Event | None = None,
    ) -> list[VideoTask]:
        def check_cancelled() -> None:
            if cancel_event is not None and cancel_event.is_set():
                raise RuntimeError("XUEXITONG_DISCOVERY_CANCELLED")

        check_cancelled()
        course_id, clazz_id, cpi = _course_ids(course_key)
        session = _session()
        try:
            chapters = self.list_chapters(course_key, session=session)
            check_cancelled()
            fid = session.cookies.get("fid", "1024")
            results: list[VideoTask] = []
            seen_media: set[tuple[str, str, str]] = set()
            media_count = 0
            status_failures = 0
            status_failure_codes: set[str] = set()
            for chapter in chapters:
                check_cancelled()
                if chapter["locked"] or (skip_completed and chapter["completed"]):
                    continue
                for card_num in range(7):
                    check_cancelled()
                    response = session.get(CARDS_URL, params={
                        "clazzid": clazz_id, "courseid": course_id, "knowledgeid": chapter["id"],
                        "ut": "s", "cpi": cpi, "v": "2025-0424-1038-3", "mooc2": 1, "num": card_num,
                    }, timeout=(5, 12), allow_redirects=False)
                    check_cancelled()
                    if response.status_code != 200 or response.is_redirect:
                        raise RuntimeError("XUEXITONG_CARDS_UNAVAILABLE")
                    # 与 list_chapter_tasks 共用平衡括号解析器，避免浅正则
                    # 在嵌套 JSON / 字符串内 '}' 处截断导致真实任务被漏掉。
                    payload = extract_marg_payload(response.text)
                    if not payload:
                        continue
                    for card in iter_media_cards(payload):
                        check_cancelled()
                        # 视频 / 音频共用 /ananas/status 取 dtoken 与 duration；
                        # dtype 随任务卡下传，发包时按目标自身类型选择 headers。
                        dtype = "Audio" if card["type"] == "audio" else "Video"
                        object_id = card["object_id"]
                        job_id = card["job_id"]
                        identity = (chapter["id"], object_id, job_id)
                        if identity in seen_media:
                            continue
                        seen_media.add(identity)
                        media_count += 1
                        video_response = session.get(STATUS_URL + quote(object_id, safe=""),
                            params={"k": fid, "flag": "normal"}, timeout=(5, 12), allow_redirects=False)
                        check_cancelled()
                        status_code = int(getattr(video_response, "status_code", 0) or 0)
                        if status_code != 200 or video_response.is_redirect:
                            status_failures += 1
                            if status_code == 429:
                                status_failure_codes.add("XUEXITONG_RATE_LIMITED")
                            elif status_code in (401, 403) or video_response.is_redirect:
                                status_failure_codes.add("XUEXITONG_SESSION_REJECTED")
                            continue
                        try:
                            info = video_response.json()
                        except (ValueError, TypeError, AttributeError):
                            status_failures += 1
                            continue
                        if not isinstance(info, dict) or info.get("status") != "success":
                            status_failures += 1
                            continue
                        dtoken = info.get("dtoken")
                        duration = info.get("duration")
                        try:
                            valid_duration = (
                                not isinstance(duration, bool)
                                and isinstance(duration, (int, float))
                                and math.isfinite(float(duration))
                                and float(duration) > 0
                            )
                        except (TypeError, ValueError, OverflowError):
                            valid_duration = False
                        if not isinstance(dtoken, str) or not dtoken or not valid_duration:
                            status_failures += 1
                            continue
                        results.append(VideoTask(
                            course_key=course_key, chapter_id=chapter["id"], chapter=chapter["title"],
                            title=card["title"] or chapter["title"],
                            clazz_id=clazz_id, course_id=course_id, cpi=cpi,
                            job_id=job_id, object_id=object_id,
                            other_info=card["other_info"],
                            duration=int(duration),
                            initial_seconds=min(int(duration), card["play_time_ms"] // 1000),
                            dtoken=dtoken, rt=card["rt"],
                            face_enc=card["face_enc"],
                            att_duration=card.get("att_duration", 0),
                            att_duration_enc=card["att_duration_enc"],
                            dtype=dtype,
                        ))
                        # Same resource can appear in several card pages. Queue each
                        # course/chapter/object/job identity only once.
            if media_count and not results and status_failures >= media_count:
                if "XUEXITONG_RATE_LIMITED" in status_failure_codes:
                    raise RuntimeError("XUEXITONG_RATE_LIMITED")
                if "XUEXITONG_SESSION_REJECTED" in status_failure_codes:
                    raise RuntimeError("XUEXITONG_SESSION_REJECTED")
                raise RuntimeError("XUEXITONG_VIDEO_STATUS_UNAVAILABLE")
            return results
        finally:
            session.close()
