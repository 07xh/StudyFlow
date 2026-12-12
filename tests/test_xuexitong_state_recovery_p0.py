from __future__ import annotations

import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from studyflow.platforms.xuexitong.service import XuexitongHeartbeatService
from studyflow.platforms.xuexitong.state import StateStore, TaskSnapshot


class TestLocalStateRecovery(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.path = Path(self.folder.name) / "state.json"
        self.store = StateStore(str(self.path))

    def test_miskeyed_or_legacy_unscoped_record_is_not_visible_to_account(self) -> None:
        foreign = TaskSnapshot(task_id="same", account_marker="account-b", course_key="course")
        legacy = TaskSnapshot(task_id="legacy", course_key="course").to_dict()
        legacy["version"] = 1
        legacy.pop("account_marker")
        self.path.write_text(json.dumps({"account-a:same": foreign.to_dict(), "legacy": legacy}),
                             encoding="utf-8")

        self.assertIsNone(self.store.load("same", "account-a"))
        self.assertEqual(self.store.list_by_course("course", "account-b"), [])
        self.assertEqual(self.store.list_by_course("course", "account-a"), [])
        self.assertIsNotNone(self.store.load("legacy"))

    def test_corrupt_store_is_preserved_only_when_replacing_it(self) -> None:
        original = b'{"partially-written":'
        self.path.write_bytes(original)
        self.assertEqual(self.store.list_all(), [])
        self.assertEqual(self.path.read_bytes(), original)
        self.store.save(TaskSnapshot(task_id="new"))
        copies = list(self.path.parent.glob("state.json.corrupt-*"))
        self.assertEqual([p.read_bytes() for p in copies], [original])
        self.assertIsNotNone(self.store.load("new"))

    def test_status_does_not_reveal_previous_accounts_implicit_course(self) -> None:
        service = XuexitongHeartbeatService(str(self.path), session_factory=lambda: object())
        service._account_marker = "previous-account"
        service._course_key = "old-course"
        service._run_id = "old-run"

        status = service.status()
        self.assertEqual((status["course_key"], status["run_id"], status["tasks"]), ("", "", []))

    def test_public_stop_cannot_target_a_previous_accounts_run(self) -> None:
        stops = []

        class Queue:
            def stop_all(self) -> None:
                stops.append(True)

        service = XuexitongHeartbeatService(str(self.path), session_factory=lambda: object())
        service._queue = Queue()
        service._account_marker = "previous-account"
        service._run_id = "old-run"

        status = service.handle("xuexitong.heartbeat.stop", {"run_id": "old-run"})
        self.assertEqual(status, {"ok": False, "error": "XUEXITONG_RUN_ID_MISMATCH"})
        self.assertEqual(stops, [])

        # The sidecar owner can still stop the previous queue to clean up.
        self.assertTrue(service.stop()["ok"])
        self.assertEqual(stops, [True])


if __name__ == "__main__":
    unittest.main()
