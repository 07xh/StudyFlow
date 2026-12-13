"""Offline regression tests: only representative source snippets, never mock courses in production."""
from __future__ import annotations

import json

import pytest

from studyflow.core.models import Platform
from studyflow.platforms.xuexitong import adapter, credentials, settings
from studyflow.services import bridge


class Response:
    status_code = 200
    is_redirect = False

    def __init__(self, body: str):
        self.text = body


class Session:
    def __init__(self, chapter_html: str, card_html: str):
        self.chapter_html = chapter_html
        self.card_html = card_html
        self.calls = []
        self.closed = False

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        self.closed = True

    def get(self, url, *, params, **_kwargs):
        self.calls.append((url, dict(params)))
        if url == adapter.CHAPTERS_URL:
            return Response(self.chapter_html)
        if url == adapter.CARDS_URL:
            return Response(self.card_html if params["num"] == 0 else 'mArg={"attachments":[]};')
        raise AssertionError("Unexpected request")


CHAPTER_HTML = (
    '<div class="chapter_unit"><li>'
    '<div id="cur42"><a class="clicktitle">第一节</a></div>'
    '</li></div>'
)


def test_cookie_validation_does_not_expose_values():
    assert credentials.parse_cookie_header("_uid=123; fid=456") == {"_uid": "123", "fid": "456"}
    with pytest.raises(ValueError):
        credentials.parse_cookie_header("SESSION=unidentified")
    with pytest.raises(ValueError):
        credentials.parse_cookie_header("_uid=123\r\nx: bad")


def test_windows_logout_does_not_revive_environment_cookie(monkeypatch, tmp_path):
    import sys
    from types import SimpleNamespace

    saved = {(credentials.SERVICE, credentials.ACCOUNT): "_uid=123; fid=42"}

    def get_password(service, account):
        return saved.get((service, account))

    def delete_password(service, account):
        saved.pop((service, account), None)

    fake_keyring = SimpleNamespace(
        get_password=get_password,
        delete_password=delete_password,
        errors=SimpleNamespace(PasswordDeleteError=KeyError),
    )
    monkeypatch.setitem(sys.modules, "keyring", fake_keyring)
    from studyflow.services import session_storage
    monkeypatch.setattr(session_storage, "crypt", lambda data, protect: data)
    monkeypatch.setattr(credentials, "_store", lambda: session_storage.SessionStore("xuexitong", credentials.SERVICE, credentials.ACCOUNT, tmp_path))
    monkeypatch.setattr(credentials, "os", SimpleNamespace(
        name="nt", environ={"STUDYFLOW_XUEXITONG_COOKIE": "_uid=999; fid=99"},
    ))
    assert credentials.load() == {"_uid": "123", "fid": "42"}
    credentials.clear()
    assert credentials.load() is None, "logging out must not re-import stale env credentials"


def test_course_reading_uses_real_html_and_not_placeholder(monkeypatch):
    page = (
        '<div class="course" id="course1" info="some" roleid="1">'
        '<input class="courseId" value="9"/>'
        '<input class="clazzId" value="8"/>'
        '<span class="course-name" title="电路基础"></span>'
        '<a href="/course?cpi=7&abc=1">进入课程</a>'
        '</div>'
    )
    client = adapter.XuexitongAdapter()
    monkeypatch.setattr(client, "_course_html", lambda: page)
    courses = client.list_courses()
    assert len(courses) == 1
    assert courses[0].course_id == "9:8:7"
    assert courses[0].platform == Platform.XUEXITONG
    assert courses[0].title == "电路基础"
    assert courses[0].progress_percent is None
    monkeypatch.setattr(client, "_course_html", lambda: "")
    assert client.list_courses() == []


def test_nested_marg_object_can_contain_quoted_brace():
    payload = {"attachments": [
        {"type": "video", "jobid": "12", "isPassed": False,
         "property": {"name": '视频含 "引号" } 与花括号'}}
    ], "defaults": {"time": 60}}
    page = "var mArg=" + json.dumps(payload, ensure_ascii=False) + ";"
    assert adapter._embedded_marg(page) == payload
    assert adapter._embedded_marg("var nothing = {};") is None


