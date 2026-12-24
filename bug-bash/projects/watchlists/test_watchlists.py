import os
import tempfile
import unittest

from watchlists import InvalidInput, NameTaken, NotFound, WatchlistService


class WatchlistTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.service = WatchlistService(os.path.join(folder.name, "test.db"))

    def test_create_and_get(self):
        created = self.service.create("ada", "Weekend", [7, 42])
        self.assertEqual(created, {"id": 1, "owner": "ada", "name": "Weekend", "movies": [7, 42]})
        self.assertEqual(self.service.get("ada", 1), created)
        self.assertEqual(self.service.all("ada"), [created])

    def test_rename(self):
        self.service.create("ada", "Weekend")
        self.assertEqual(self.service.rename("ada", 1, "Sunday")["name"], "Sunday")
        self.assertEqual(self.service.get("ada", 1)["name"], "Sunday")

    def test_movies(self):
        self.service.create("ada", "Weekend")
        self.assertTrue(self.service.add("ada", 1, 42))
        self.assertFalse(self.service.add("ada", 1, 42))
        self.assertTrue(self.service.remove("ada", 1, 42))
        self.assertFalse(self.service.remove("ada", 1, 42))

    def test_delete(self):
        self.service.create("ada", "Weekend")
        self.service.delete("ada", 1)
        with self.assertRaises(NotFound):
            self.service.get("ada", 1)

    def test_errors(self):
        self.service.create("ada", "Weekend")
        with self.assertRaises(NameTaken):
            self.service.create("ada", "Weekend")
        with self.assertRaises(InvalidInput):
            self.service.create("ada", "")
        with self.assertRaises(NotFound):
            self.service.add("ada", 99, 1)


if __name__ == "__main__":
    unittest.main()
