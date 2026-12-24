import copy
import unittest

from flags import FlagExists, FlagNotFound, FlagStore, InvalidFlag, bucket, matches, normalize
from racecheck import races


def config(**changes):
    return {"key": "new-checkout", "variants": ["old", "new"], "default": "old", **changes}


def rule(*conditions, variant="new"):
    return {"if": [{"attribute": a, "op": op, "value": v} for a, op, v in conditions], "variant": variant}


class Configuration(unittest.TestCase):
    """Checking configurations"""

    def test_key(self):
        """Keys are trimmed, lower-cased and limited to safe characters"""
        self.assertEqual(normalize(config(key="  New-Checkout_2 "))["key"], "new-checkout_2")
        for key in ("", "   ", "has space", "a/b", "x" * 51, None, 7):
            with self.assertRaises(InvalidFlag, msg=repr(key)):
                normalize(config(key=key))

    def test_unknown_variants(self):
        """Default, rules and rollout can only name existing variants"""
        for wrong in ({"default": "blue"}, {"rules": [rule(("a", "is", 1), variant="blue")]},
                      {"rollout": {"variant": "blue", "percent": 5}}, {"rollout": {"percent": 5}}):
            with self.assertRaises(InvalidFlag, msg=repr(wrong)):
                normalize(config(**wrong))

    def test_percent(self):
        """`percent` is a number from 0 to 100"""
        for percent in (0, 0.01, 12.5, 100):
            normalize(config(rollout={"variant": "new", "percent": percent}))
        for percent in (-1, 100.5, True, "50", None, float("nan"), float("inf")):
            with self.assertRaises(InvalidFlag, msg=repr(percent)):
                normalize(config(rollout={"variant": "new", "percent": percent}))

    def test_shape(self):
        """Broken rules and variants raise InvalidFlag, nothing else"""
        for wrong in ({"variants": "old new"}, {"variants": ["old", "old"]}, {"variants": ["old", ""]}, {"rules": {}},
                      {"rules": [{"if": [], "variant": "new"}]}, {"rules": [rule(("a", "like", 1))]}, {"rules": ["x"]},
                      {"rules": [rule(("a", "in", "de"))]}, {"enabled": "yes"}, {"rollout": 50}):
            with self.assertRaises(InvalidFlag, msg=repr(wrong)):
                normalize(config(**wrong))
        for wrong in (None, [], "flag"):
            with self.assertRaises(InvalidFlag):
                normalize(wrong)


class Conditions(unittest.TestCase):
    """Conditions"""

    def test_missing_attribute(self):
        """A missing attribute never fits, whatever the operator"""
        for op, value in (("is", None), ("is_not", "de"), ("in", [None]), ("not_in", ["de"]), ("gt", 1), ("lt", 1)):
            for user in ({}, {"country": None}):
                self.assertFalse(matches({"attribute": "country", "op": op, "value": value}, user), (op, user))

    def test_numbers_only(self):
        """gt and lt compare numbers and never raise"""
        for actual, value in (("19", 18), (19, "18"), ([], 1), (True, 0), (float("nan"), 1), ("b", "a")):
            for op in ("gt", "lt"):
                self.assertFalse(matches({"attribute": "age", "op": op, "value": value}, {"age": actual}), (actual, op, value))
        self.assertTrue(matches({"attribute": "age", "op": "gt", "value": 17.5}, {"age": 18}))
        self.assertTrue(matches({"attribute": "age", "op": "lt", "value": 0}, {"age": -1}))

    def test_falsy_values_count(self):
        """0, an empty text and False are real values"""
        self.assertTrue(matches({"attribute": "visits", "op": "is", "value": 0}, {"visits": 0}))
        self.assertTrue(matches({"attribute": "beta", "op": "is_not", "value": True}, {"beta": False}))
        self.assertTrue(matches({"attribute": "visits", "op": "lt", "value": 1}, {"visits": 0}))


class Buckets(unittest.TestCase):
    """Buckets"""

    def test_known_values(self):
        """Buckets match the formula in the README"""
        self.assertEqual([bucket("new-checkout", user) for user in ("u1", "u2", "u3", 42)], [7016, 4746, 7870, 1863])

    def test_flags_are_independent(self):
        """Users that are early in one flag aren't early in the next"""
        users = [f"user-{i}" for i in range(2000)]
        early = [{u for u in users if bucket(key, u) < bucket_limit} for key, bucket_limit in (("a", 1000), ("b", 1000))]
        self.assertLess(len(early[0] & early[1]), 60)

    def test_small_rollouts(self):
        """Half a percent is half a percent"""
        store = FlagStore()
        store.create(config(rollout={"variant": "new", "percent": 0.5}))
        got = sum(store.evaluate("new-checkout", {"id": i})["reason"] == "rollout" for i in range(10000))
        self.assertTrue(30 <= got <= 72, got)

    def test_growing_keeps_everybody(self):
        """Raising the percentage never takes the variant away"""
        store, before = FlagStore(), set()
        store.create(config(rollout={"variant": "new", "percent": 0}))
        for percent in (5, 20, 20.25, 60, 100):
            store.update("new-checkout", {"rollout": {"variant": "new", "percent": percent}})
            now = {i for i in range(1500) if store.evaluate("new-checkout", {"id": i})["variant"] == "new"}
            self.assertLessEqual(before, now)
            self.assertAlmostEqual(len(now) / 1500, percent / 100, delta=0.035)
            before = now


