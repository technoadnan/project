import unittest

from comments import CommentService, clean


class Clock:
    """Ticks one second per call."""

    def __init__(self):
        self.now = 0.0

    def __call__(self):
        self.now += 1
        return self.now


class CommentTests(unittest.TestCase):
    def setUp(self):
        self.service = CommentService(Clock())

    def test_clean_checks_length(self):
        self.assertEqual(clean("hello", "text", 5), "hello")
        with self.assertRaises(ValueError):
            clean("hello!", "text", 5)
        with self.assertRaises(ValueError):
            clean("", "text", 5)

    def test_add_comment(self):
        comment = self.service.add_comment("p1", "ada", "First")
        self.assertEqual(comment, {"id": 1, "post_id": "p1", "author": "ada", "text": "First",
                                   "created_at": 1.0, "replies": []})

    def test_thread_with_a_reply(self):
        comment = self.service.add_comment("p1", "ada", "First")
        self.service.add_reply(comment["id"], "bob", "Agreed")
        thread = self.service.get_thread("p1")
        self.assertEqual([c["text"] for c in thread], ["First"])
        self.assertEqual([r["text"] for r in thread[0]["replies"]], ["Agreed"])

    def test_posts_are_separate(self):
        self.service.add_comment("p1", "ada", "One")
        self.service.add_comment("p2", "ada", "Two")
        self.assertEqual([c["text"] for c in self.service.get_thread("p2")], ["Two"])
        self.assertEqual(self.service.get_thread("p3"), [])


if __name__ == "__main__":
    unittest.main()
