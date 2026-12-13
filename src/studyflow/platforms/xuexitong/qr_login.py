"""User-confirmed Chaoxing web QR login. Credentials never leave the local bridge."""
from __future__ import annotations

import base64
import re
import threading
import time

import requests
from bs4 import BeautifulSoup

from . import credentials
from .adapter import COURSES_URL, _checked

ORIGIN = "https://passport2.chaoxing.com"
LOGIN = ORIGIN + "/login"
TIMEOUT = (4, 8)
TTL = 150


def _fields(html: str) -> dict[str, str]:
    page = BeautifulSoup(html, "html.parser")
    fields = {}
    for key in ("uuid", "enc", "doubleFactorLogin", "forbidotherlogin"):
        field = page.find("input", id=key)
        value = field.get("value", "") if field else ""
        if not isinstance(value, str) or len(value) > 512:
            raise ValueError("Unexpected QR form")
        fields[key] = value
    if not re.fullmatch(r"[0-9a-fA-F]{32}", fields["uuid"]) or not fields["enc"]:
        raise ValueError("Missing QR challenge")
    return fields


def _image_data(raw: bytes) -> str:
    if not 12 <= len(raw) <= 160_000:
        raise ValueError("Unexpected QR image size")
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        mime = "image/png"
    elif raw.startswith(b"\xff\xd8\xff") and raw.endswith(b"\xff\xd9"):
        mime = "image/jpeg"
    else:
        raise ValueError("Unexpected QR image format")
    return f"data:{mime};base64," + base64.b64encode(raw).decode("ascii")


def _require_ok(response: requests.Response) -> requests.Response:
    # Never follow redirects, including supplemental verification or unknown origins.
    if response.status_code != 200:
        raise ValueError("QR endpoint unavailable")
    return response


class QrLogin:
    def __init__(self):
        self.lock = threading.RLock()
        self.generation = 0
        self.stopped = threading.Event()
        self.stage = "idle"
        self.image: str | None = None
        self.pending: str | None = None
        self.until: float | None = None

    def status(self):
        with self.lock:
            if self.until is not None and time.monotonic() >= self.until:
                self._cancel("expired")
            return {"stage": self.stage, "image": self.image}

    def _cancel(self, stage: str):
        self.stopped.set()
        self.generation += 1
        self.stage, self.image, self.pending, self.until = stage, None, None, None

    def cancel(self):
        with self.lock:
            self._cancel("cancelled")
            return self.status()

    def _publish(self, generation: int, stage: str, *, image: str | None = None, pending: str | None = None) -> bool:
        with self.lock:
            self.status()  # Expire pending sessions even if the UI stopped polling.
            if generation != self.generation:
                return False
            self.stage, self.image, self.pending = stage, image, pending
            if stage == "approved":
                self.until = time.monotonic() + 60
            elif stage not in ("ready", "scanned", "checking"):
                self.until = None
            return True

    def start(self):
        with self.lock:
            self.status()
            if self.stage in ("requesting", "ready", "scanned", "checking", "approved"):
                return self.status()
            self._cancel("requesting")
            self.stopped = threading.Event()
            self.until = time.monotonic() + TTL
            worker = threading.Thread(target=self._run, args=(self.generation, self.stopped), daemon=True)
            worker.start()
            return self.status()

    def accept(self, release_old):
        # Explicit local opt-in before replacing an existing account.
        with self.lock:
            if self.status()["stage"] != "approved" or self.pending is None:
                return self.status()
            if not release_old():
                return {**self.status(), "reason": "ACCOUNT_BUSY"}
            if self.status()["stage"] != "approved" or self.pending is None:
                return self.status()
            try:
                credentials.save(self.pending)
            except (ValueError, credentials.SessionStorageError, OSError):
                self._cancel("save-error")
                return self.status()
            self._cancel("verified")
            return self.status()

    def _run(self, generation: int, stopped: threading.Event):
        try:
            with requests.Session() as session:
                session.headers.update({"User-Agent":"Mozilla/5.0 StudyFlow Desktop", "Referer":LOGIN})
                page = _require_ok(session.get(LOGIN, timeout=TIMEOUT, allow_redirects=False))
                fields = _fields(page.text)
                if stopped.is_set():
                    return
                with session.get(ORIGIN + "/createqr", params={"uuid":fields["uuid"],"fid":"-1"},
                                 timeout=TIMEOUT, allow_redirects=False, stream=True) as qr:
                    _require_ok(qr)
                    buf = bytearray()
                    for chunk in qr.iter_content(16_384):
                        buf.extend(chunk)
                        if stopped.is_set() or len(buf) > 160_000:
                            raise ValueError("QR image aborted")
                if not self._publish(generation, "ready", image=_image_data(bytes(buf))):
                    return
                for _ in range(50):
                    if stopped.wait(3):
                        return
                    reply = _require_ok(session.post(ORIGIN + "/getauthstatus/v2", data=fields,
                        headers={"Origin": ORIGIN, "X-Requested-With": "XMLHttpRequest"},
                        timeout=TIMEOUT, allow_redirects=False)).json()
                    if not isinstance(reply, dict):
                        raise ValueError("Malformed QR response")
                    if reply.get("containTwoFactorLogin") or reply.get("twoFactorLoginPCUrl"):
                        self._publish(generation, "extra-verification")
                        return
                    if reply.get("status") is True:
                        if not self._publish(generation, "checking"):
                            return
                        self._validate_login(generation, session)
                        return
                    kind = str(reply.get("type", ""))
                    if kind in ("2", "6", "7"):
                        self._publish(generation, {"2":"expired","6":"cancelled","7":"rejected"}[kind])
                        return
                    if kind == "4" and not self._publish(generation, "scanned"):
                        return
                self._publish(generation, "expired")
        except (requests.RequestException, ValueError, TypeError):
            self._publish(generation, "unavailable")

    def _validate_login(self, generation: int, session: requests.Session):
        """Use the current platform session for an existing read-only course check."""
        response = session.post(COURSES_URL,
            data={"courseType":1,"courseFolderId":0,"query":"","superstarClass":0},
            timeout=TIMEOUT, allow_redirects=False)
        try:
            _checked(response)
            query = requests.Request("GET", COURSES_URL).prepare()
            header = requests.cookies.get_cookie_header(session.cookies, query)
            credentials.parse_cookie_header(header or "")
        except (ValueError, RuntimeError):
            self._publish(generation, "unverified")
            return
        self._publish(generation, "approved", pending=header)


runtime = QrLogin()