class Evaluating(unittest.TestCase):
    """Evaluating"""

    def setUp(self):
        self.store = FlagStore()

    def test_all_conditions(self):
        """Every condition of a rule has to hold"""
        self.store.create(config(rules=[rule(("country", "is", "de"), ("age", "gt", 17)), rule(("country", "is", "de"), variant="old")]))
        self.assertEqual(self.store.evaluate("new-checkout", {"country": "de", "age": 20})["rule"], 0)
        self.assertEqual(self.store.evaluate("new-checkout", {"country": "de", "age": 9})["rule"], 1)
        self.assertEqual(self.store.evaluate("new-checkout", {"country": "fr", "age": 20})["reason"], "default")

    def test_rules_come_before_the_rollout(self):
        """A rule can keep somebody out of a full rollout"""
        self.store.create(config(rules=[rule(("team", "is", "support"), variant="old")], rollout={"variant": "new", "percent": 100}))
        self.assertEqual(self.store.evaluate("new-checkout", {"id": 1, "team": "support"}), {"variant": "old", "reason": "rule", "rule": 0})
        self.assertEqual(self.store.evaluate("new-checkout", {"id": 1}), {"variant": "new", "reason": "rollout", "rule": None})

    def test_without_an_id(self):
        """Users without an id aren't in the rollout but can match rules"""
        self.store.create(config(rules=[rule(("beta", "is", True))], rollout={"variant": "new", "percent": 100}))
        self.assertEqual(self.store.evaluate("new-checkout", {})["reason"], "default")
        self.assertEqual(self.store.evaluate("new-checkout", {"id": None, "beta": True})["reason"], "rule")
        self.assertEqual(self.store.evaluate("new-checkout", {"id": 0})["reason"], "rollout")

    def test_disabled(self):
        """A disabled flag gives the default to everybody"""
        self.store.create(config(enabled=False, rules=[rule(("id", "is", 1))], rollout={"variant": "new", "percent": 100}))
        self.assertEqual(self.store.evaluate("new-checkout", {"id": 1}), {"variant": "old", "reason": "disabled", "rule": None})


class Storing(unittest.TestCase):
    """Storing and changing flags"""

    def setUp(self):
        self.store = FlagStore()
        self.store.create(config(rules=[rule(("country", "in", ["de"]))]))

    def test_lookup_ignores_case(self):
        """Keys are looked up in their normalized form"""
        self.assertEqual(self.store.get(" New-Checkout ")["key"], "new-checkout")
        with self.assertRaises(FlagExists):
            self.store.create(config(key="NEW-CHECKOUT"))
        self.store.delete("New-Checkout")
        self.assertEqual(self.store.list(), [])

    def test_invalid_update_changes_nothing(self):
        """An invalid update leaves the flag as it was"""
        before = self.store.get("new-checkout")
        with self.assertRaises(InvalidFlag):
            self.store.update("new-checkout", {"enabled": False, "variants": ["only"]})
        self.assertEqual(self.store.get("new-checkout"), before)

    def test_key_never_changes(self):
        """A key in an update is ignored"""
        self.assertEqual(self.store.update("new-checkout", {"key": "other", "enabled": False})["key"], "new-checkout")
        with self.assertRaises(FlagNotFound):
            self.store.get("other")

    def test_what_comes_out(self):
        """Changing a returned flag changes nothing in the store"""
        for flag in (self.store.get("new-checkout"), self.store.list()[0], self.store.update("new-checkout", {})):
            flag["rules"][0]["if"][0]["value"].append("fr")
            flag["variants"].clear()
        self.assertEqual(self.store.get("new-checkout"), normalize(config(rules=[rule(("country", "in", ["de"]))])))

    def test_what_goes_in(self):
        """Changing the passed configuration later changes nothing in the store"""
        mine = config(key="mine", rules=[rule(("country", "in", ["de"]))])
        original = copy.deepcopy(mine)
        self.store.create(mine)
        mine["rules"][0]["if"][0]["value"].append("fr")
        self.assertEqual(self.store.get("mine")["rules"], original["rules"])

    def test_list_is_sorted(self):
        """Flags are listed by key"""
        for key in ("zebra", "apple"):
            self.store.create(config(key=key))
        self.assertEqual([f["key"] for f in self.store.list()], ["apple", "new-checkout", "zebra"])


class Concurrency(unittest.TestCase):
    """Requests at the same moment"""

    def test_same_key(self):
        """Two creates with one key: one is stored, the other gets FlagExists"""
        for store, a, b in races(FlagStore, lambda s: s.create(config(default="old")), lambda s: s.create(config(default="new"))):
            self.assertEqual(sum(isinstance(r, FlagExists) for r in (a, b)), 1)
            winner = a if isinstance(a, dict) else b
            self.assertEqual(store.get("new-checkout"), winner)

    def test_two_updates(self):
        """Two updates of different fields both count"""
        def setup():
            store = FlagStore()
            store.create(config())
            return store

        for store, _, _ in races(setup, lambda s: s.update("new-checkout", {"enabled": False}),
                                 lambda s: s.update("new-checkout", {"default": "new"})):
            flag = store.get("new-checkout")
            self.assertEqual((flag["enabled"], flag["default"]), (False, "new"))
