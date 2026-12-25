import os
import random
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

from config import ConfigError, load_settings
from reset import InvalidCode, ResetService, UnknownUser, WeakPassword, is_expired
from store import UserStore, new_user

NOON = datetime(2026, 3, 1, 12, 0, tzinfo=timezone.utc)


class Base(unittest.TestCase):
    def setUp(self):
        self.now = NOON
        self.store = UserStore([new_user("ada", "old-password"), new_user("bob", "old-password")])
        self.service = self.new_service()

    def new_service(self):
        return ResetService(self.store, load_settings({"AUTH_URL": "https://auth.test"}), clock=lambda: self.now)

    def code(self, user="ada", service=None):
        return (service or self.service).request_reset(user).split("code=")[1]

    def refused(self, user, code, service=None):
        with self.assertRaises(InvalidCode):
            (service or self.service).reset_password(user, code, "new-password")


class Settings(Base):
    """Settings"""

    def test_address(self):
        """Scheme, port and path of the address stay"""
        for url, expected in (("https://auth.test", "https://auth.test"), ("https://auth.test/", "https://auth.test"),
                              ("http://localhost:8080/Accounts/", "http://localhost:8080/Accounts"),
                              ("https://auth.test/reset", "https://auth.test/reset")):
            self.assertEqual(load_settings({"AUTH_URL": url}).auth_url, expected)

    def test_missing(self):
        """A missing address stops the service from starting"""
        for env in ({}, {"AUTH_URL": ""}, {"AUTH_URL": "   "}):
            with self.assertRaises(ConfigError, msg=repr(env)):
                load_settings(env)

    def test_read_once(self):
        """A running service keeps the address it started with"""
        with mock.patch.dict(os.environ, {"AUTH_URL": "https://one.test"}):
            first = ResetService(self.store)
            os.environ["AUTH_URL"] = "https://two.test/x"
            second = ResetService(self.store)
            self.assertTrue(first.request_reset("ada").startswith("https://one.test/reset?code="))
            self.assertTrue(second.request_reset("ada").startswith("https://two.test/x/reset?code="))


class Time(Base):
    """Time"""

    def test_edge(self):
        """A code works up to 30 seconds, and not at exactly 30"""
        code = self.code()
        self.now += timedelta(seconds=30)
        self.refused("ada", code)
        self.now -= timedelta(microseconds=1)
        self.service.reset_password("ada", code, "new-password")

    def test_later_days(self):
        """A code doesn't come back to life after a day"""
        code = self.code()
        for wait in (timedelta(seconds=31), timedelta(days=1), timedelta(days=1, seconds=10), timedelta(days=30, seconds=29)):
            self.now = NOON + wait
            self.refused("ada", code)

    def test_offsets(self):
        """Times with an offset are converted"""
        for created_at, expired in (("2026-03-01T13:59:45+02:00", False), ("2026-03-01T06:59:45-05:00", False),
                                    ("2026-03-01T11:59:45+00:00", False), ("2026-03-01T11:59:45+02:00", True)):
            self.assertEqual(is_expired(created_at, NOON), expired, created_at)

    def test_rows_from_the_old_system(self):
        """A stored time without an offset means UTC"""
        for seconds, works in ((29, True), (30, False)):
            user = self.store.load("ada")
            user["reset"] = {"code": "old-code", "created_at": (NOON - timedelta(seconds=seconds)).replace(tzinfo=None).isoformat()}
            self.store.save(user)
            if works:
                self.service.reset_password("ada", "old-code", "new-password")
            else:
                self.refused("ada", "old-code")

    def test_other_clocks(self):
        """The clock may run in another time zone"""
        code = self.code()
        self.now = (NOON + timedelta(seconds=20)).astimezone(timezone(timedelta(hours=9)))
        self.service.reset_password("ada", code, "new-password")


class Codes(Base):
    """Codes"""

    def test_random(self):
        """Codes are different and don't come from the `random` module or the clock"""
        codes = set()
        for _ in range(60):
            random.seed(42)
            codes.add(self.code())
        self.assertEqual(len(codes), 60)
        self.assertGreaterEqual(min(map(len, codes)), 8)

    def test_one_user(self):
        """A code of one user is useless for another"""
        ada, bob = self.code("ada"), self.code("bob")
        self.refused("bob", ada)
        self.service.reset_password("bob", bob, "new-password")

    def test_newest(self):
        """A new code replaces the earlier one"""
        first, second = self.code(), self.code()
        self.refused("ada", first)
        self.service.reset_password("ada", second, "new-password")

    def test_once(self):
        """A used code is gone, also for another instance of the service"""
        code = self.code()
        self.service.reset_password("ada", code, "new-password")
        self.refused("ada", code)
        self.refused("ada", code, self.new_service())
        self.assertIsNone(self.store.load("ada")["reset"])

    def test_no_code(self):
        """Without a request, no code works"""
        for code in (None, "", "None"):
            self.refused("ada", code)


class Changes(Base):
    """What is saved"""

    def test_password_is_saved(self):
        """The new password is in the store"""
        self.service.reset_password("ada", self.code(), "new-password")
        other = self.new_service()
        self.assertEqual([other.login("ada", p) for p in ("new-password", "old-password")], [True, False])
        self.assertTrue(other.login("bob", "old-password"))

    def test_code_from_another_instance(self):
        """A second instance on the same store accepts the code"""
        code = self.code()
        self.new_service().reset_password("ada", code, "new-password")
        self.assertTrue(self.service.login("ada", "new-password"))

    def test_failed_tries(self):
        """A wrong code or a weak password changes nothing"""
        code = self.code()
        before = self.store.load("ada")
        self.refused("ada", "wrong")
        for password in ("1234567", "", None):
            with self.assertRaises(WeakPassword):
                self.service.reset_password("ada", code, password)
        with self.assertRaises(UnknownUser):
            self.service.reset_password("nobody", code, "new-password")
        self.assertEqual(self.store.load("ada"), before)
        self.service.reset_password("ada", code, "new-password")
