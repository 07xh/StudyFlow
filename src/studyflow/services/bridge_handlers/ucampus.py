"""UCampus read-only progress, monitor, socket diagnostic, and session IPC handlers."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from studyflow.platforms.ucampus.course_progress import UCampusProgressError
from studyflow.platforms.ucampus.sso_login import UCampusLoginError
from studyflow.services.bridge_handlers import err, ok


def handle(operation: str, request: dict[str, Any], request_id: str, ctx: Any) -> dict[str, Any] | None:
    if operation == "ucampus.socket.diagnose":
        socket_status = ctx.diagnose_legacy_socket()
        if socket_status.get("ok") is True:
            return ok(request_id, socket_status)
        return err(request_id, str(socket_status.get("error") or "UCAMPUS_SOCKET_TRANSPORT_UNKNOWN"))
    if operation == "ucampus.progress.verify":
        course_id = request.get("course_id")
        unit_id = request.get("unit_id")
        if (not isinstance(course_id, str) or not 1 <= len(course_id) <= 128
                or not isinstance(unit_id, str) or not 1 <= len(unit_id) <= 128):
            return err(request_id, "INVALID_REQUEST")
        try:
            rows = ctx.UCampusProgressReader().list_tasks(course_id, unit_id)
            data = {
                "course_id": course_id,
                "unit_id": unit_id,
                "verified_at": datetime.now(timezone.utc).isoformat(),
                "total": len(rows),
                "passed": sum(row.get("completed") is True for row in rows),
                "not_passed": sum(row.get("completed") is False for row in rows),
                "unknown": sum(row.get("completed") is None for row in rows),
                "required_total": sum(row.get("required") is True for row in rows),
                "required_passed": sum(
                    row.get("required") is True and row.get("completed") is True for row in rows
                ),
                "tasks": [
                    {
                        "id": row["id"],
                        "type": row.get("type", "unknown"),
                        "required": row.get("required"),
                        "completed": row.get("completed"),
                    }
                    for row in rows
                ],
            }
            return ok(request_id, data)
        except UCampusProgressError as exc:
            return err(request_id, str(exc))
        except Exception:
            return err(request_id, "UCAMPUS_PROGRESS_UNAVAILABLE")
    if operation in ("ucampus.units.list", "ucampus.unit.tasks"):
        course_id = request.get("course_id")
        unit_id = request.get("unit_id")
        if (not isinstance(course_id, str) or not 1 <= len(course_id) <= 128
                or (operation == "ucampus.unit.tasks"
                    and (not isinstance(unit_id, str) or not 1 <= len(unit_id) <= 128))):
            return err(request_id, "INVALID_REQUEST")
        try:
            reader = ctx.UCampusProgressReader()
            if operation == "ucampus.units.list":
                data = reader.list_units(course_id)
            else:
                data = reader.list_tasks(course_id, unit_id)
            return ok(request_id, data)
        except UCampusProgressError as exc:
            return err(request_id, str(exc))
        except Exception:
            return err(request_id, "UCAMPUS_PROGRESS_UNAVAILABLE")
    if operation in ("ucampus.monitor.status", "ucampus.monitor.tick", "ucampus.monitor.configure"):
        try:
            if operation == "ucampus.monitor.status":
                data = ctx.ucampus_monitor.status()
            elif operation == "ucampus.monitor.tick":
                data = ctx.ucampus_monitor.tick()
            else:
                data = ctx.ucampus_monitor.configure(
                    request.get("course_id"),
                    request.get("unit_id"),
                    request.get("enabled"),
                )
            return ok(request_id, data)
        except ctx.ucampus_monitor.UCampusMonitorError as exc:
            allowed = {
                "INVALID_REQUEST",
                "UCAMPUS_SESSION_MISSING",
                "UCAMPUS_MONITOR_STORAGE_FAILED",
            }
            code = str(exc)
            return err(request_id, code if code in allowed else "UCAMPUS_MONITOR_UNAVAILABLE")
        except Exception:
            return err(request_id, "UCAMPUS_MONITOR_UNAVAILABLE")
    if operation == "ucampus.session.info":
        try:
            return ok(request_id, ctx.ucampus_credentials.status())
        except ctx.ucampus_credentials.SessionStorageError:
            return err(request_id, "UCAMPUS_CREDENTIAL_STORAGE_FAILED")
    if operation == "ucampus.session.login":
        try:
            # The username/password only live inside this one request. Persist
            # exclusively the returned provider JWT, never either plaintext field.
            config = ctx.ucampus_authenticate(request.get("username"), request.get("password"))
            config = ctx.ucampus_enrich_school(config)
        except UCampusLoginError as exc:
            allowed = {
                "INVALID_UCAMPUS_LOGIN",
                "UCAMPUS_LOGIN_UNAVAILABLE",
                "UCAMPUS_LOGIN_REJECTED",
                "UCAMPUS_LOGIN_FORMAT_UNVERIFIED",
                "UCAMPUS_LOGIN_VERIFICATION_REQUIRED",
                "UCAMPUS_LOGIN_RATE_LIMITED",
            }
            code = str(exc)
            return err(request_id, code if code in allowed else "UCAMPUS_LOGIN_UNAVAILABLE")
        except Exception:
            return err(request_id, "UCAMPUS_LOGIN_UNAVAILABLE")
        try:
            ctx.ucampus_credentials.save(config.__dict__)
            monitor_reset = ctx._clear_ucampus_monitor_safely()
            return ok(request_id, {"saved": True, "variant": "ai", "monitor_reset": monitor_reset})
        except Exception:
            return err(request_id, "UCAMPUS_CREDENTIAL_STORAGE_FAILED")
    if operation == "ucampus.session.configure":
        try:
            # Official WebView and manual Cookie imports must receive the same
            # account-school enrichment already used by direct SSO login.
            # Never replace a valid user session if that optional GET fails.
            config = ctx.ucampus_credentials.UCampusConfig.from_dict(request.get("configuration"))
            try:
                config = ctx.ucampus_enrich_school(config)
            except Exception:
                pass
            ctx.ucampus_credentials.save(config.__dict__)
            monitor_reset = ctx._clear_ucampus_monitor_safely()
            return ok(request_id, {"saved": True, "monitor_reset": monitor_reset})
        except ValueError:
            return err(request_id, "INVALID_UCAMPUS_CONFIG")
        except Exception:
            return err(request_id, "UCAMPUS_CREDENTIAL_STORAGE_FAILED")
    if operation == "ucampus.session.clear":
        try:
            ctx.ucampus_credentials.clear()
            monitor_reset = ctx._clear_ucampus_monitor_safely()
            return ok(request_id, {"cleared": True, "monitor_reset": monitor_reset})
        except Exception:
            return err(request_id, "UCAMPUS_CREDENTIAL_STORAGE_FAILED")
    return None
