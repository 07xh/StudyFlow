"""Xuexitong heartbeat, QR login, session, settings, and catalog IPC handlers."""
from __future__ import annotations

from typing import Any

from studyflow.services.bridge_handlers import err, ok


def handle(operation: str, request: dict[str, Any], request_id: str, ctx: Any) -> dict[str, Any] | None:
    heartbeat = ctx.xuexitong_heartbeat_dispatch(operation, request)
    if heartbeat is not None:
        if heartbeat.get("ok") is True:
            return ok(request_id, heartbeat)
        return err(request_id, str(heartbeat.get("error") or "XUEXITONG_INTERNAL_ERROR"))
    if operation == "xuexitong.settings.get":
        try:
            return ok(request_id, ctx.xuexitong_settings.read())
        except Exception:
            return err(request_id, "XUEXITONG_SETTINGS_UNAVAILABLE")
    if operation == "xuexitong.settings.save":
        try:
            data = ctx.xuexitong_settings.save(request.get("settings"))
            return ok(request_id, data)
        except ValueError:
            return err(request_id, "INVALID_XUEXITONG_SETTINGS")
        except Exception:
            return err(request_id, "XUEXITONG_SETTINGS_UNAVAILABLE")
    if operation == "xuexitong.chapter.tasks":
        course_key = request.get("course_id")
        chapter_id = request.get("chapter_id")
        if (not isinstance(course_key, str) or len(course_key) > 96
                or not isinstance(chapter_id, str) or not 1 <= len(chapter_id) <= 24):
            return err(request_id, "INVALID_REQUEST")
        try:
            data = ctx.ADAPTERS["xuexitong"].list_chapter_tasks(course_key, chapter_id)
            return ok(request_id, data)
        except (ValueError, TypeError):
            return err(request_id, "INVALID_REQUEST")
        except LookupError:
            return err(request_id, "COURSE_NOT_FOUND")
        except Exception:
            return err(request_id, "PLATFORM_NOT_READY")
    if operation in ("xuexitong.qr.start", "xuexitong.qr.status", "xuexitong.qr.cancel", "xuexitong.qr.accept"):
        try:
            if operation == "xuexitong.qr.accept":
                data = ctx.xuexitong_qr.accept(ctx.xuexitong_heartbeat_bridge.reset_for_credentials_change)
            else:
                action = operation.rsplit(".", 1)[1]
                data = {
                    "start": ctx.xuexitong_qr.start,
                    "status": ctx.xuexitong_qr.status,
                    "cancel": ctx.xuexitong_qr.cancel,
                }[action]()
            return ok(request_id, data)
        except Exception:
            return err(request_id, "XUEXITONG_QR_UNAVAILABLE")
    if operation == "xuexitong.session.configure":
        ctx.xuexitong_qr.cancel()
        if not ctx.xuexitong_heartbeat_bridge.reset_for_credentials_change():
            return err(request_id, "XUEXITONG_TASK_STOP_TIMEOUT")
        try:
            ctx.xuexitong_credentials.save(request.get("cookie"))
            return ok(request_id, {"saved": True})
        except ValueError:
            return err(request_id, "INVALID_XUEXITONG_COOKIE")
        except Exception:
            return err(request_id, "XUEXITONG_CREDENTIAL_STORAGE_FAILED")
    if operation == "xuexitong.session.clear":
        ctx.xuexitong_qr.cancel()
        if not ctx.xuexitong_heartbeat_bridge.reset_for_credentials_change():
            return err(request_id, "XUEXITONG_TASK_STOP_TIMEOUT")
        try:
            ctx.xuexitong_credentials.clear()
            return ok(request_id, {"cleared": True})
        except Exception:
            return err(request_id, "XUEXITONG_CREDENTIAL_STORAGE_FAILED")
    if operation == "xuexitong.chapters.list":
        course_key = request.get("course_id")
        include_progress = request.get("include_progress", False)
        if not isinstance(course_key, str) or len(course_key) > 96 or type(include_progress) is not bool:
            return err(request_id, "INVALID_REQUEST")
        try:
            xuexitong = ctx.ADAPTERS["xuexitong"]
            data = (
                xuexitong.read_course_catalog(course_key)
                if include_progress
                else xuexitong.list_chapters(course_key)
            )
            return ok(request_id, data)
        except ValueError:
            return err(request_id, "INVALID_REQUEST")
        except Exception:
            return err(request_id, "PLATFORM_NOT_READY")
    return None
