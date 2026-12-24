import unittest

from issues import (BadMove, Forbidden, Invalid, IssueError, IssueService, KeyReused, NotFound, VersionConflict, clean_issue)
from racecheck import races

MEMBERS = {"website": {"ada": "editor", "bob": "viewer", "cy": "editor"}, "secret": {"cy": "editor"}}


class Base(unittest.TestCase):
    def setUp(self):
        self.service = IssueService(MEMBERS)

    def add(self, count=1, project="website", user="cy"):
        return [self.service.create(user, project, {"title": f"Issue {n}"})[0]["id"] for n in range(count)]


class Fields(unittest.TestCase):
    """Fields of a new issue"""

    def test_title(self):
        """A title is trimmed and has 1 to 120 characters"""
        self.assertEqual(clean_issue({"title": "  Broken link \n"})["title"], "Broken link")
        self.assertEqual(len(clean_issue({"title": " " + "x" * 120})["title"]), 120)
        for title in ("", "   ", "x" * 121, None, 7, ["a"]):
            with self.assertRaises(Invalid, msg=repr(title)):
                clean_issue({"title": title})

    def test_description(self):
        """A description is text of up to 5000 characters"""
        self.assertEqual(clean_issue({"title": "a", "description": "x" * 5000})["description"], "x" * 5000)
        for description in ("x" * 5001, None, 5):
            with self.assertRaises(Invalid):
                clean_issue({"title": "a", "description": description})

    def test_unknown_field(self):
        """A misspelled field isn't ignored"""
        with self.assertRaises(Invalid):
            clean_issue({"title": "a", "descripton": "typo"})
        with self.assertRaises(Invalid):
            clean_issue("a title")


class Access(Base):
    """Who may do what"""

    def test_outsiders(self):
        """An outsider can't tell a private project from one that doesn't exist"""
        self.add(project="secret")
        for project in ("secret", "nowhere"):
            for call in (lambda p: self.service.create("ada", p, {"title": "a"}), lambda p: self.service.get("ada", p, 1),
                         lambda p: self.service.set_status("ada", p, 1, "doing", 1), lambda p: self.service.list("ada", p)):
                with self.assertRaises(NotFound, msg=project):
                    call(project)

    def test_viewers(self):
        """Viewers read and don't write"""
        self.add()
        self.assertEqual(self.service.get("bob", "website", 1)["id"], 1)
        with self.assertRaises(Forbidden):
            self.service.create("bob", "website", {"title": "a"})
        with self.assertRaises(Forbidden):
            self.service.set_status("bob", "website", 1, "doing", 1)
        with self.assertRaises(Forbidden):
            self.service.create("bob", "website", {"title": ""})

    def test_ids_from_another_project(self):
        """An issue can only be reached through its own project"""
        self.add(project="secret")
        with self.assertRaises(NotFound):
            self.service.get("ada", "website", 1)
        with self.assertRaises(NotFound):
            self.service.set_status("ada", "website", 1, "doing", 1)
        self.assertEqual(self.service.list("ada", "website")["issues"], [])


class Retries(Base):
    """Creating with a key"""

    def test_retry(self):
        """The same request again returns the first issue"""
        first, created = self.service.create("ada", "website", {"title": "Broken link"}, key="k")
        for data in ({"title": "Broken link"}, {"title": " Broken link ", "description": ""}):
            self.assertEqual(self.service.create("ada", "website", data, key="k"), (first, False))
        self.assertEqual((created, len(self.service.list("ada", "website")["issues"])), (True, 1))

    def test_retry_after_a_change(self):
        """A late retry gets the first answer, not the current state"""
        first, _ = self.service.create("ada", "website", {"title": "a"}, key="k")
        self.service.set_status("ada", "website", 1, "doing", 1)
        self.assertEqual(self.service.create("ada", "website", {"title": "a"}, key="k")[0], first)

    def test_other_data(self):
        """The same key with other data is refused"""
        self.service.create("ada", "website", {"title": "a"}, key="k")
        for data in ({"title": "b"}, {"title": "a", "description": "more"}):
            with self.assertRaises(KeyReused):
                self.service.create("ada", "website", data, key="k")
        self.assertEqual(len(self.service.list("ada", "website")["issues"]), 1)

    def test_keys_belong_to_a_user_and_project(self):
        """Keys of other users and projects don't matter"""
        self.service.create("cy", "website", {"title": "a"}, key="k")
        self.assertEqual(self.service.create("ada", "website", {"title": "a"}, key="k")[1], True)
        self.assertEqual(self.service.create("cy", "secret", {"title": "b"}, key="k")[1], True)

    def test_failed_request(self):
        """A request that failed doesn't use up its key or an id"""
        with self.assertRaises(Invalid):
            self.service.create("ada", "website", {"title": ""}, key="k")
        issue, created = self.service.create("ada", "website", {"title": "a"}, key="k")
        self.assertEqual((issue["id"], created), (1, True))

    def test_without_a_key(self):
        """Without a key every request creates an issue"""
        self.assertEqual(self.add(3), [1, 2, 3])


