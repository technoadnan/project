import os
import tempfile
import unittest
from contextlib import closing

from app.dashboard import dashboard
from app.db import SCHEMA, Full, NotFound, TooLate, connect
from app.reservations import cancel, reserve
from app.sessions import get_session, list_sessions

NOW, START = 1000.0, 5000.0


class ReservationTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = folder.name
        self.db = connect(self.path_db(capacity=3))
        self.addCleanup(self.db.close)

    def path_db(self, capacity):
        """A new database file with one session that has `capacity` places."""
        path = os.path.join(self.folder, f"{len(os.listdir(self.folder))}.db")
        with closing(connect(path)) as db:
            db.executescript(SCHEMA)
            db.execute("INSERT INTO sessions (id, title, starts_at, capacity) VALUES (1, 'Pottery', ?, ?)", (START, capacity))
        return path

    def test_reserve(self):
        answer = reserve(self.db, "ada", 1, NOW)
        self.assertTrue(answer["created"])
        self.assertEqual(answer["reservation"]["status"], "confirmed")
        self.assertEqual([r["title"] for r in dashboard(self.db, "ada", NOW)], ["Pottery"])

    def test_reserving_twice_returns_the_same_one(self):
        first = reserve(self.db, "ada", 1, NOW)
        second = reserve(self.db, "ada", 1, NOW + 5)
        self.assertFalse(second["created"])
        self.assertEqual(second["reservation"], first["reservation"])

    def test_full_session(self):
        for user in ("ada", "bob", "cy"):
            reserve(self.db, user, 1, NOW)
        with self.assertRaises(Full):
            reserve(self.db, "dee", 1, NOW)

    def test_answer_agrees_with_the_detail_page(self):
        answer = reserve(self.db, "ada", 1, NOW)
        self.assertEqual(answer["remaining"], get_session(self.db, 1)["remaining"])

    def test_cancelled_reservation_leaves_the_dashboard(self):
        made = reserve(self.db, "ada", 1, NOW)["reservation"]
        cancel(self.db, "ada", made["id"], NOW)
        self.assertEqual(dashboard(self.db, "ada", NOW), [])

    def test_too_late(self):
        made = reserve(self.db, "ada", 1, NOW)["reservation"]
        with self.assertRaises(TooLate):
            reserve(self.db, "bob", 1, START)
        with self.assertRaises(TooLate):
            cancel(self.db, "ada", made["id"], START)

    def test_unknown_ids(self):
        with self.assertRaises(NotFound):
            reserve(self.db, "ada", 99, NOW)
        with self.assertRaises(NotFound):
            cancel(self.db, "ada", 99, NOW)
        self.assertEqual([s["remaining"] for s in list_sessions(self.db, NOW)], [3])


if __name__ == "__main__":
    unittest.main()
