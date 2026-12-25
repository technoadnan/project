import os
import sqlite3
import tempfile
import unittest
from unittest import mock

from accounts import AccountStore, Invalid, NotFound, clean_amount, clean_id, clean_name, connection


class Base(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = folder.name
        self.path = os.path.join(self.folder, "test.db")
        self.store = AccountStore(self.path)

    def rows(self, query):
        db = sqlite3.connect(self.path)
        found = db.execute(query).fetchall()
        db.close()
        return found


class Checks(unittest.TestCase):
    """Checking input"""

    def test_names(self):
        """A name is trimmed and has 1 to 80 characters"""
        self.assertEqual([clean_name(name) for name in (" Ada ", "x" * 80, "李")], ["Ada", "x" * 80, "李"])
        for name in ("", "   ", "x" * 81, None, 5, ["Ada"]):
            with self.assertRaises(Invalid, msg=repr(name)):
                clean_name(name)

    def test_amounts(self):
        """An amount is a whole number of cents and not 0"""
        self.assertEqual([clean_amount(n) for n in (1, -1, 10**12, -10**12)], [1, -1, 10**12, -10**12])
        for amount in (0, 1.5, 2.0, "12", True, None, 10**12 + 1, -10**12 - 1, float("nan")):
            with self.assertRaises(Invalid, msg=repr(amount)):
                clean_amount(amount)

    def test_ids(self):
        """What can't be an id isn't found"""
        self.assertEqual(clean_id(7), 7)
        for account_id in (0, -1, "1", True, 1.0, None, 2**70):
            with self.assertRaises(NotFound, msg=repr(account_id)):
                clean_id(account_id)


class Storing(Base):
    """Storing"""

    def test_restart(self):
        """Accounts and payments survive a restart"""
        self.store.create("Ada")
        self.store.pay(1, 700)
        self.assertEqual(AccountStore(self.path).get(1), {"id": 1, "name": "Ada", "balance": 700})
        self.assertEqual(self.rows("SELECT account_id, amount FROM payments"), [(1, 700)])

    def test_ids_go_on(self):
        """Ids go on after a restart"""
        self.store.create("Ada")
        again = AccountStore(self.path)
        self.assertEqual([again.create("Bob")["id"], AccountStore(self.path).create("Bob")["id"]], [2, 3])
        self.assertEqual([again.pay(3, 5)["id"], AccountStore(self.path).pay(2, 5)["id"]], [1, 2])

    def test_undone_after_an_error(self):
        """An error undoes everything of the call"""
        with self.assertRaises(ZeroDivisionError):
            with connection(self.path) as db:
                db.execute("INSERT INTO accounts (name) VALUES ('Ada')")
                1 / 0
        self.assertEqual(self.rows("SELECT * FROM accounts"), [])

    def test_connections_are_closed(self):
        """Every connection is closed, also after an error"""
        opened, real = [], sqlite3.connect

        class Watched(sqlite3.Connection):
            closed = False

            def close(self):
                self.closed = True
                super().close()

        def connect(*args, **options):
            opened.append(real(*args, factory=Watched, **options))
            return opened[-1]

        with mock.patch("sqlite3.connect", connect):
            self.store.create("Ada")
            self.store.pay(1, 5)
            self.store.get(1)
            for call in (lambda: self.store.get(9), lambda: self.store.pay(9, 1)):
                try:
                    call()
                except Exception:
                    pass
        self.assertEqual((len(opened) >= 5, [db for db in opened if not db.closed]), (True, []))


class Balances(Base):
    """Balances"""

    def test_sum(self):
        """The balance is the sum of all payments, up and down"""
        self.store.create("Ada")
        self.store.create("Bob")
        for account_id, amount in ((1, 500), (2, 40), (1, -800), (1, 100)):
            self.store.pay(account_id, amount)
        self.assertEqual([self.store.get(n)["balance"] for n in (1, 2)], [-200, 40])

    def test_no_payments(self):
        """Without payments the balance is 0"""
        self.store.create("Ada")
        self.store.create("Bob")
        self.store.pay(2, 5)
        self.assertEqual(self.store.get(1), {"id": 1, "name": "Ada", "balance": 0})

    def test_other_process(self):
        """Payments of another process count"""
        other = AccountStore(self.path)
        self.store.create("Ada")
        self.store.pay(1, 100)
        self.assertEqual(self.store.get(1)["balance"], 100)
        other.pay(1, 50)
        self.assertEqual([self.store.get(1)["balance"], other.get(1)["balance"]], [150, 150])

    def test_two_files(self):
        """Two files have nothing in common"""
        other = AccountStore(os.path.join(self.folder, "other.db"))
        self.store.create("Ada")
        self.store.pay(1, 100)
        self.assertEqual(self.store.get(1)["balance"], 100)
        self.assertEqual(other.create("Bob")["id"], 1)
        other.pay(1, 7)
        self.assertEqual(other.get(1), {"id": 1, "name": "Bob", "balance": 7})

    def test_large_sums(self):
        """Large sums are exact"""
        self.store.create("Ada")
        for _ in range(9):
            self.store.pay(1, 10**12)
        self.store.pay(1, -1)
        self.assertEqual(self.store.get(1)["balance"], 8_999_999_999_999)


class Missing(Base):
    """Missing accounts"""

    def test_nothing_is_stored(self):
        """A payment without an account isn't stored"""
        with self.assertRaises(NotFound):
            self.store.pay(1, 100)
        self.assertEqual(self.rows("SELECT * FROM payments"), [])
        self.store.create("Ada")
        self.assertEqual(self.rows("SELECT * FROM payments"), [])

    def test_no_id_is_used(self):
        """A refused payment uses no id"""
        self.store.create("Ada")
        self.store.pay(1, 100)
        for account_id in (2, 3):
            try:
                self.store.pay(account_id, 100)
            except NotFound:
                pass
        with self.assertRaises(Invalid):
            self.store.pay(1, 0)
        self.assertEqual(self.store.pay(1, 100)["id"], 2)

    def test_strange_ids(self):
        """An id of another type finds nothing"""
        self.store.create("Ada")
        for account_id in ("1", True, 1.0, 2**70):
            for call in (lambda: self.store.get(account_id), lambda: self.store.pay(account_id, 5)):
                with self.assertRaises(NotFound, msg=repr(account_id)):
                    call()
