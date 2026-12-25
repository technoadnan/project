import unittest

from risk import InvalidReturn, assess, assess_batch, decide


class RiskTests(unittest.TestCase):
    def test_assess(self):
        self.assertEqual(assess({"rating": 4, "value": 100, "account_age": 100}),
                         {"score": 25, "decision": "approve", "scores": {"rating": 0, "value": 15, "account_age": 10},
                          "input": {"rating": 4, "value": 100, "account_age": 100}})

    def test_risky_return(self):
        result = assess({"rating": 1, "value": 500, "account_age": 3})
        self.assertEqual((result["score"], result["decision"]), (100, "reject"))

    def test_decide(self):
        self.assertEqual([decide(score) for score in (0, 45, 90)], ["approve", "review", "reject"])
        self.assertEqual(decide(30), "review")

    def test_invalid_input(self):
        for item in ({"rating": 0, "value": 10, "account_age": 5}, {"rating": 3, "value": -1, "account_age": 5},
                     {"rating": "3", "value": 10, "account_age": 5}, {"rating": 3, "value": 10, "account_age": -5}):
            with self.assertRaises(InvalidReturn):
                assess(item)

    def test_batch(self):
        items = [{"rating": 5, "value": 10, "account_age": 400}, {"rating": 1, "value": 10, "account_age": 400}]
        self.assertEqual([entry["ok"] and entry["result"]["score"] for entry in assess_batch(items)], [0, 40])


if __name__ == "__main__":
    unittest.main()
