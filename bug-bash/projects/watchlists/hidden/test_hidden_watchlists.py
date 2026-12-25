import os
import sqlite3
import tempfile
import unittest
from unittest import mock

from racecheck import races
from watchlists import InvalidInput, NameTaken, NotFound, WatchlistService


class Base(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = folder.name
        self.path = os.path.join(folder.name, "test.db")
        self.service = WatchlistService(self.path)

    def again(self):
        """Another process: a new service on the same file."""
        return WatchlistService(self.path)


class Persistence(Base):
    """What is written stays"""

    def test_every_write_survives(self):
        """Another process sees every change"""
        self.service.create("ada", "Weekend", [1])
        self.assertEqual(self.again().get("ada", 1)["movies"], [1])
        self.service.add("ada", 1, 2)
        self.assertEqual(self.again().get("ada", 1)["movies"], [1, 2])
        self.service.remove("ada", 1, 1)
        self.assertEqual(self.again().get("ada", 1)["movies"], [2])
        self.service.delete("ada", 1)
        self.assertEqual(self.again().all("ada"), [])

    def test_rename_survives(self):
        """Another process sees the new name"""
        self.service.create("ada", "Weekend")
        self.service.rename("ada", 1, "Sunday")
        self.assertEqual(self.again().get("ada", 1)["name"], "Sunday")

    def test_changes_of_others_show_up(self):
        """A service sees what another one changed"""
        self.service.create("ada", "Weekend")
        self.again().add("ada", 1, 5)
        self.assertEqual(self.service.get("ada", 1)["movies"], [5])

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
            service = WatchlistService(self.path)
            service.create("ada", "Weekend", [1])
            for call in (lambda: service.get("ada", 9), lambda: service.create("ada", "Weekend"), lambda: service.delete("bob", 1)):
                try:
                    call()
                except Exception:
                    pass
        self.assertEqual([db for db in opened if not db.closed], [])


class Lists(Base):
    """Lists"""

    def test_new_lists_are_empty(self):
        """A new list has no movies, whatever was deleted before"""
        self.service.create("ada", "Old", [1, 2, 3])
        self.service.delete("ada", 1)
        self.assertEqual(self.service.create("bob", "New")["movies"], [])
        with sqlite3.connect(self.path) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM items").fetchone(), (0,))
        db.close()

    def test_names(self):
        """Names are trimmed and have 1 to 60 characters"""
        self.assertEqual(self.service.create("ada", "  Weekend\n")["name"], "Weekend")
        self.assertEqual(self.service.rename("ada", 1, " Sunday ")["name"], "Sunday")
        for name in ("", "   ", "x" * 61, None, 5, ["a"]):
            with self.assertRaises(InvalidInput, msg=repr(name)):
                self.service.create("ada", name)
            with self.assertRaises(InvalidInput, msg=repr(name)):
                self.service.rename("ada", 1, name)
        self.assertEqual(len(self.service.create("ada", "x" * 60)["name"]), 60)

    def test_same_name_for_two_people(self):
        """Two people can use the same name"""
        self.service.create("ada", "Weekend")
        self.assertEqual(self.service.create("bob", "Weekend")["owner"], "bob")
        self.service.create("bob", "Sunday")
        self.assertEqual(self.service.rename("ada", 1, "Sunday")["name"], "Sunday")

    def test_name_taken(self):
        """A name can be used once per owner"""
        self.service.create("ada", "Weekend")
        self.service.create("ada", "Sunday")
        for call in (lambda: self.service.create("ada", " Weekend"), lambda: self.service.rename("ada", 2, "Weekend")):
            with self.assertRaises(NameTaken):
                call()
        self.assertEqual([item["name"] for item in self.service.all("ada")], ["Weekend", "Sunday"])

    def test_rename_to_the_same_name(self):
        """A list can be renamed to the name it has"""
        self.service.create("ada", "Weekend", [3])
        self.assertEqual(self.service.rename("ada", 1, "Weekend"), {"id": 1, "owner": "ada", "name": "Weekend", "movies": [3]})

    def test_nothing_is_half_created(self):
        """One wrong movie, and there is no list"""
        for movies in ([1, 2, "x"], [1, 0], [None]):
            with self.assertRaises(InvalidInput):
                self.service.create("ada", "Weekend", movies)
        self.assertEqual(self.service.all("ada"), [])
        self.assertEqual(self.service.create("ada", "Weekend", iter([4, 4, 2]))["movies"], [4, 2])


class Movies(Base):
    """Movies on a list"""

    def test_add_twice(self):
        """Adding a movie again returns False"""
        self.service.create("ada", "Weekend", [1])
        self.assertEqual([self.service.add("ada", 1, movie) for movie in (1, 2, 2)], [False, True, False])
        self.assertEqual(self.service.get("ada", 1)["movies"], [1, 2])

    def test_remove_from_one_list(self):
        """Other lists keep the movie"""
        self.service.create("ada", "A", [1, 2])
        self.service.create("ada", "B", [1])
        self.service.create("bob", "C", [1])
        self.assertTrue(self.service.remove("ada", 1, 1))
        self.assertFalse(self.service.remove("ada", 1, 1))
        self.assertEqual([self.service.get("ada", 1)["movies"], self.service.get("ada", 2)["movies"],
                          self.service.get("bob", 3)["movies"]], [[2], [1], [1]])

    def test_ids(self):
        """Only whole numbers of at least 1 are movie ids"""
        self.service.create("ada", "Weekend")
        for movie in (0, -1, True, 4.0, "42", None):
            with self.assertRaises(InvalidInput, msg=repr(movie)):
                self.service.add("ada", 1, movie)
        self.assertEqual(self.service.get("ada", 1)["movies"], [])

    def test_order(self):
        """Movies come back in the order they were added"""
        self.service.create("ada", "Weekend", [30, 10])
        self.service.add("ada", 1, 20)
        self.service.remove("ada", 1, 30)
        self.service.add("ada", 1, 30)
        self.assertEqual(self.service.get("ada", 1)["movies"], [10, 20, 30])


class Privacy(Base):
    """Only the owner"""

    def test_every_method(self):
        """A stranger gets NotFound everywhere, and nothing changes"""
        before = self.service.create("ada", "Weekend", [1])
        calls = {"get": (), "rename": ("Mine",), "delete": (), "add": (2,), "remove": (1,)}
        for name, extra in calls.items():
            with self.assertRaises(NotFound, msg=name):
                getattr(self.service, name)("bob", 1, *extra)
        self.assertEqual((self.service.get("ada", 1), self.service.all("bob")), (before, []))


class SameMoment(Base):
    """Two requests at the same moment"""

    def fresh(self):
        path = os.path.join(self.folder, f"{len(os.listdir(self.folder))}.db")
        service = WatchlistService(path)
        service.create("ada", "First")
        return service

    def test_same_name(self):
        """One request gets the name, the other gets NameTaken"""
        for service, a, b in races(self.fresh, lambda s: s.create("ada", "Weekend"), lambda s: s.create("ada", "Weekend"), limit=40):
            self.assertEqual(sorted(type(r).__name__ for r in (a, b)), ["NameTaken", "dict"])
            self.assertEqual(len(service.all("ada")), 2)

    def test_same_movie(self):
        """One request adds the movie, the other finds it there"""
        for service, a, b in races(self.fresh, lambda s: s.add("ada", 1, 7), lambda s: s.add("ada", 1, 7), limit=40):
            self.assertEqual({a, b}, {True, False})
            self.assertEqual(service.get("ada", 1)["movies"], [7])
