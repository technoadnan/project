import unittest

from gate import Gate, InvalidPost, InvalidSettings, clean_keywords
from racecheck import races


class Keywords(unittest.TestCase):
    """Keywords"""

    def test_one_string(self):
        """One string isn't a list of keywords"""
        for make in (clean_keywords, Gate, Gate().configure):
            with self.assertRaises(InvalidSettings):
                make("spam")

    def test_cleaned(self):
        """Keywords are trimmed, lower case and without doubles"""
        self.assertEqual(clean_keywords(["  Spam", "SPAM ", "Buy \t now"]), {"spam", "buy now"})

    def test_invalid(self):
        """Blank keywords and other types are refused"""
        for keywords in (["ok", ""], ["  "], [None], ["ok", 7], [b"spam"]):
            with self.assertRaises(InvalidSettings, msg=repr(keywords)):
                clean_keywords(keywords)

    def test_generator(self):
        """A generator works"""
        gate = Gate(word for word in ["spam", "ads"])
        self.assertEqual(gate.check("ada", "ads and spam")["keywords"], ["ads", "spam"])


class Matching(unittest.TestCase):
    """Finding keywords"""

    def found(self, keywords, text):
        return Gate(keywords).check("ada", text)["keywords"]

    def test_case_and_position(self):
        """Case doesn't matter, and a keyword can be a part of a word"""
        self.assertEqual(self.found(["spam", "Ads"], "SPAMMERS love aDs!"), ["ads", "spam"])
        self.assertEqual(self.found(["straße"], "In der STRASSE"), ["strasse"])

    def test_spaces(self):
        """Extra spaces and line breaks don't hide a keyword"""
        self.assertEqual(self.found(["buy now"], "please buy \n\t now"), ["buy now"])
        self.assertEqual(self.found(["buy  now"], "please buy now"), ["buy now"])
        self.assertEqual(self.found(["buy now"], "please buynow"), [])

    def test_nothing(self):
        """Without keywords every text is fine, also an empty one"""
        self.assertEqual((self.found([], "spam"), self.found(["spam"], "")), ([], []))


class Strikes(unittest.TestCase):
    """Strikes and blocks"""

    def test_one_strike_per_post(self):
        """Three keywords in one post are one strike"""
        answer = Gate(["c", "a", "b"]).check("ada", "abc")
        self.assertEqual((answer["keywords"], answer["strikes"]), (["a", "b", "c"], 1))

    def test_limit(self):
        """The post that reaches the limit gets `keyword`, the next one `blocked`"""
        gate = Gate(["spam"], max_strikes=2)
        reasons = [gate.check("ada", text)["reason"] for text in ("spam", "hi", "spam", "hi")]
        self.assertEqual(reasons, ["keyword", None, "keyword", "blocked"])
        self.assertEqual(gate.status("ada"), {"blocked": True, "strikes": 2})
        self.assertTrue(gate.check("bob", "hi")["allowed"])

    def test_blocked_users(self):
        """Blocked users get no more strikes and no list of keywords"""
        gate = Gate(["spam"])
        gate.block("ada")
        self.assertEqual(gate.check("ada", "spam"), {"allowed": False, "reason": "blocked", "keywords": [], "strikes": 0})
        self.assertEqual(gate.status("ada")["strikes"], 0)

    def test_unblock(self):
        """Unblocking gives the user all strikes back"""
        gate = Gate(["spam"], max_strikes=2)
        for _ in range(2):
            gate.check("ada", "spam")
        gate.unblock("ada")
        self.assertEqual(gate.status("ada"), {"blocked": False, "strikes": 0})
        gate.check("ada", "spam")
        self.assertTrue(gate.check("ada", "hi")["allowed"])
        gate.unblock("nobody")

    def test_invalid_post(self):
        """A text that isn't a string costs nothing"""
        gate = Gate(["spam"])
        for text in (None, 5, b"spam", ["spam"]):
            with self.assertRaises(InvalidPost):
                gate.check("ada", text)
        self.assertEqual(gate.status("ada")["strikes"], 0)


class Settings(unittest.TestCase):
    """Settings"""

    def test_limits(self):
        """The limit is a whole number of at least 1"""
        for limit in (0, -1, True, 2.0, "3"):
            with self.assertRaises(InvalidSettings, msg=repr(limit)):
                Gate(["spam"], max_strikes=limit)

    def test_all_or_nothing(self):
        """One invalid setting leaves both as they were"""
        gate = Gate(["spam"], max_strikes=1)
        for settings in ({"keywords": ["ads"], "max_strikes": 0}, {"keywords": ["ads", ""], "max_strikes": 5}):
            with self.assertRaises(InvalidSettings):
                gate.configure(**settings)
        self.assertEqual([gate.check(user, text)["reason"] for user, text in (("ada", "ads"), ("bob", "spam"), ("bob", "hi"))],
                         [None, "keyword", "blocked"])

    def test_only_what_is_given(self):
        """A setting that isn't given stays"""
        gate = Gate(["spam"], max_strikes=2)
        gate.configure(max_strikes=1)
        self.assertEqual([gate.check("ada", "spam")["reason"] for _ in range(2)], ["keyword", "blocked"])
        gate.configure(keywords=[])
        self.assertTrue(gate.check("bob", "spam")["allowed"])

    def test_lower_limit(self):
        """A lower limit counts from the next strike on"""
        gate = Gate(["spam"], max_strikes=5)
        for _ in range(3):
            gate.check("ada", "spam")
        gate.configure(max_strikes=2)
        self.assertEqual([gate.check("ada", text)["reason"] for text in ("hi", "spam", "hi")], [None, "keyword", "blocked"])

    def test_higher_limit(self):
        """A higher limit unblocks nobody"""
        gate = Gate(["spam"], max_strikes=1)
        gate.check("ada", "spam")
        gate.configure(max_strikes=9)
        self.assertEqual(gate.check("ada", "hi")["reason"], "blocked")


class State(unittest.TestCase):
    """Answers, instances and threads"""

    def test_answers_are_new(self):
        """Changing an answer doesn't change the gate"""
        gate, words = Gate(["spam"]), ["ads"]
        gate.check("ada", "spam")["keywords"].clear()
        gate.status("ada").update(blocked=True, strikes=9)
        gate.configure(keywords=words)
        words.append("hi")
        self.assertEqual(gate.check("ada", "hi"), {"allowed": True, "reason": None, "keywords": [], "strikes": 1})

    def test_two_gates(self):
        """Two gates share nothing"""
        one, two = Gate(["spam"], max_strikes=1), Gate()
        one.check("ada", "spam")
        two.block("bob")
        self.assertTrue(two.check("ada", "spam")["allowed"] and one.check("bob", "hi")["allowed"])

    def test_two_posts(self):
        """Two bad posts at the same moment are two strikes"""
        for gate, a, b in races(lambda: Gate(["spam"]), lambda g: g.check("ada", "spam"), lambda g: g.check("ada", "spam!")):
            self.assertEqual(gate.status("ada")["strikes"], 2)
            self.assertEqual({a["strikes"], b["strikes"]}, {1, 2})

    def test_limit_with_two_posts(self):
        """With one strike left, only one of two posts is still scanned"""
        for gate, a, b in races(lambda: Gate(["spam"], 1), lambda g: g.check("ada", "spam"), lambda g: g.check("ada", "spam")):
            self.assertEqual({a["reason"], b["reason"]}, {"keyword", "blocked"})
