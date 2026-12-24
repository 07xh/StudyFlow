"""System, update, question bank, consent, and cross-platform catalog IPC handlers."""
from __future__ import annotations

from typing import Any

from studyflow.platforms.ucampus.adapter import UCampusCatalogError
from studyflow.services.bridge_handlers import err, ok

_UPDATE_OPERATIONS = frozenset({
    "updates.settings.get",
    "updates.settings.save",
    "updates.check",
    "updates.download",
    "updates.download.progress",
    "updates.changelog",
    "updates.latest",
    "updates.sources",
})

_QUESTIONBANK_OPERATIONS = frozenset({
    "questionbank.providers",
    "questionbank.tokens.list",
    "questionbank.tokens.add",
    "questionbank.tokens.select",
    "questionbank.tokens.remove",
    "questionbank.tokens.import",
    "questionbank.tokens.rotation",
    "questionbank.tokens.check",
    "questionbank.query",
})


def _handle_updates(operation: str, request: dict[str, Any], request_id: str, ctx: Any) -> dict[str, Any]:
    try:
        if operation == "updates.latest":
            data = ctx.update_manager.latest()
        elif operation == "updates.sources":
            data = ctx.update_manager.sources()
        elif operation == "updates.download.progress":
            data = ctx.update_manager.download_progress()
        elif operation == "updates.settings.get":
            data = ctx.update_manager.preferences()
        elif operation == "updates.settings.save":
            data = ctx.update_manager.save_preferences(request.get("settings"))
        elif operation == "updates.check":
            data = ctx.update_manager.check(request.get("current_version"))
        elif operation == "updates.changelog":
            data = ctx.update_manager.changelog(
                request.get("current_version"),
                request.get("previous_version"),
                request.get("history"),
            )
        else:
            data = ctx.update_manager.download(
                request.get("current_version"),
                request.get("release_version"),
            )
        return ok(request_id, data)
    except ctx.update_manager.updater.UpdateError as exc:
        return err(request_id, exc.code)
    except ValueError:
        return err(request_id, "INVALID_UPDATE_SETTINGS")
    except OSError:
        return err(request_id, "UPDATE_STORAGE_FAILED")
    except Exception:
        return err(request_id, "UPDATE_FAILED")


def _handle_questionbank(operation: str, request: dict[str, Any], request_id: str) -> dict[str, Any]:
    from studyflow.services import question_bank as bank

    try:
        if operation in ("questionbank.providers", "questionbank.tokens.list"):
            data = bank.list_tokens()
        elif operation == "questionbank.tokens.add":
            data = bank.add_token(
                request.get("provider_id"),
                request.get("label"),
                request.get("token"),
            )
        elif operation == "questionbank.tokens.import":
            data = bank.import_tokens(request.get("provider_id"), request.get("lines"))
        elif operation == "questionbank.tokens.rotation":
            data = bank.set_rotation(request.get("provider_id"), request.get("mode"))
        elif operation == "questionbank.tokens.check":
            data = bank.check_token(request.get("token_id"), request.get("include_quota", False))
        elif operation == "questionbank.tokens.select":
            data = bank.select_token(request.get("token_id"))
        elif operation == "questionbank.tokens.remove":
            data = bank.remove_token(request.get("token_id"))
        else:
            data = bank.query_question(
                request.get("provider_id"),
                request.get("question"),
                request.get("token_id"),
            )
        return ok(request_id, data)
    except bank.QuestionBankError as exc:
        return err(request_id, exc.code)
    except Exception:
        # No question content, upstream request URL or token in errors.
        return err(request_id, "QUESTIONBANK_UNAVAILABLE")


def handle(operation: str, request: dict[str, Any], request_id: str, ctx: Any) -> dict[str, Any] | None:
    if operation in _UPDATE_OPERATIONS:
        return _handle_updates(operation, request, request_id, ctx)
    if operation in _QUESTIONBANK_OPERATIONS:
        return _handle_questionbank(operation, request, request_id)
    if operation == "ping":
        return ok(request_id, {"version": 1, "service": "studyflow"})
    if operation == "platform.status":
        result = []
        for name, adapter in ctx.ADAPTERS.items():
            try:
                info = adapter.connection_info()
                result.append({"platform": name, "connected": info.connected, "message": info.message})
            except Exception:
                result.append({"platform": name, "connected": False, "message": "平台状态检测失败"})
        return ok(request_id, result)
    if operation == "courses.list":
        platform = request.get("platform")
        if not isinstance(platform, str) or platform not in ctx.ADAPTERS:
            return err(request_id, "UNKNOWN_PLATFORM")
        try:
            courses = ctx.ADAPTERS[platform].list_courses()
        except UCampusCatalogError as exc:
            # Keep only stable diagnostics; never return arbitrary exception text.
            allowed = {
                "UCAMPUS_SESSION_MISSING",
                "UCAMPUS_SESSION_EXPIRED",
                "UCAMPUS_CATALOG_UNAVAILABLE",
                "UCAMPUS_CATALOG_FORMAT_UNVERIFIED",
            }
            code = str(exc) if platform == "ucampus" and str(exc) in allowed else "PLATFORM_NOT_READY"
            return err(request_id, code)
        except Exception:
            return err(request_id, "PLATFORM_NOT_READY")
        return ok(request_id, [ctx._course_payload(c) for c in courses])
    if operation == "studyflow.consent.status":
        try:
            return ok(request_id, ctx.get_consent_status())
        except Exception:
            return err(request_id, "CONSENT_STORAGE_FAILED")
    if operation == "studyflow.consent.accept":
        try:
            return ok(request_id, ctx.accept_studyflow_consent())
        except Exception:
            return err(request_id, "CONSENT_STORAGE_FAILED")
    return None
