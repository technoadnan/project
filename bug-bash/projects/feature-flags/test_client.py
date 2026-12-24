"""Scratch file: try the store with `python test_client.py`."""

from collections import Counter

from flags import FlagStore

if __name__ == "__main__":
    store = FlagStore()
    store.create({"key": "new-checkout", "variants": ["old", "new"], "default": "old",
                  "rules": [{"if": [{"attribute": "country", "op": "in", "value": ["de", "fr"]}], "variant": "new"}],
                  "rollout": {"variant": "new", "percent": 20}})
    print(store.evaluate("new-checkout", {"id": "u1", "country": "de"}))
    for percent in (20, 40):
        store.update("new-checkout", {"rollout": {"variant": "new", "percent": percent}})
        print(percent, Counter(store.evaluate("new-checkout", {"id": f"u{i}"})["variant"] for i in range(1000)))
