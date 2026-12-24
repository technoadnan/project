import os
import tempfile
import unittest

from accounts import AccountStore, Invalid, NotFound


class AccountTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = os.path.join(folder.name, "test.db")

    def test_create(self):
        self.assertEqual(AccountStore(self.path).create("Ada"), {"id": 1, "name": "Ada", "balance": 0})

    def test_checks(self):
        store = AccountStore(self.path)
        with self.assertRaises(Invalid):
            store.create("")
        with self.assertRaises(Invalid):
            store.pay(1, 0)

    def test_missing_account(self):
        with self.assertRaises(NotFound):
            AccountStore(self.path).get(1)


if __name__ == "__main__":
    unittest.main()
