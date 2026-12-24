import unittest

from comments import CommentService, NotFound, clean
from racecheck import races, run_threads


class Validation(unittest.TestCase):
    """Input validation"""

    def test_trims(self):
        """Removes spaces and line breaks around the text"""
        self.assertEqual(clean("  hi there \n", "text", 20), "hi there")

    def test_blank(self):
        """A text of only spaces is blank"""
        for value in ("", "   ", "\n\t "):
            with self.assertRaises(ValueError, msg=repr(value)):
                clean(value, "text", 20)

    def test_limit(self):
        """Exactly `limit` characters is allowed, one more is not"""
        self.assertEqual(len(clean("x" * 500, "text", 500)), 500)
        self.assertEqual(clean(" " * 9 + "x" * 5, "text", 5), "xxxxx")
        with self.assertRaises(ValueError):
            clean("x" * 501, "text", 500)

    def test_types(self):
        """Rejects values that are not strings"""
        for value in (None, 5, True, ["a"], b"bytes"):
            with self.assertRaises(ValueError, msg=repr(value)):
                clean(value, "text", 50)

    def test_message_names_the_field(self):
        """The error names the field"""
        with self.assertRaisesRegex(ValueError, "author"):
            clean("", "author", 50)

    def test_service_uses_it(self):
        """Comments and replies are both checked"""
        service = CommentService(lambda: 0.0)
        service.add_comment("p", "ada", "ok")
        for call in (lambda: service.add_comment("p", "  ", "text"), lambda: service.add_comment("p", "ada", "x" * 501),
                     lambda: service.add_reply(1, "ada", "\n"), lambda: service.add_reply(1, "a" * 51, "text")):
            with self.assertRaises(ValueError):
                call()
        self.assertEqual(service.get_thread("p")[0]["replies"], [])
        self.assertEqual(len(service.get_thread("p")), 1)


class Ids(unittest.TestCase):
    """Ids and relationships"""

    def setUp(self):
        self.service = CommentService(lambda: 7.0)

    def test_across_posts(self):
        """Comment ids are unique across all posts"""
        ids = [self.service.add_comment(post, "ada", "hi")["id"] for post in ("a", "b", "a", "c")]
        self.assertEqual(ids, [1, 2, 3, 4])

    def test_reply_goes_to_the_right_comment(self):
        """A reply lands under its own comment, not one with the same number elsewhere"""
        self.service.add_comment("a", "ada", "one")
        second = self.service.add_comment("b", "ada", "two")
        self.service.add_reply(second["id"], "bob", "to two")
        self.assertEqual(self.service.get_thread("a")[0]["replies"], [])
        self.assertEqual(self.service.get_thread("b")[0]["replies"][0]["text"], "to two")

    def test_replies_count_separately(self):
        """Reply ids have their own counter"""
        first = self.service.add_comment("a", "ada", "one")["id"]
        replies = [self.service.add_reply(first, "bob", "r")["id"] for _ in range(2)]
        second = self.service.add_comment("a", "ada", "two")["id"]
        self.assertEqual((replies, second), ([1, 2], 2))

    def test_unknown_comment(self):
        """Replying to an unknown comment raises NotFound"""
        with self.assertRaises(NotFound):
            self.service.add_reply(99, "bob", "hello?")

    def test_two_levels_only(self):
        """The id of a reply can't be replied to"""
        self.service.add_comment("a", "ada", "one")
        self.service.add_reply(1, "bob", "r1")
        self.service.add_reply(1, "bob", "r2")
        with self.assertRaises(NotFound):
            self.service.add_reply(2, "cy", "to a reply")

    def test_failed_calls_use_no_id(self):
        """A failed call uses up no id"""
        self.service.add_comment("a", "ada", "one")
        with self.assertRaises(Exception):
            self.service.add_reply(99, "bob", "nope")
        with self.assertRaises(ValueError):
            self.service.add_comment("a", "ada", "")
        self.assertEqual(self.service.add_reply(1, "bob", "yes")["id"], 1)
        self.assertEqual(self.service.add_comment("a", "ada", "two")["id"], 2)


