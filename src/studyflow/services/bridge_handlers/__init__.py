"""Domain-oriented IPC handler registry for studyflow.services.bridge."""
from __future__ import annotations

from typing import Any


def ok(request_id: str, data: Any) -> dict[str, Any]:
    return {"id": request_id, "ok": True, "data": data}


def err(request_id: str | None, code: str) -> dict[str, Any]:
    return {"id": request_id, "ok": False, "error": code}


from studyflow.services.bridge_handlers import (  # noqa: E402
    system,
    ucampus,
    xuexitong,
    yuketang,
    zhidao,
)

HANDLERS = (
    system.handle,
    xuexitong.handle,
    ucampus.handle,
    zhidao.handle,
    yuketang.handle,
)

__all__ = ["HANDLERS", "err", "ok", "system", "ucampus", "xuexitong", "yuketang", "zhidao"]