def test_chapter_tasks_are_scoped_and_hide_credentials(monkeypatch):
    payload = {"attachments": [
        {"type": "video", "jobid": "12", "isPassed": False,
         "property": {"name": "视频学习"}},
        {"type": "document", "jobid": "13", "isPassed": True,
         "property": {"name": "课件"}},
        {"type": "workid", "jobid": "14", "isPassed": False,
         "property": {"name": "章节测验"}},
    ]}
    fake = Session(CHAPTER_HTML, "mArg=" + json.dumps(payload, ensure_ascii=False) + ";")
    monkeypatch.setattr(adapter, "_session", lambda: fake)
    result = adapter.XuexitongAdapter().list_chapter_tasks("9:8:7", "42")
    assert [item["type"] for item in result] == ["video", "document", "workid"]
    assert result[1]["completed"] is True
    assert not any("cookie" in str(item).lower() or "dtoken" in str(item).lower() for item in result)
    assert sum(url == adapter.CARDS_URL for url, _ in fake.calls) == 7
    assert fake.closed


def test_missing_completion_flag_remains_unknown(monkeypatch):
    payload = {"attachments": [
        {"type": "read", "jobid": "21", "property": {"name": "阅读材料"}},
        {"type": "video", "jobid": "22", "isPassed": False,
         "property": {"name": "未完成视频"}},
    ]}
    fake = Session(CHAPTER_HTML, "mArg=" + json.dumps(payload, ensure_ascii=False) + ";")
    monkeypatch.setattr(adapter, "_session", lambda: fake)
    result = adapter.XuexitongAdapter().list_chapter_tasks("9:8:7", "42")
    assert [item["completed"] for item in result] == [None, False]



@pytest.mark.parametrize("module,kind", [
    ("insertvideo", "video"),
    ("insertaudio", "audio"),
    ("insertdoc", "document"),
    ("insertbook", "read"),
    ("insertflash", "flash"),
    ("work", "workid"),
])
def test_ocs_resource_module_aliases_are_read_only_metadata(module, kind):
    from studyflow.platforms.xuexitong.taskparse import normalize_card_fields

    card = {
        "type": "attachment",
        "property": {"module": module, "_jobid": "90071992547409935",
                     "name": "资源名称"},
    }
    normalized = normalize_card_fields(card)
    assert normalized["type"] == kind
    assert normalized["completed"] is None
    assert normalized["passed"] is False
    # Resource discovery must never manufacture a completion flag.
    card["isPassed"] = False
    assert normalize_card_fields(card)["completed"] is False
    card["property"]["isPassed"] = True
    assert normalize_card_fields(card)["completed"] is False


def test_chapter_tasks_read_nested_modules_preserve_identity_and_status(monkeypatch):
    large_id = "90071992547409935"
    document = {
        "type": "attachment",
        "property": {"module": "insertdoc", "_jobid": large_id,
                     "name": "PPT 课件", "isPassed": True},
    }
    payload = {
        "attachments": [document],
        "defaults": {"attachments": [
            dict(document),
            {"type": "attachment", "property": {
                "module": "insertflash", "mid": "flash-1", "name": "交互课件",
            }},
            {"property": {"module": "work", "_jobid": "quiz-4",
                          "name": "章节练习", "isPassed": False}},
        ]},
    }
    fake = Session(CHAPTER_HTML, "mArg=" + json.dumps(payload, ensure_ascii=False) + ";")
    monkeypatch.setattr(adapter, "_session", lambda: fake)
    tasks = adapter.XuexitongAdapter().list_chapter_tasks("9:8:7", "42")
    assert [(task["type"], task["id"], task["completed"]) for task in tasks] == [
        ("document", "document:" + large_id, True),
        ("flash", "flash:flash-1", None),
        ("workid", "workid:quiz-4", False),
    ]
    assert len({task["id"] for task in tasks}) == len(tasks)
    assert all(task["chapter_id"] == "42" for task in tasks)
    assert not any("cookie" in str(task).lower() for task in tasks)


def test_video_discovery_dedupes_same_chapter_resource_before_status_request(monkeypatch):
    media = {
        "type": "video", "jobid": "job-1", "objectId": "object-1",
        "otherInfo": "nodeId_1-rt_1", "playTime": 0, "isPassed": False,
        "property": {"name": "学习视频"},
    }
    payload = {"attachments": [media, dict(media)]}

    class StatusResponse(Response):
        def json(self):
            return {"status": "success", "dtoken": "private-token", "duration": 120}

    class MediaSession(Session):
        cookies = {"fid": "1024"}

        def __init__(self):
            super().__init__(CHAPTER_HTML, "mArg=" + json.dumps(payload) + ";")
            self.status_calls = 0

        def get(self, url, *, params, **kwargs):
            if url.startswith(adapter.STATUS_URL):
                self.status_calls += 1
                return StatusResponse("")
            return super().get(url, params=params, **kwargs)

        def close(self):
            self.closed = True

    fake = MediaSession()
    monkeypatch.setattr(adapter, "_session", lambda: fake)
    targets = adapter.XuexitongAdapter().list_video_tasks("9:8:7")
    assert len(targets) == 1
    assert targets[0].chapter_id == "42"
    assert targets[0].job_id == "job-1"
    assert fake.status_calls == 1
    assert fake.closed


