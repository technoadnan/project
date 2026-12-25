import unittest

from gate import Gate, InvalidPost, clean_keywords


class GateTests(unittest.TestCase):
    def test_clean_keywords(self):
        self.assertEqual(clean_keywords(["spam", "buy now", "spam"]), {"spam", "buy now"})

    def test_check(self):
        gate = Gate(["spam"])
        self.assertEqual(gate.check("ada", "hello"), {"allowed": True, "reason": None, "keywords": [], "strikes": 0})
        self.assertEqual(gate.check("ada", "no spam"),
                         {"allowed": False, "reason": "keyword", "keywords": ["spam"], "strikes": 1})
        with self.assertRaises(InvalidPost):
            gate.check("ada", None)

    def test_block_by_hand(self):
        gate = Gate()
        gate.block("ada")
        self.assertEqual(gate.check("ada", "hello")["reason"], "blocked")
        gate.unblock("ada")
        self.assertTrue(gate.check("ada", "hello")["allowed"])

    def test_status(self):
        gate = Gate(["spam"])
        gate.check("ada", "spam")
        self.assertEqual(gate.status("ada"), {"blocked": False, "strikes": 1})
        self.assertEqual(gate.status("bob"), {"blocked": False, "strikes": 0})

    def test_configure(self):
        gate = Gate(["spam"])
        gate.configure(keywords=["ads"])
        self.assertTrue(gate.check("ada", "spam")["allowed"])
        self.assertFalse(gate.check("ada", "ads")["allowed"])


if __name__ == "__main__":
    unittest.main()
