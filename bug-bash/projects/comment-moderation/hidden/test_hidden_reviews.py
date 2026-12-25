import unittest

from racecheck import races
from reviews import Blocked, CheckerDown, InvalidText, NotAllowed, NotFound, Rejected, ReviewService


class Checker:
    """Refuses texts with "awful", fails while `mode` is set, and remembers what it saw."""

    def __init__(self):
        self.seen, self.mode = [], None

    def __call__(self, text):
        self.seen.append(text)
        if self.mode == "raise":
            raise TimeoutError("no answer")
        if self.mode is not None:
            return self.mode
        return "awful" not in text


class Base(unittest.TestCase):
    def setUp(self):
        self.checker = Checker()
        self.service = ReviewService(self.checker)

    def refuse(self, user="ada", times=1):
        for _ in range(times):
            with self.assertRaises(Rejected):
                self.service.create(user, "p", "awful")


class Order(Base):
    """Order of the checks"""

    def test_invalid_text_never_reaches_the_checker(self):
        """An invalid text costs nothing"""
        for text in ("", "  \n", "awful" * 201, None, 7):
            with self.assertRaises(InvalidText, msg=repr(text)[:20]):
                self.service.create("ada", "p", text)
        self.assertEqual((self.checker.seen, self.service.strikes("ada")), ([], 0))

    def test_checker_sees_what_is_stored(self):
        """The checker gets the whole trimmed text"""
        text = "x" * 900 + " fine"
        self.service.create("ada", "p", f"  {text}  ")
        self.assertEqual(self.checker.seen, [text])
        with self.assertRaises(Rejected):
            self.service.create("ada", "p", "y" * 900 + " awful")

    def test_blocked_users_never_reach_the_checker(self):
        """A blocked user is refused before the checker is asked"""
        self.refuse(times=3)
        self.checker.seen.clear()
        with self.assertRaises(Blocked):
            self.service.create("ada", "p", "nice")
        self.assertEqual(self.checker.seen, [])

    def test_only_the_author(self):
        """Somebody else can't edit, and the checker isn't asked"""
        self.service.create("ada", "p", "nice")
        self.checker.seen.clear()
        with self.assertRaises(NotAllowed):
            self.service.edit("bob", 1, "awful")
        self.assertEqual((self.checker.seen, self.service.strikes("bob"), self.service.get(1)["text"]), ([], 0, "nice"))

    def test_unknown_review(self):
        """Editing a review that doesn't exist raises NotFound"""
        with self.assertRaises(NotFound):
            self.service.edit("ada", 9, "nice")


class Strikes(Base):
    """Strikes and blocking"""

    def test_third_strike_blocks(self):
        """The third rejection blocks, the second doesn't"""
        self.refuse(times=2)
        self.service.create("ada", "p", "nice")
        self.refuse()
        with self.assertRaises(Blocked):
            self.service.create("ada", "p", "nice")
        self.assertEqual(self.service.strikes("ada"), 3)
        self.service.create("bob", "p", "nice")

    def test_accepted_reviews_keep_strikes(self):
        """Accepted reviews and edits don't reset the strikes"""
        self.refuse()
        self.service.create("ada", "p", "nice")
        self.service.edit("ada", 1, "nicer")
        self.assertEqual(self.service.strikes("ada"), 1)

    def test_rejected_edits_count(self):
        """A rejected edit is a strike and leaves the review as it was"""
        before = self.service.create("ada", "p", "nice")
        with self.assertRaises(Rejected):
            self.service.edit("ada", 1, "now awful")
        self.assertEqual((self.service.strikes("ada"), self.service.get(1)), (1, before))

    def test_blocked_users_cannot_edit(self):
        """A blocked user can't edit either"""
        self.service.create("ada", "p", "nice")
        self.refuse(times=3)
        with self.assertRaises(Blocked):
            self.service.edit("ada", 1, "nicer")
        self.assertEqual(self.service.get(1)["text"], "nice")


class Outage(Base):
    """When the checker fails"""

    def test_nothing_is_published(self):
        """A failing checker publishes nothing, for new reviews and edits"""
        before = self.service.create("ada", "p", "nice")
        for mode in ("raise", "maybe", 1, 0):
            self.checker.mode = mode
            with self.assertRaises(CheckerDown, msg=repr(mode)):
                self.service.create("ada", "p", "nice")
            with self.assertRaises(CheckerDown, msg=repr(mode)):
                self.service.edit("ada", 1, "nicer")
        self.assertEqual(self.service.get(1), before)
        with self.assertRaises(NotFound):
            self.service.get(2)

    def test_no_strikes(self):
        """An outage costs nobody a strike"""
        self.checker.mode = "raise"
        for _ in range(4):
            with self.assertRaises(CheckerDown):
                self.service.create("ada", "p", "nice")
        self.assertEqual(self.service.strikes("ada"), 0)
        self.checker.mode = None
        self.service.create("ada", "p", "nice")

    def test_ids_have_no_gaps(self):
        """Refused reviews use no id"""
        self.refuse()
        self.checker.mode = "raise"
        with self.assertRaises(CheckerDown):
            self.service.create("ada", "p", "nice")
        self.checker.mode = None
        self.assertEqual([self.service.create("bob", "p", "nice")["id"] for _ in range(2)], [1, 2])


class State(Base):
    """Copies and requests at the same moment"""

    def test_returned_reviews(self):
        """Changing a returned review changes nothing, history included"""
        self.service.create("ada", "p", "one")
        for review in (self.service.edit("ada", 1, "two"), self.service.get(1)):
            review["text"] = "hacked"
            review["history"].clear()
        self.assertEqual((self.service.get(1)["text"], self.service.get(1)["history"]), ("two", ["one"]))

    def test_two_rejections(self):
        """Two rejections at the same moment are two strikes"""
        for service, _, _ in races(lambda: ReviewService(lambda text: False), lambda s: s.create("ada", "p", "a"),
                                   lambda s: s.create("ada", "p", "b")):
            self.assertEqual(service.strikes("ada"), 2)

    def test_two_reviews(self):
        """Two reviews at the same moment get two ids"""
        for service, a, b in races(lambda: ReviewService(lambda text: True), lambda s: s.create("ada", "p", "a"),
                                   lambda s: s.create("bob", "p", "b")):
            self.assertEqual(sorted([a["id"], b["id"]]), [1, 2])
            self.assertEqual({service.get(1)["text"], service.get(2)["text"]}, {"a", "b"})

    def test_two_edits(self):
        """Two edits at the same moment both end up in the history"""
        def setup():
            service = ReviewService(lambda text: True)
            service.create("ada", "p", "one")
            return service

        for service, _, _ in races(setup, lambda s: s.edit("ada", 1, "two"), lambda s: s.edit("ada", 1, "three")):
            review = service.get(1)
            self.assertEqual(sorted([review["text"], *review["history"]]), ["one", "three", "two"])