def test_video_discovery_honours_skip_completed_setting(monkeypatch):
    media = {
        "type": "video", "jobid": "job-completed", "objectId": "object-completed",
        "otherInfo": "nodeId_1-rt_1", "property": {"name": "已完成章节视频"},
    }
    payload = {"attachments": [media]}

    class StatusResponse(Response):
        def json(self):
            return {"status": "success", "dtoken": "private-token", "duration": 120}

    class MediaSession(Session):
        cookies = {"fid": "1024"}

        def __init__(self):
            super().__init__(CHAPTER_HTML, "mArg=" + json.dumps(payload) + ";")
            self.status_calls = 0

        def get(self, url, *, params, **kwargs):
            if url == adapter.STATUS_URL + "object-completed":
                self.status_calls += 1
                return StatusResponse("")
            return super().get(url, params=params, **kwargs)

        def close(self):
            self.closed = True

    sessions = []

    def make_session():
        session = MediaSession()
        sessions.append(session)
        return session

    monkeypatch.setattr(adapter, "_session", make_session)
    monkeypatch.setattr(
        adapter.XuexitongAdapter, "list_chapters",
        lambda self, course_key, session=None: [
            {"id": "42", "title": "已完成章节", "completed": True, "locked": False}
        ],
    )
    worker = adapter.XuexitongAdapter()
    assert worker.list_video_tasks("9:8:7") == []
    assert sessions[-1].status_calls == 0

    targets = worker.list_video_tasks("9:8:7", skip_completed=False)
    assert len(targets) == 1
    assert targets[0].object_id == "object-completed"
    assert sessions[-1].status_calls == 1
    assert all(session.closed for session in sessions)


def test_video_discovery_honours_skip_completed_setting(monkeypatch):
    media = {
        "type": "video", "jobid": "job-completed", "objectId": "object-completed",
        "otherInfo": "nodeId_1-rt_1", "property": {"name": "已完成章节视频"},
    }
    payload = {"attachments": [media]}

    class StatusResponse(Response):
        def json(self):
            return {"status": "success", "dtoken": "private-token", "duration": 120}

    class MediaSession(Session):
        cookies = {"fid": "1024"}

        def __init__(self):
            super().__init__(CHAPTER_HTML, "mArg=" + json.dumps(payload) + ";")
            self.status_calls = 0

        def get(self, url, *, params, **kwargs):
            if url == adapter.STATUS_URL + "object-completed":
                self.status_calls += 1
                return StatusResponse("")
            return super().get(url, params=params, **kwargs)

        def close(self):
            self.closed = True

    sessions = []

    def make_session():
        session = MediaSession()
        sessions.append(session)
        return session

    monkeypatch.setattr(adapter, "_session", make_session)
    monkeypatch.setattr(
        adapter.XuexitongAdapter, "list_chapters",
        lambda self, course_key, session=None: [
            {"id": "42", "title": "已完成章节", "completed": True, "locked": False}
        ],
    )
    worker = adapter.XuexitongAdapter()
    assert worker.list_video_tasks("9:8:7") == []
    assert sessions[-1].status_calls == 0

    targets = worker.list_video_tasks("9:8:7", skip_completed=False)
    assert len(targets) == 1
    assert targets[0].object_id == "object-completed"
    assert sessions[-1].status_calls == 1
    assert all(session.closed for session in sessions)


def test_video_discovery_can_cancel_before_opening_session(monkeypatch):
    from threading import Event

    cancelled = Event()
    cancelled.set()
    monkeypatch.setattr(adapter, "_session", lambda: pytest.fail("session should not be opened"))
    with pytest.raises(RuntimeError, match="XUEXITONG_DISCOVERY_CANCELLED"):
        adapter.XuexitongAdapter().list_video_tasks("9:8:7", cancel_event=cancelled)


def test_rejects_chapter_not_in_course(monkeypatch):
    fake = Session(CHAPTER_HTML, "")
    monkeypatch.setattr(adapter, "_session", lambda: fake)
    with pytest.raises(LookupError):
        adapter.XuexitongAdapter().list_chapter_tasks("9:8:7", "999")
    assert all(url != adapter.CARDS_URL for url, _ in fake.calls)