class Threads(unittest.TestCase):
    """Reading threads"""

    def test_order_with_a_bad_clock(self):
        """Creation order survives a clock that jumps back"""
        times = iter([50.0, 10.0, 10.0, 30.0, 5.0])
        service = CommentService(lambda: next(times))
        for text in ("first", "second", "third"):
            service.add_comment("p", "ada", text)
        service.add_reply(1, "bob", "r1")
        service.add_reply(1, "bob", "r2")
        thread = service.get_thread("p")
        self.assertEqual([c["text"] for c in thread], ["first", "second", "third"])
        self.assertEqual([r["text"] for r in thread[0]["replies"]], ["r1", "r2"])

    def test_returned_comment_is_a_copy(self):
        """Changing a returned comment or reply changes nothing"""
        service = CommentService(lambda: 0.0)
        service.add_comment("p", "ada", "original")["text"] = "hacked"
        service.add_reply(1, "bob", "reply")["text"] = "hacked"
        thread = service.get_thread("p")
        self.assertEqual((thread[0]["text"], thread[0]["replies"][0]["text"]), ("original", "reply"))

    def test_returned_thread_is_a_copy(self):
        """Changing a returned thread changes nothing, nested replies included"""
        service = CommentService(lambda: 0.0)
        service.add_comment("p", "ada", "original")
        service.add_reply(1, "bob", "reply")
        thread = service.get_thread("p")
        thread[0]["replies"].clear()
        thread[0]["author"] = "mallory"
        thread.append("junk")
        again = service.get_thread("p")
        self.assertEqual((len(again), again[0]["author"], len(again[0]["replies"])), (1, "ada", 1))

    def test_older_snapshot_stays_the_same(self):
        """A thread returned earlier doesn't grow later"""
        service = CommentService(lambda: 0.0)
        service.add_comment("p", "ada", "one")
        before = service.get_thread("p")
        service.add_comment("p", "ada", "two")
        service.add_reply(1, "bob", "late")
        self.assertEqual((len(before), before[0]["replies"]), (1, []))

    def test_unknown_post(self):
        """A post without comments gives a fresh empty list"""
        service = CommentService(lambda: 0.0)
        service.get_thread("quiet").append("junk")
        self.assertEqual(service.get_thread("quiet"), [])

    def test_instances_are_separate(self):
        """Two services share nothing"""
        one, two = CommentService(lambda: 0.0), CommentService(lambda: 0.0)
        one.add_comment("p", "ada", "hi")
        self.assertEqual(two.get_thread("p"), [])
        self.assertEqual(two.add_comment("p", "bob", "hi")["id"], 1)


class Concurrency(unittest.TestCase):
    """Concurrent requests"""

    def test_comments_at_once(self):
        """Two comments at the same moment get different ids and are both kept"""
        for service, a, b in races(lambda: CommentService(lambda: 0.0),
                                   lambda s: s.add_comment("p", "ada", "a"), lambda s: s.add_comment("p", "bob", "b")):
            self.assertEqual(sorted([a["id"], b["id"]]), [1, 2])
            self.assertEqual({c["text"] for c in service.get_thread("p")}, {"a", "b"})

    def test_replies_at_once(self):
        """Two replies at the same moment get different ids"""
        def setup():
            service = CommentService(lambda: 0.0)
            service.add_comment("p", "ada", "start")
            return service

        for service, a, b in races(setup, lambda s: s.add_reply(1, "bob", "a"), lambda s: s.add_reply(1, "cy", "b")):
            self.assertEqual(sorted([a["id"], b["id"]]), [1, 2])
            self.assertEqual(len(service.get_thread("p")[0]["replies"]), 2)

    def test_many(self):
        """Forty threads get forty ids"""
        service = CommentService(lambda: 0.0)
        ids = run_threads(*[lambda i=i: service.add_comment(f"p{i % 4}", "ada", str(i))["id"] for i in range(40)])
        self.assertEqual(sorted(ids), list(range(1, 41)))
