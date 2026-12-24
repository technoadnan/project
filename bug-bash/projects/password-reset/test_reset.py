import unittest
from datetime import datetime, timedelta, timezone

from config import load_settings
from reset import InvalidCode, ResetService, UnknownUser, WeakPassword
from store import UserStore, new_user


class ResetTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 3, 1, 12, 0, tzinfo=timezone.utc)
        self.service = ResetService(UserStore([new_user("ada", "old-password")]),
                                    load_settings({"AUTH_URL": "https://auth.example.com"}), clock=lambda: self.now)

    def code(self):
        return self.service.request_reset("ada").split("code=")[1]

    def test_link(self):
        self.assertTrue(self.service.request_reset("ada").startswith("https://auth.example.com/reset?code="))

    def test_new_password(self):
        self.service.reset_password("ada", self.code(), "new-password")
        self.assertTrue(self.service.login("ada", "new-password"))
        self.assertFalse(self.service.login("ada", "old-password"))

    def test_code_expires(self):
        code = self.code()
        self.now += timedelta(seconds=31)
        with self.assertRaises(InvalidCode):
            self.service.reset_password("ada", code, "new-password")

    def test_code_works_once(self):
        code = self.code()
        self.service.reset_password("ada", code, "new-password")
        with self.assertRaises(InvalidCode):
            self.service.reset_password("ada", code, "other-password")

    def test_errors(self):
        with self.assertRaises(InvalidCode):
            self.service.reset_password("ada", "wrong", "new-password")
        with self.assertRaises(WeakPassword):
            self.service.reset_password("ada", self.code(), "short")
        with self.assertRaises(UnknownUser):
            self.service.request_reset("nobody")


if __name__ == "__main__":
    unittest.main()
