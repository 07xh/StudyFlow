"""Versioned JSON-lines local IPC for the packaged Tauri sidecar.

Errors have fixed public codes. Private credentials, raw server payloads and
identifiers never appear in logs or error output.
"""
from __future__ import annotations

import atexit
import json
import sys
from contextlib import redirect_stdout
from datetime import datetime, timezone
from typing import Any

from studyflow.platforms.zhidao import qr_runtime
from studyflow.platforms.xuexitong.qr_login import runtime as xuexitong_qr
from studyflow.platforms.zhidao.adapter import ZhidaoAdapter
from studyflow.platforms.zhidao.cookie_import import import_cookie
from studyflow.platforms.zhidao.legacy_runtime import (
    accept_consent as accept_studyflow_consent,
)
from studyflow.platforms.zhidao.legacy_runtime import (
    clear_course_cache as clear_zhidao_course_cache,
)
from studyflow.platforms.zhidao.legacy_runtime import (
    clear_session as clear_zhidao_session,
)
from studyflow.platforms.zhidao.legacy_runtime import (
    consent_status as get_consent_status,
)
from studyflow.platforms.zhidao.legacy_runtime import (
    diagnose_server as diagnose_zhidao_server,
)
from studyflow.platforms.zhidao.legacy_runtime import (
    read_course_detail as read_zhidao_course_detail,
)
from studyflow.platforms.zhidao.legacy_runtime import (
    read_document as read_zhidao_document,
)
from studyflow.platforms.zhidao.legacy_runtime import (
    refresh_progress as refresh_zhidao_progress,
)
from studyflow.platforms.zhidao.legacy_runtime import (
    verify_course as verify_zhidao_course,
)
from studyflow.platforms.zhidao.zhs_knowledge_detail import (
    read_knowledge_detail as read_zhs_knowledge_detail,
)
from studyflow.platforms.zhidao.zhs_settings import read_settings as read_zhs_settings
from studyflow.platforms.zhidao.zhs_settings import save_settings as save_zhs_settings

# Best-effort cleanup when the persistent JSONL process reaches normal EOF.
atexit.register(qr_runtime.cancel)
atexit.register(xuexitong_qr.cancel)
from studyflow.platforms.ucampus import credentials as ucampus_credentials
from studyflow.platforms.ucampus import readonly_monitor as ucampus_monitor
from studyflow.platforms.ucampus.adapter import UCampusAdapter, UCampusCatalogError
from studyflow.platforms.ucampus.course_progress import (
    UCampusProgressError,
    UCampusProgressReader,
)
from studyflow.platforms.ucampus.sso_login import UCampusLoginError
from studyflow.platforms.ucampus.sso_login import authenticate as ucampus_authenticate
from studyflow.platforms.ucampus.sso_login import (
    enrich_school_from_account as ucampus_enrich_school,
)
from studyflow.platforms.xuexitong import credentials as xuexitong_credentials
from studyflow.platforms.xuexitong import settings as xuexitong_settings
from studyflow.platforms.xuexitong.adapter import XuexitongAdapter
from studyflow.platforms.yuketang import credentials
from studyflow.platforms.yuketang.adapter import YuketangAdapter
from studyflow.platforms.yuketang.legacy_config import (
    read_settings as get_original_ykt_settings,
)
from studyflow.platforms.yuketang.legacy_config import (
    save_settings as save_original_ykt_settings,
)
from studyflow.services import (
    bridge_handlers,
    update_manager,
    xuexitong_heartbeat_bridge,
)
from studyflow.services.ucampus_socket_diagnostics import diagnose_legacy_socket
from studyflow.services.xuexitong_heartbeat_bridge import (
    dispatch as xuexitong_heartbeat_dispatch,
)
from studyflow.services.yuketang_progress import RUN_ID, read_session_progress

MAX_LINE = 600000
ADAPTERS = {"zhidao": ZhidaoAdapter(), "yuketang": YuketangAdapter(),
            "xuexitong": XuexitongAdapter(), "ucampus": UCampusAdapter()}


def _clear_ucampus_monitor_safely() -> bool:
    """After changing login, protect the account even if its old checkpoint is locked.

    The stored checkpoint has an account fingerprint, so a failed delete is
    fail-closed. Surface a warning separately; never call successful login
    "credential save failed" merely because checkpoint cleanup failed.
    """
    try:
        ucampus_monitor.configure(None, None, False)
        return True
    except Exception:
        return False


def _course_payload(course):
    payload = {
        "platform": course.platform.value, "course_id": course.course_id, "title": course.title,
        "progress_percent": course.progress_percent, "course_type": course.course_type,
        "stale": course.stale, "progress_evidence": course.progress_evidence,
        "verified_at": course.verified_at,
    }
    # Optional marker is exposed only when provided by a verified account adapter.
    if course.session_marker is not None:
        payload["session_marker"] = course.session_marker
    if course.progress_metric is not None:
        payload["progress_metric"] = course.progress_metric
    return payload


def dispatch(request: dict[str, Any]) -> dict[str, Any]:
    request_id = request.get("id")
    if not isinstance(request_id, str) or not 0 < len(request_id) <= 128:
        return {"id": None, "ok": False, "error": "INVALID_REQUEST"}
    if request.get("version") != 1:
        return {"id": request_id, "ok": False, "error": "UNSUPPORTED_VERSION"}
    operation = request.get("operation")
    if not isinstance(operation, str):
        return {"id": request_id, "ok": False, "error": "UNKNOWN_OPERATION"}
    ctx = sys.modules[__name__]
    for handler in bridge_handlers.HANDLERS:
        response = handler(operation, request, request_id, ctx)
        if response is not None:
            return response
    return {"id": request_id, "ok": False, "error": "UNKNOWN_OPERATION"}


def main(protocol_output=None) -> int:
    # stdout is a machine-readable JSONL channel. Business modules may still
    # print diagnostics, but those must never be mixed into the protocol.
    output = protocol_output if protocol_output is not None else sys.stdout
    for raw in sys.stdin.buffer:
        try:
            if len(raw) > MAX_LINE:
                raise ValueError("oversized")
            req = json.loads(raw)
            if not isinstance(req, dict):
                raise ValueError("invalid")
            with redirect_stdout(sys.stderr):
                result = dispatch(req)
        except (ValueError, UnicodeDecodeError, TypeError):
            result = {"id": None, "ok": False, "error": "INVALID_REQUEST"}
        output.write(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
        output.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