def test_xuexitong_settings_persist_and_validate(tmp_path, monkeypatch):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    desired = {
        "playback_speed": 1.5, "concurrency": 2,
        "skip_completed": True, "verify_after_run": False,
    }
    assert settings.save(desired) == desired
    assert settings.read() == desired
    with pytest.raises(ValueError):
        settings.save({**desired, "concurrency": True})
    with pytest.raises(ValueError):
        settings.save({**desired, "playback_speed": 99})
    assert settings.read() == desired


def test_bridge_routes_new_platform_calls_without_heartbeat(monkeypatch):
    class Stub:
        def list_chapter_tasks(self, course_key, chapter_id):
            assert (course_key, chapter_id) == ("9:8:7", "42")
            return [{"type": "document", "id": "document:1", "title": "课件",
                     "chapter_id": "42", "completed": False}]
    monkeypatch.setitem(bridge.ADAPTERS, "xuexitong", Stub())
    reply = bridge.dispatch({
        "id": "x1", "version": 1,
        "operation": "xuexitong.chapter.tasks",
        "course_id": "9:8:7", "chapter_id": "42",
    })
    assert reply["ok"] is True
    assert reply["data"][0]["type"] == "document"
    bad = bridge.dispatch({
        "id": "x2", "version": 1,
        "operation": "xuexitong.chapter.tasks",
        "course_id": "invalid", "chapter_id": "42",
    })
    assert bad["ok"] is False


def test_bridge_settings_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    saved = bridge.dispatch({
        "id": "x3", "version": 1, "operation": "xuexitong.settings.save",
        "settings": {"playback_speed": 1.25, "concurrency": 3,
                     "skip_completed": True, "verify_after_run": True}
    })
    assert saved["ok"]
    assert bridge.dispatch({
        "id": "x4", "version": 1,
        "operation": "xuexitong.settings.get",
    })["data"]["concurrency"] == 3


def _course_card(course_id: int, clazz_id: int, cpi: int, title: str) -> str:
    return (
        '<div class="course">'
        f'<input class="courseId" value="{course_id}"/>'
        f'<input class="clazzId" value="{clazz_id}"/>'
        f'<span class="course-name" title="{title}"></span>'
        f'<a href="/course?cpi={cpi}">课程</a>'
        '</div>'
    )


def test_course_sync_includes_real_folder_courses_and_deduplicates(monkeypatch):
    root = (
        _course_card(11, 21, 31, "公共英语")
        + '<ul class="file-list"><li fileid="10"></li>'
        + '<li fileid="20"></li><li fileid="10"></li></ul>'
    )
    pages = {
        "10": _course_card(11, 21, 31, "公共英语")
              + _course_card(12, 22, 32, "工程制图"),
        "20": _course_card(13, 23, 33, "高等数学"),
    }

    class FolderSession:
        def __init__(self):
            self.visited = []
            self.closed = False

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            self.closed = True

        def post(self, url, *, data, timeout, allow_redirects):
            assert url == adapter.COURSES_URL
            assert timeout == (5, 12)
            assert allow_redirects is False
            assert data["query"] == ""
            folder = str(data["courseFolderId"])
            self.visited.append(folder)
            return Response(pages[folder])

    fake = FolderSession()
    client = adapter.XuexitongAdapter()
    monkeypatch.setattr(client, "_course_html", lambda: root)
    monkeypatch.setattr(adapter, "_session", lambda: fake)
    courses = client.list_courses()
    assert [item.title for item in courses] == ["公共英语", "工程制图", "高等数学"]
    assert [item.course_id for item in courses] == ["11:21:31", "12:22:32", "13:23:33"]
    assert all(item.progress_percent is None for item in courses)
    assert fake.visited == ["10", "20"]
    assert fake.closed


def test_folder_sync_error_must_not_claim_complete_course_listing(monkeypatch):
    root = _course_card(11, 21, 31, "公共英语") + '<ul class="file-list"><li fileid="10"></li></ul>'

    class FailingSession:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def post(self, url, *, data, timeout, allow_redirects):
            result = Response("拒绝访问")
            result.status_code = 403
            return result

    client = adapter.XuexitongAdapter()
    monkeypatch.setattr(client, "_course_html", lambda: root)
    monkeypatch.setattr(adapter, "_session", FailingSession)
    with pytest.raises(RuntimeError, match="XUEXITONG_RESPONSE_UNAVAILABLE"):
        client.list_courses()


