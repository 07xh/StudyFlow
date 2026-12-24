"""Rain Classroom (Yuketang) course, video, settings, progress, and session IPC handlers."""
from __future__ import annotations

from typing import Any

from studyflow.services.bridge_handlers import err, ok


def handle(operation: str, request: dict[str, Any], request_id: str, ctx: Any) -> dict[str, Any] | None:
    if operation == "yuketang.course.detail":
        course_id = request.get("course_id")
        offset, limit = request.get("offset", 0), request.get("limit", 8)
        if (not isinstance(course_id, str) or not course_id.isascii()
                or not course_id.isdecimal() or not 1 <= len(course_id) <= 24
                or type(offset) is not int or not 0 <= offset <= 5000
                or type(limit) is not int or not 1 <= limit <= 12):
            return err(request_id, "INVALID_REQUEST")
        try:
            data = ctx.ADAPTERS["yuketang"].course_progress(course_id, offset=offset, limit=limit)
            return ok(request_id, data)
        except LookupError:
            return err(request_id, "COURSE_NOT_FOUND")
        except ValueError:
            return err(request_id, "INVALID_REQUEST")
        except Exception:
            return err(request_id, "PLATFORM_NOT_READY")
    if operation == "videos.list":
        if request.get("platform") != "yuketang":
            return err(request_id, "UNKNOWN_PLATFORM")
        course_id = request.get("course_id")
        if course_id is not None and (
            not isinstance(course_id, str) or not course_id.isdecimal()
            or not 1 <= len(course_id) <= 24
        ):
            return err(request_id, "INVALID_REQUEST")
        try:
            adapter = ctx.ADAPTERS["yuketang"]
            videos = (
                adapter.list_videos(course_id=course_id)
                if course_id is not None
                else adapter.list_videos()
            )
            return ok(request_id, videos)
        except LookupError:
            return err(request_id, "COURSE_NOT_FOUND")
        except Exception:
            return err(request_id, "PLATFORM_NOT_READY")
    if operation == "yuketang.settings.get":
        try:
            return ok(request_id, ctx.get_original_ykt_settings())
        except Exception:
            return err(request_id, "YUKETANG_SETTINGS_UNAVAILABLE")
    if operation == "yuketang.settings.save":
        try:
            data = ctx.save_original_ykt_settings(request.get("settings"))
            return ok(request_id, data)
        except ValueError:
            return err(request_id, "INVALID_YUKETANG_SETTINGS")
        except Exception:
            return err(request_id, "YUKETANG_SETTINGS_UNAVAILABLE")
    if operation == "yuketang.progress":
        run_id = request.get("run_id")
        if not isinstance(run_id, str) or not ctx.RUN_ID.fullmatch(run_id):
            return err(request_id, "INVALID_REQUEST")
        # Local, read-only snapshot of this run\u2019s existing original log.
        # Never return log lines, credentials, video IDs or raw server data.
        try:
            progress = ctx.read_session_progress(run_id)
        except (OSError, ValueError):
            return err(request_id, "PLATFORM_NOT_READY")
        return ok(request_id, progress)
    if operation == "yuketang.session.marker":
        try:
            marker = ctx.credentials.recovery_marker(ctx.credentials.load())
            if marker is None:
                return err(request_id, "PLATFORM_NOT_READY")
            return ok(request_id, {"marker": marker})
        except Exception:
            return err(request_id, "CREDENTIAL_STORAGE_FAILED")
    if operation == "yuketang.scope.get":
        try:
            return ok(request_id, ctx.credentials.scope_metadata(ctx.credentials.load()))
        except Exception:
            return err(request_id, "CREDENTIAL_STORAGE_FAILED")
    if operation == "yuketang.scope.save":
        try:
            return ok(request_id, ctx.credentials.save_scope(request.get("scope")))
        except LookupError:
            return err(request_id, "PLATFORM_NOT_READY")
        except ValueError:
            return err(request_id, "INVALID_REQUEST")
        except Exception:
            return err(request_id, "CREDENTIAL_STORAGE_FAILED")
    if operation == "yuketang.configure":
        try:
            ctx.credentials.save(request.get("configuration"))
            return ok(request_id, {"saved": True})
        except ValueError:
            # Malformed classroom/session inputs are not credential-store failures.
            return err(request_id, "INVALID_YUKETANG_CONFIGURATION")
        except Exception:
            return err(request_id, "CREDENTIAL_STORAGE_FAILED")
    if operation == "yuketang.clear":
        try:
            ctx.credentials.clear()
            return ok(request_id, {"cleared": True})
        except Exception:
            return err(request_id, "CREDENTIAL_STORAGE_FAILED")
    return None
