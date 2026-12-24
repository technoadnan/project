import unittest

from flags import FlagExists, FlagNotFound, FlagStore, InvalidFlag, matches, normalize


def config(**changes):
    return {"key": "new-checkout", "variants": ["old", "new"], "default": "old", **changes}


class FlagTests(unittest.TestCase):
    def setUp(self):
        self.store = FlagStore()

    def test_normalize_fills_in_defaults(self):
        self.assertEqual(normalize(config()), {"key": "new-checkout", "enabled": True, "variants": ["old", "new"],
                                               "default": "old", "rules": [], "rollout": None})
        with self.assertRaises(InvalidFlag):
            normalize(config(variants=["only"]))

    def test_matches(self):
        self.assertTrue(matches({"attribute": "country", "op": "is", "value": "de"}, {"country": "de"}))
        self.assertTrue(matches({"attribute": "country", "op": "not_in", "value": ["de"]}, {"country": "fr"}))
        self.assertFalse(matches({"attribute": "age", "op": "gt", "value": 17}, {"age": 17}))

    def test_create_read_update_delete(self):
        self.store.create(config())
        with self.assertRaises(FlagExists):
            self.store.create(config())
        self.assertFalse(self.store.update("new-checkout", {"enabled": False})["enabled"])
        self.assertEqual([flag["key"] for flag in self.store.list()], ["new-checkout"])
        self.store.delete("new-checkout")
        with self.assertRaises(FlagNotFound):
            self.store.get("new-checkout")

    def test_first_rule_decides(self):
        rules = [{"if": [{"attribute": "plan", "op": "is", "value": "pro"}], "variant": "new"},
                 {"if": [{"attribute": "country", "op": "is", "value": "de"}], "variant": "old"}]
        self.store.create(config(rules=rules))
        self.assertEqual(self.store.evaluate("new-checkout", {"id": "u1", "plan": "pro", "country": "de"}),
                         {"variant": "new", "reason": "rule", "rule": 0})
        self.assertEqual(self.store.evaluate("new-checkout", {"id": "u1"})["reason"], "default")

    def test_rollout_covers_nobody_or_everybody(self):
        for percent, reason in ((0, "default"), (100, "rollout")):
            store = FlagStore()
            store.create(config(rollout={"variant": "new", "percent": percent}))
            self.assertEqual({store.evaluate("new-checkout", {"id": i})["reason"] for i in range(50)}, {reason})


if __name__ == "__main__":
    unittest.main()
