import copy
import unittest

from risk import InvalidReturn, age_score, assess, assess_batch, decide, rating_score, value_score

NAN, INF = float("nan"), float("inf")


def item(**changes):
    return {"rating": 4, "value": 100, "account_age": 400, **changes}


class Validation(unittest.TestCase):
    """Validation"""

    def invalid(self, **changes):
        field = next(iter(changes))
        with self.assertRaisesRegex(InvalidReturn, field, msg=repr(changes)):
            assess(item(**changes))

    def test_booleans(self):
        """Booleans aren't numbers"""
        for field in ("rating", "value", "account_age"):
            for flag in (True, False):
                self.invalid(**{field: flag})

    def test_special_floats(self):
        """nan and infinity are invalid values"""
        for value in (NAN, INF, -INF):
            self.invalid(value=value)

    def test_rating(self):
        """Ratings from 1 to 5 are valid, both ends included"""
        self.assertEqual([assess(item(rating=r))["scores"]["rating"] for r in (1, 2, 3, 4, 5)], [40, 40, 20, 0, 0])
        for rating in (0, 6, -1, 3.0, "4", None):
            self.invalid(rating=rating)

    def test_missing_field(self):
        """A missing field is named in an InvalidReturn"""
        for field in ("rating", "value", "account_age"):
            broken = item()
            del broken[field]
            with self.assertRaisesRegex(InvalidReturn, field):
                assess(broken)

    def test_zero_is_fine(self):
        """A value of 0 and an account made today are valid"""
        self.assertEqual(assess(item(value=0, account_age=0))["scores"], {"rating": 0, "value": 0, "account_age": 30})


class Tiers(unittest.TestCase):
    """Scores and limits"""

    def test_value(self):
        """Values at the limits belong to the higher tier"""
        values = (0, 49.99, 50, 50.01, 199.99, 200, 200.01, 10**6)
        self.assertEqual([value_score(v) for v in values], [0, 0, 15, 15, 15, 30, 30, 30])

    def test_account_age(self):
        """Exactly 30 and 365 days belong to the older accounts"""
        self.assertEqual([age_score(d) for d in (0, 29, 30, 31, 364, 365, 366)], [30, 30, 10, 10, 10, 0, 0])

    def test_decisions(self):
        """Exactly 30 is reviewed and exactly 60 is rejected"""
        self.assertEqual([decide(s) for s in (0, 29, 30, 31, 59, 60, 61, 100)],
                         ["approve", "approve", "review", "review", "review", "reject", "reject", "reject"])

    def test_rating_score(self):
        """Rating scores stay as they are"""
        self.assertEqual([rating_score(r) for r in (1, 2, 3, 4, 5)], [40, 40, 20, 0, 0])


class Independence(unittest.TestCase):
    """Calls don't affect each other"""

    def test_results(self):
        """A later call leaves earlier results alone"""
        first = assess(item(rating=1, value=500, account_age=1))
        before = copy.deepcopy(first)
        assess(item())
        self.assertEqual(first, before)

    def test_changing_a_result(self):
        """Changing a result doesn't show up in the next one"""
        spoiled = assess(item())
        spoiled["scores"]["bonus"] = 99
        self.assertEqual(assess(item())["scores"], {"rating": 0, "value": 15, "account_age": 0})

    def test_input_is_copied(self):
        """The result keeps its own copy of the input, nested lists included"""
        mine = item(tags=["late"], shop={"id": 7})
        result = assess(mine)
        mine["tags"].append("damaged")
        mine["shop"]["id"] = 8
        mine["value"] = 1
        self.assertEqual(result["input"], item(tags=["late"], shop={"id": 7}))
        result["input"]["tags"].clear()
        self.assertEqual(mine["tags"], ["late", "damaged"])

    def test_input_is_not_changed(self):
        """Assessing doesn't write into the caller's item"""
        mine = item()
        assess(mine)
        self.assertEqual(mine, item())


class Batches(unittest.TestCase):
    """Batches"""

    def test_order_and_errors(self):
        """Every item gets an entry at its own position"""
        answers = assess_batch([item(rating=1), item(rating=9), item(value=NAN), item(rating=3)])
        self.assertEqual([a["ok"] for a in answers], [True, False, False, True])
        self.assertIn("rating", answers[1]["error"])
        self.assertIn("value", answers[2]["error"])
        self.assertEqual([a["result"]["score"] for a in answers if a["ok"]], [55, 35])

    def test_generator(self):
        """A generator is read once, from the first item to the last"""
        read = []

        def items():
            for rating in (1, 3, 4):
                read.append(rating)
                yield item(rating=rating)

        self.assertEqual([a["result"]["score"] for a in assess_batch(items())], [55, 35, 15])
        self.assertEqual(read, [1, 3, 4])

    def test_empty(self):
        """An empty batch gives an empty list"""
        self.assertEqual((assess_batch([]), assess_batch(iter(()))), ([], []))

    def test_results_in_a_batch_are_separate(self):
        """The results of one batch share nothing"""
        shared = item(tags=[])
        first, second = (a["result"] for a in assess_batch([shared, shared]))
        first["scores"]["rating"] = first["input"]["rating"] = 77
        first["input"]["tags"].append("x")
        self.assertEqual((second["scores"]["rating"], second["input"]), (0, item(tags=[])))