def test_chapter_catalog_distinguishes_unknown_task_marker_from_explicit_incomplete():
    chapter_html = '<div class="chapter_unit"><ul>' + ''.join(
        '<li><div id="cur{}"><a class="clicktitle">{}</a>{}</div></li>'.format(i, title, marker)
        for i, title, marker in [
            (1, "第一节", '<span title="任务点未完成">1</span>'),
            (2, "第二节", '<span aria-label="已完成"></span>'),
            (3, "第三节", ''),
            (4, "随堂测验：未完成的作品", ''),
            (5, "第五节", '<span>未解锁</span>'),
            (6, "冲突", '<span title="未完成">已完成</span>'),
        ]
    ) + '</ul></div>'
    rows = adapter.XuexitongAdapter().list_chapters("9:8:7", session=Session(chapter_html, ""))
    assert [row["completion_status"] for row in rows] == [False, True, None, None, None, None]
    assert rows[4]["locked"]

    chaoxing_real_html = '<div class="chapter_unit"><ul>' + ''.join(
        '<li><div id="cur{}"><a class="clicktitle">{}</a>{}</div></li>'.format(i, title, marker)
        for i, title, marker in [
            (11, "1.1 制图标准", '<span class="catalog_points_er">2</span>'),
            (12, "1.2 投影法", '<input class="jobUnfinishCount" type="hidden" value="1">'),
            (13, "1.3 视图", '<span title="还有3个任务点未完成">3</span>'),
            (14, "1.4 已学完", '<span class="catalog_points_yi">已完成</span>'),
            (15, "1.5 零未完成无标记", '<input class="jobUnfinishCount" type="hidden" value="0">'),
        ]
    ) + '</ul></div>'
    real_rows = adapter.XuexitongAdapter().list_chapters("9:8:7", session=Session(chaoxing_real_html, ""))
    assert [row["completion_status"] for row in real_rows] == [False, False, False, True, None]


def test_chapter_catalog_carries_only_page_provided_unit_titles():
    html = (
        '<div class="chapter_unit"><h3>制图标准与规范</h3><ul>'
        '<li><div id="cur42"><a class="clicktitle">绪论</a></div></li></ul></div>'
        '<div class="chapter_unit"><ul><li><div id="cur43">'
        '<a class="clicktitle">投影</a></div></li></ul></div>'
    )
    rows = adapter.XuexitongAdapter().list_chapters("9:8:7", session=Session(html, ""))
    assert rows[0]["group"] == "制图标准与规范"
    assert "group" not in rows[1]


def test_course_task_point_totals_use_named_header_and_one_read():
    html = (
        '<article>已完成任务点: 90/99</article>'
        '<div class="chapter_head clearfix"><h2 class="xs_head_name fl">'
        '已完成任务点: <span>34</span>/96<div class="catalog_jindu"></div>'
        '</h2></div>' + CHAPTER_HTML
    )
    session = Session(html, "")
    result = adapter.XuexitongAdapter().read_course_catalog("9:8:7", session=session)
    assert result["progress"] == {"completed": 34, "total": 96}
    assert result["chapters"][0]["id"] == "42"
    assert len(session.calls) == 1


@pytest.mark.parametrize("sample, expected", [
    ("已完成任务点: 0/96", {"completed": 0, "total": 96}),
    ("已完成任务点: 96/34", None),
    ("已完成任务点: 0/0", None),
    ("未读到任务点: 34/96", None),
    ("已完成任务点: 34/96 已完成任务点: 35/96", None),
])
def test_invalid_or_missing_official_summary_is_never_inferred(sample, expected):
    html = '<div class="chapter_head"><h2 class="xs_head_name">'+sample+'</h2></div>'
    assert adapter.XuexitongAdapter().read_course_catalog("9:8:7", session=Session(html, ""))["progress"] == expected


def test_chapter_progress_envelope_is_opt_in_and_boolean_strict(monkeypatch):
    import types

    chapters = [{"id": "42", "title": "第一节", "completed": False, "locked": False}]
    progress = {"completed": 34, "total": 96}
    monkeypatch.setitem(bridge.ADAPTERS, "xuexitong", types.SimpleNamespace(
        list_chapters=lambda _key: chapters,
        read_course_catalog=lambda _key: {"chapters": chapters, "progress": progress},
    ))
    base = {"id": "catalog", "version": 1, "operation": "xuexitong.chapters.list", "course_id": "9:8:7"}
    assert bridge.dispatch(base)["data"] == chapters
    assert bridge.dispatch({**base, "include_progress": True})["data"]["progress"] == progress
    assert bridge.dispatch({**base, "include_progress": "true"})["error"] == "INVALID_REQUEST"