class Moving(Base):
    """Changing the status"""

    def move(self, *steps):
        self.add()
        for version, status in enumerate(steps, 1):
            self.service.set_status("ada", "website", 1, status, version)

    def test_old_version(self):
        """An old or made-up version changes nothing"""
        self.move("doing")
        before = self.service.get("ada", "website", 1)
        for version in (1, 3, None):
            with self.assertRaises(VersionConflict):
                self.service.set_status("ada", "website", 1, "done", version)
        self.assertEqual(self.service.get("ada", "website", 1), before)

    def test_moves(self):
        """Only the moves in the README are possible"""
        paths = {(): {"doing"}, ("doing",): {"done", "open"}, ("doing", "done"): {"open"}}
        for steps, allowed in paths.items():
            for status in ("open", "doing", "done"):
                self.service = IssueService(MEMBERS)
                self.move(*steps)
                if status in allowed:
                    self.assertEqual(self.service.set_status("ada", "website", 1, status, len(steps) + 1)["status"], status)
                else:
                    with self.assertRaises(BadMove, msg=(steps, status)):
                        self.service.set_status("ada", "website", 1, status, len(steps) + 1)

    def test_unknown_status(self):
        """A status that doesn't exist is invalid"""
        self.add()
        with self.assertRaises(Invalid):
            self.service.set_status("ada", "website", 1, "closed", 1)

    def test_version_comes_first(self):
        """Somebody with old data hears about the version first"""
        self.move("doing", "done")
        with self.assertRaises(VersionConflict):
            self.service.set_status("ada", "website", 1, "doing", 1)


class Paging(Base):
    """Pages"""

    def ids(self, page):
        return [issue["id"] for issue in page["issues"]]

    def test_new_issues_while_paging(self):
        """New issues don't shift the next page"""
        self.add(5)
        first = self.service.list("bob", "website", limit=2)
        self.add(2)
        second = self.service.list("bob", "website", limit=2, cursor=first["next"])
        self.assertEqual((self.ids(first), self.ids(second)), ([5, 4], [3, 2]))

    def test_other_projects_are_skipped(self):
        """Pages hold only issues of the project"""
        self.add(2), self.add(3, project="secret"), self.add(2)
        first = self.service.list("bob", "website", limit=3)
        self.assertEqual(self.ids(first), [7, 6, 2])
        self.assertEqual(self.ids(self.service.list("bob", "website", limit=3, cursor=first["next"])), [1])

    def test_full_last_page(self):
        """A full last page has no `next`"""
        self.add(4)
        first = self.service.list("bob", "website", limit=2)
        self.assertIsNotNone(first["next"])
        self.assertIsNone(self.service.list("bob", "website", limit=2, cursor=first["next"])["next"])
        self.assertIsNone(self.service.list("bob", "website", limit=4)["next"])

    def test_page_input(self):
        """Wrong limits and broken cursors are invalid"""
        self.add(3)
        for limit in (0, -1, 101, True, "5", None):
            with self.assertRaises(Invalid, msg=repr(limit)):
                self.service.list("bob", "website", limit=limit)
        for cursor in ("", "garbage", "-1", "²", 7):
            with self.assertRaises(Invalid, msg=repr(cursor)):
                self.service.list("bob", "website", cursor=cursor)

    def test_no_issues(self):
        """An empty project gives an empty page"""
        self.assertEqual(self.service.list("bob", "website"), {"issues": [], "next": None})


class State(Base):
    """Copies and requests at the same moment"""

    def test_copies(self):
        """Changing what the service returned changes nothing"""
        first, _ = self.service.create("ada", "website", {"title": "a"}, key="k")
        first["title"] = "hacked"
        for issue in (self.service.get("ada", "website", 1), self.service.list("ada", "website")["issues"][0],
                      self.service.create("ada", "website", {"title": "a"}, key="k")[0],
                      self.service.set_status("ada", "website", 1, "doing", 1)):
            self.assertEqual(issue["title"], "a")
            issue["title"] = "hacked"
        self.assertEqual(self.service.get("ada", "website", 1)["title"], "a")
        self.assertEqual(self.service.create("ada", "website", {"title": "a"}, key="k")[0]["title"], "a")

    def test_retry_at_the_same_moment(self):
        """Two requests with one key make one issue"""
        send = lambda s: s.create("ada", "website", {"title": "a"}, key="k")
        for service, a, b in races(lambda: IssueService(MEMBERS), send, send, limit=80):
            self.assertEqual(len(service.list("ada", "website")["issues"]), 1)
            self.assertEqual(a[0], b[0])
            self.assertEqual({a[1], b[1]}, {True, False})

    def test_two_creates(self):
        """Two different issues at the same moment get two ids"""
        for service, a, b in races(lambda: IssueService(MEMBERS), lambda s: s.create("ada", "website", {"title": "a"}),
                                   lambda s: s.create("cy", "website", {"title": "b"}), limit=80):
            self.assertEqual(sorted([a[0]["id"], b[0]["id"]]), [1, 2])

    def test_two_moves(self):
        """Two changes based on one version: one wins, the other gets VersionConflict"""
        def setup():
            service = IssueService(MEMBERS)
            service.create("ada", "website", {"title": "a"})
            service.set_status("ada", "website", 1, "doing", 1)
            return service

        for service, a, b in races(setup, lambda s: s.set_status("ada", "website", 1, "done", 2),
                                   lambda s: s.set_status("cy", "website", 1, "open", 2), limit=80):
            self.assertEqual(sum(isinstance(r, IssueError) for r in (a, b)), 1)
            self.assertEqual(service.get("ada", "website", 1)["version"], 3)
