"""Zhidao QR, cookie, progress, knowledge detail, mastery, and settings IPC handlers."""
from __future__ import annotations

from typing import Any

from studyflow.services.bridge_handlers import err, ok


def _handle_mastery(operation: str, request: dict[str, Any], request_id: str) -> dict[str, Any]:
    from studyflow.platforms.zhidao import zhs_mastery_service as mastery

    course_key = request.get("course_key")
    knowledge_id = request.get("knowledge_id")
    kid = knowledge_id if isinstance(knowledge_id, str) else str(knowledge_id or "")
    try:
        # The background worker uses the service directly. Prevent a
        # concurrent manual write from overwriting its in-flight paper.
        if operation in {
            "zhidao.mastery.round.start",
            "zhidao.mastery.round.answer",
            "zhidao.mastery.round.submit",
            "zhidao.mastery.round.discard",
        }:
            from studyflow.platforms.zhidao import zhs_mastery_auto as mastery_auto

            active = mastery_auto.status(course_key)
            if active.get("state") in {"starting", "running", "pausing", "paused", "stopping"}:
                raise mastery.MasteryError("MASTERY_AUTO_RUNNING")
        if operation == "zhidao.mastery.auto.start":
            from studyflow.platforms.zhidao import zhs_mastery_auto as mastery_auto

            data = mastery_auto.start(course_key, request.get("settings"))
        elif operation == "zhidao.mastery.auto.status":
            from studyflow.platforms.zhidao import zhs_mastery_auto as mastery_auto

            data = mastery_auto.status(course_key)
        elif operation == "zhidao.mastery.auto.control":
            from studyflow.platforms.zhidao import zhs_mastery_auto as mastery_auto

            data = mastery_auto.control(course_key, request.get("action"))
        elif operation == "zhidao.mastery.catalog":
            data = mastery.read_catalog(
                course_key,
                with_mastery=request.get("with_mastery") is not False,
                force_refresh=request.get("force_refresh") is True,
            )
        elif operation == "zhidao.mastery.round.active":
            data = mastery.active_round(course_key, kid)
        elif operation == "zhidao.mastery.round.start":
            data = mastery.start_round(course_key, kid)
        elif operation == "zhidao.mastery.round.answer":
            data = mastery.save_answer(course_key, kid, request.get("question_id"), request.get("answer"))
        elif operation == "zhidao.mastery.round.submit":
            data = mastery.submit_round(course_key, kid)
        elif operation == "zhidao.mastery.round.discard":
            data = mastery.discard_round(course_key, kid)
        elif operation == "zhidao.mastery.wrong":
            data = mastery.read_wrong_questions(course_key, kid, request.get("exam_test_id"))
        else:
            return err(request_id, "UNKNOWN_OPERATION")
        return ok(request_id, data)
    except mastery.MasteryError as error:
        return err(request_id, error.code)
    except ValueError:
        return err(request_id, "INVALID_REQUEST")
    except Exception:
        return err(request_id, "ZHS_MASTERY_UNAVAILABLE")


