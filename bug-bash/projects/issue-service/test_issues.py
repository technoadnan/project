import unittest

from issues import Invalid, IssueService, NotFound, clean_issue


class IssueTests(unittest.TestCase):
    def setUp(self):
        self.service = IssueService({"website": {"ada": "editor", "bob": "viewer"}})

    def test_clean_issue(self):
        self.assertEqual(clean_issue({"title": "Broken link"}), {"title": "Broken link", "description": ""})
        with self.assertRaises(Invalid):
            clean_issue({"description": "no title"})

    def test_create_and_get(self):
        issue, created = self.service.create("ada", "website", {"title": "Broken link"})
        self.assertTrue(created)
        self.assertEqual(issue, {"id": 1, "project": "website", "title": "Broken link", "description": "",
                                 "status": "open", "version": 1, "author": "ada"})
        self.assertEqual(self.service.get("bob", "website", 1), issue)
        with self.assertRaises(NotFound):
            self.service.get("bob", "website", 2)

    def test_set_status(self):
        self.service.create("ada", "website", {"title": "Broken link"})
        issue = self.service.set_status("ada", "website", 1, "doing", version=1)
        self.assertEqual((issue["status"], issue["version"]), ("doing", 2))

    def test_unknown_project(self):
        with self.assertRaises(NotFound):
            self.service.list("ada", "nowhere")

    def test_pages(self):
        for number in range(5):
            self.service.create("ada", "website", {"title": f"Issue {number}"})
        first = self.service.list("bob", "website", limit=3)
        self.assertEqual([i["id"] for i in first["issues"]], [5, 4, 3])
        second = self.service.list("bob", "website", limit=3, cursor=first["next"])
        self.assertEqual(([i["id"] for i in second["issues"]], second["next"]), ([2, 1], None))


if __name__ == "__main__":
    unittest.main()
