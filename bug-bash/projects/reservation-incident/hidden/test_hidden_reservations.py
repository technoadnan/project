import os
import shutil
import sqlite3
import tempfile
import unittest
from contextlib import closing

from app.api import create_app
from app.dashboard import dashboard
from app.db import SCHEMA, Full, NotFound, connect
from app.repair import repair
from app.reservations import cancel, reserve
from app.sessions import get_session, list_sessions
from racecheck import races

NOW, START = 1000.0, 5000.0


class Base(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.folder)
        self.count = 0
        self.db = self.open(self.make(capacity=3))

    def open(self, path):
        db = connect(path)
        self.addCleanup(db.close)
        return db

    def make(self, capacity=3, sql=None):
        self.count += 1
        path = os.path.join(self.folder, f"{self.count}.db")
        with closing(connect(path)) as db:
            db.executescript(SCHEMA)
            if sql:
                db.executescript(sql)
            else:
                db.execute("INSERT INTO sessions (id, title, starts_at, capacity) VALUES (1, 'Pottery', ?, ?)", (START, capacity))
        return path

    def confirmed(self, db, session_id=1):
        return db.execute("SELECT COUNT(*) FROM reservations WHERE session_id = ? AND status = 'confirmed'", (session_id,)).fetchone()[0]

    def counter(self, db, session_id=1):
        return db.execute("SELECT reserved FROM sessions WHERE id = ?", (session_id,)).fetchone()[0]

    def views(self, db):
        """Free places as each page shows them."""
        return {next(s["remaining"] for s in list_sessions(db, NOW) if s["id"] == 1), get_session(db, 1)["remaining"]}


class Reserving(Base):
    """Reserving a place"""

    def test_remaining_after(self):
        """The answer counts this reservation"""
        self.assertEqual([reserve(self.db, user, 1, NOW)["remaining"] for user in ("ada", "bob", "cy")], [2, 1, 0])

    def test_repeat_shows_the_truth(self):
        """Reserving again reports the places that are really left"""
        reserve(self.db, "ada", 1, NOW)
        reserve(self.db, "bob", 1, NOW)
        again = reserve(self.db, "ada", 1, NOW)
        self.assertEqual((again["created"], again["remaining"], self.confirmed(self.db)), (False, 1, 2))

    def test_book_again_after_cancelling(self):
        """After cancelling, a new reservation is made and the old one stays as history"""
        first = reserve(self.db, "ada", 1, NOW)["reservation"]
        cancel(self.db, "ada", first["id"], NOW + 1)
        again = reserve(self.db, "ada", 1, NOW + 2)
        self.assertTrue(again["created"])
        self.assertNotEqual(again["reservation"]["id"], first["id"])
        self.assertEqual((again["reservation"]["status"], again["remaining"], self.counter(self.db)), ("confirmed", 2, 1))
        old = self.db.execute("SELECT cancelled_at FROM reservations WHERE id = ?", (first["id"],)).fetchone()
        self.assertEqual(old["cancelled_at"], NOW + 1)

    def test_no_free_ride_after_cancelling(self):
        """Somebody who cancelled gets no place in a session that is full by now"""
        db = self.open(self.make(capacity=1))
        first = reserve(db, "ada", 1, NOW)["reservation"]
        cancel(db, "ada", first["id"], NOW)
        reserve(db, "bob", 1, NOW)
        with self.assertRaises(Full):
            reserve(db, "ada", 1, NOW)
        self.assertEqual(self.confirmed(db), 1)

    def test_all_or_nothing(self):
        """When a statement fails, nothing is left behind"""
        self.db.execute("CREATE TRIGGER fail BEFORE UPDATE ON sessions BEGIN SELECT RAISE(ABORT, 'disk full'); END")
        with self.assertRaises(sqlite3.Error):
            reserve(self.db, "ada", 1, NOW)
        self.assertEqual(self.confirmed(self.db), 0)


class Overlapping(Base):
    """Requests at the same moment"""

    def on(self, path, action):
        with closing(connect(path)) as db:
            return action(db)

    def test_last_place(self):
        """Two people want the last place: one gets it"""
        for path, a, b in races(lambda: self.make(capacity=1), lambda p: self.on(p, lambda db: reserve(db, "ada", 1, NOW)),
                                lambda p: self.on(p, lambda db: reserve(db, "bob", 1, NOW)), limit=60):
            with closing(connect(path)) as db:
                self.assertEqual((self.confirmed(db), self.counter(db)), (1, 1))
            self.assertEqual(sum(isinstance(r, Full) for r in (a, b)), 1)

    def test_double_click(self):
        """Two clicks by one person make one reservation"""
        for path, a, b in races(lambda: self.make(capacity=3), lambda p: self.on(p, lambda db: reserve(db, "ada", 1, NOW)),
                                lambda p: self.on(p, lambda db: reserve(db, "ada", 1, NOW)), limit=60):
            with closing(connect(path)) as db:
                self.assertEqual((self.confirmed(db), self.counter(db)), (1, 1))
            self.assertEqual(sorted([a["created"], b["created"]]), [False, True])


class Cancelling(Base):
    """Cancelling"""

    def setUp(self):
        super().setUp()
        self.mine = reserve(self.db, "ada", 1, NOW)["reservation"]["id"]
        reserve(self.db, "bob", 1, NOW)

    def test_status_and_time(self):
        """Sets the status and the time"""
        gone = cancel(self.db, "ada", self.mine, NOW + 5)
        self.assertEqual((gone["status"], gone["cancelled_at"]), ("cancelled", NOW + 5))
        self.assertEqual((self.confirmed(self.db), self.counter(self.db)), (1, 1))

    def test_twice(self):
        """A second cancel frees nothing and changes nothing"""
        first = cancel(self.db, "ada", self.mine, NOW + 5)
        second = cancel(self.db, "ada", self.mine, NOW + 9)
        self.assertEqual(second, first)
        self.assertEqual(self.counter(self.db), 1)

    def test_somebody_elses(self):
        """Another person's reservation looks like it doesn't exist"""
        with self.assertRaises(NotFound):
            cancel(self.db, "bob", self.mine, NOW)
        self.assertEqual(self.confirmed(self.db), 2)