def handle(operation: str, request: dict[str, Any], request_id: str, ctx: Any) -> dict[str, Any] | None:
    if operation in ("zhidao.qr.start", "zhidao.qr.status", "zhidao.qr.cancel"):
        try:
            if operation == "zhidao.qr.start":
                data = ctx.qr_runtime.start()
            elif operation == "zhidao.qr.cancel":
                data = ctx.qr_runtime.cancel()
            else:
                data = ctx.qr_runtime.status()
            return ok(request_id, data)
        except Exception:
            return err(request_id, "ZHIDAO_QR_UNAVAILABLE")
    if operation == "zhidao.cookie.import":
        try:
            data = ctx.import_cookie(request.get("content"), request.get("mode"))
            return ok(request_id, data)
        except ValueError:
            return err(request_id, "INVALID_COOKIE_IMPORT")
        except Exception:
            return err(request_id, "COOKIE_IMPORT_FAILED")
    if operation in ("zhidao.progress.sync", "zhidao.progress.verify"):
        try:
            if operation == "zhidao.progress.sync":
                snapshot = ctx.refresh_zhidao_progress()
            else:
                course_key = request.get("course_key")
                if not isinstance(course_key, str) or len(course_key) != 64:
                    return err(request_id, "INVALID_REQUEST")
                snapshot = ctx.verify_zhidao_course(course_key)
            return ok(request_id, {
                "courses": [ctx._course_payload(c) for c in snapshot["courses"]],
                "incomplete": snapshot["incomplete"],
                "fetched_at": snapshot["fetched_at"],
            })
        except ValueError:
            return err(request_id, "INVALID_REQUEST")
        except RuntimeError as exc:
            error = "COURSE_NOT_FOUND" if str(exc) == "COURSE_NOT_FOUND" else "ZHIDAO_PROGRESS_FAILED"
            return err(request_id, error)
        except Exception:
            return err(request_id, "ZHIDAO_PROGRESS_FAILED")
    if operation == "zhidao.course.detail":
        try:
            data = ctx.read_zhidao_course_detail(request.get("course_key"))
            return ok(request_id, data)
        except ValueError:
            return err(request_id, "INVALID_REQUEST")
        except RuntimeError as exc:
            error = "COURSE_NOT_FOUND" if str(exc) == "COURSE_NOT_FOUND" else "PLATFORM_NOT_READY"
            return err(request_id, error)
        except Exception:
            return err(request_id, "PLATFORM_NOT_READY")
    if operation == "zhidao.zhs.knowledge.detail":
        knowledge_id = request.get("knowledge_id")
        course_key = request.get("course_key")
        # Frontend knowledge IDs are decimal strings: 19-digit platform
        # values must never round-trip through a JavaScript number.
        if (not isinstance(knowledge_id, str) or not knowledge_id.isascii()
                or not knowledge_id.isdecimal() or not 1 <= len(knowledge_id) <= 19
                or knowledge_id[0] == "0"
                or int(knowledge_id) > 2**63 - 1
                or not isinstance(course_key, str) or len(course_key) != 64):
            return err(request_id, "INVALID_REQUEST")
        try:
            return ok(request_id, ctx.read_zhs_knowledge_detail(course_key, int(knowledge_id)))
        except ValueError:
            return err(request_id, "INVALID_REQUEST")
        except RuntimeError as exc:
            error = (
                "KNOWLEDGE_NOT_FOUND"
                if str(exc) == "KNOWLEDGE_NOT_FOUND"
                else "ZHS_DETAIL_UNAVAILABLE"
            )
            return err(request_id, error)
        except Exception:
            return err(request_id, "ZHS_DETAIL_UNAVAILABLE")
    if operation.startswith("zhidao.mastery."):
        return _handle_mastery(operation, request, request_id)
    if operation == "zhidao.zhs.settings.get":
        try:
            return ok(request_id, ctx.read_zhs_settings(request.get("course_key")))
        except Exception:
            return err(request_id, "ZHS_SETTINGS_UNAVAILABLE")
    if operation == "zhidao.zhs.settings.save":
        try:
            return ok(
                request_id,
                ctx.save_zhs_settings(request.get("settings"), request.get("course_key")),
            )
        except ValueError:
            return err(request_id, "INVALID_ZHS_SETTINGS")
        except Exception:
            return err(request_id, "ZHS_SETTINGS_UNAVAILABLE")
    if operation == "zhidao.diagnose":
        try:
            return ok(request_id, ctx.diagnose_zhidao_server())
        except Exception:
            return err(request_id, "ZHIDAO_DIAGNOSE_FAILED")
    if operation == "zhidao.session.clear":
        try:
            ctx.qr_runtime.cancel()
            return ok(request_id, ctx.clear_zhidao_session())
        except Exception:
            return err(request_id, "ZHIDAO_DATA_CLEAR_FAILED")
    if operation == "zhidao.cache.clear":
        try:
            return ok(request_id, ctx.clear_zhidao_course_cache())
        except Exception:
            return err(request_id, "ZHIDAO_DATA_CLEAR_FAILED")
    if operation == "zhidao.document.read":
        try:
            return ok(request_id, ctx.read_zhidao_document(request.get("document_id")))
        except ValueError:
            return err(request_id, "INVALID_DOCUMENT")
        except Exception:
            return err(request_id, "DOCUMENT_UNAVAILABLE")
    return None