class Pages(Base):
    """What the pages show"""

    def test_pages_agree(self):
        """List and detail page agree after reserving and cancelling"""
        ids = [reserve(self.db, user, 1, NOW)["reservation"]["id"] for user in ("ada", "bob")]
        self.assertEqual(self.views(self.db), {1})
        cancel(self.db, "ada", ids[0], NOW)
        self.assertEqual(self.views(self.db), {2})

    def test_dashboard(self):
        """The dashboard hides cancelled reservations and sorts by start time"""
        self.db.execute("INSERT INTO sessions (id, title, starts_at, capacity) VALUES (2, 'Choir', 3000, 5), (3, 'Past', 900, 5)")
        for session_id in (1, 2):
            reserve(self.db, "ada", session_id, NOW)
        self.db.execute("INSERT INTO reservations (session_id, user_id, status, created_at) VALUES (3, 'ada', 'confirmed', 1)")
        self.db.execute("INSERT INTO reservations (session_id, user_id, status, created_at, cancelled_at) "
                        "VALUES (2, 'ada', 'cancelled', 1, 2)")
        self.assertEqual([r["title"] for r in dashboard(self.db, "ada", NOW)], ["Choir", "Pottery"])

    def test_api_is_unchanged(self):
        """The HTTP API keeps its statuses and fields"""
        client = create_app(self.make(capacity=1), clock=lambda: NOW).client({"X-User": "ada"})
        made = client.post("/sessions/1/reservations")
        self.assertEqual((made.status_code, set(made.json())), (201, {"reservation", "created", "remaining"}))
        self.assertEqual(client.post("/sessions/1/reservations").status_code, 200)
        self.assertEqual(client.post("/sessions/1/reservations", headers={"X-User": "bob"}).json()["error"], "full")
        self.assertEqual(client.delete(f"/reservations/{made.json()['reservation']['id']}").json()["status"], "cancelled")
        self.assertEqual(client.get("/me/reservations").json(), {"reservations": []})


class Repairing(Base):
    """Repairing the live data"""

    def setUp(self):
        super().setUp()
        with open("data/production.sql", encoding="utf-8") as dump:
            self.db = self.open(self.make(sql=dump.read()))

    def rows(self):
        return [tuple(row) for table in ("sessions", "reservations", "repairs") for row in self.db.execute(f"SELECT * FROM {table}")]

    def test_rehearsal_changes_nothing(self):
        """A dry run reports the changes and leaves every row alone"""
        before = self.rows()
        report = repair(self.db, NOW)
        self.assertEqual((report["applied"], self.rows() == before, len(report["changes"]) > 0), (False, True, True))

    def test_rehearsal_predicts_the_real_run(self):
        """The real run makes exactly the changes the rehearsal reported"""
        rehearsed = repair(self.db, NOW)["changes"]
        self.assertEqual(repair(self.db, NOW, apply=True)["changes"], rehearsed)

    def test_rows_after_the_repair(self):
        """Statuses, duplicates and counters follow the rules"""
        repair(self.db, NOW, apply=True)
        left = [row["id"] for row in self.db.execute("SELECT id FROM reservations WHERE status = 'confirmed' ORDER BY id")]
        self.assertEqual(left, [1, 3, 4, 5, 6, 8, 9, 12, 13, 14, 16])
        self.assertEqual([row["reserved"] for row in self.db.execute("SELECT reserved FROM sessions ORDER BY id")], [3, 3, 1, 2, 2])

    def test_nothing_is_deleted(self):
        """Duplicates are cancelled and stay in the table, old cancellation times too"""
        repair(self.db, NOW, apply=True)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM reservations").fetchone()[0], 16)
        times = {row["id"]: row["cancelled_at"] for row in self.db.execute("SELECT * FROM reservations WHERE status = 'cancelled'")}
        self.assertEqual(times, {2: 1500, 7: 1700, 10: NOW, 11: NOW, 15: 1800})

    def test_second_run(self):
        """Running it again finds nothing to do"""
        repair(self.db, NOW, apply=True)
        before = self.rows()
        self.assertEqual(repair(self.db, NOW + 1, apply=True)["changes"], [])
        self.assertEqual(self.rows(), before)

    def test_records(self):
        """Every change is in the repairs table"""
        report = repair(self.db, NOW, apply=True)
        records = {(r["table_name"], r["row_id"], r["field"], r["before"], r["after"]) for r in self.db.execute("SELECT * FROM repairs")}
        self.assertEqual(records, {(c["table"], c["id"], c["field"], str(c["before"]), str(c["after"])) for c in report["changes"]})
        self.assertEqual(len(records), 7)

    def test_overbooked(self):
        """An overbooked session is reported and nobody loses a place"""
        self.assertEqual(repair(self.db, NOW, apply=True)["overbooked"], [2])
        self.assertEqual(self.confirmed(self.db, 2), 3)

    def test_failure_rolls_back(self):
        """When the repair fails halfway, nothing has changed"""
        self.db.execute("CREATE TRIGGER fail BEFORE UPDATE ON sessions BEGIN SELECT RAISE(ABORT, 'disk full'); END")
        before = self.rows()
        with self.assertRaises(sqlite3.Error):
            repair(self.db, NOW, apply=True)
        self.assertEqual(self.rows(), before)
