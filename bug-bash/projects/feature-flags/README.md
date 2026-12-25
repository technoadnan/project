# Feature Flags

`flags.py` decides which variant of a feature a user gets. Flags live in memory.

## A flag

```python
{
    "key": "new-checkout",
    "enabled": True,
    "variants": ["old", "new"],
    "default": "old",
    "rules": [
        {"if": [{"attribute": "country", "op": "in", "value": ["de", "fr"]},
                {"attribute": "age", "op": "gt", "value": 17}],
         "variant": "new"},
    ],
    "rollout": {"variant": "new", "percent": 12.5},
}
```

## `normalize(config)`

Returns a complete, checked copy of a configuration, or raises `InvalidFlag`.

- A key is trimmed and lower-cased, and then has 1 to 50 characters: `a` to `z`, digits, `-` and `_`.
- `variants` holds at least two different, non-empty names.
- The default, every rule and the rollout may only name variants that the flag has.
- `enabled` is `True` or `False` and is `True` when it's left out. `rules` is `[]` and `rollout` is `None` when left out.
- A rule has at least one condition. `op` is one of `is`, `is_not`, `in`, `not_in`, `gt`, `lt`. With `in` and `not_in`, `value`
  is a list.
- `percent` is a number from 0 to 100. `True`, `nan` and text are invalid.

## `matches(condition, user)`

True if a user fits one condition. `user` is a dict of attributes.

- A condition on an attribute that is missing or `None` never holds, not even with `is_not` or `not_in`.
- `gt` and `lt` compare numbers only. With anything else on either side the condition doesn't hold, and nothing raises.

## `bucket(key, user_id)`

Puts a user in a bucket: `int(sha256("<key>:<user id>").hexdigest()[:8], 16) % 10000`.

- The bucket is computed with SHA-256, so every server and every restart gives the same one.
- The flag's key is part of what is hashed: `<key>:<user id>`. Being early in one rollout says nothing about the next.
- There are 10,000 buckets, 0 to 9999, so a rollout can grow in steps of 0.01 percent.

## `FlagStore`

| method | |
| --- | --- |
| `create(config)` | stores a flag and returns it. `FlagExists` if the key is taken |
| `get(key)` | one flag |
| `list()` | all flags, sorted by key |
| `update(key, changes)` | replaces the fields in `changes` and returns the flag. The key never changes: a `key` in `changes` is ignored |
| `delete(key)` | removes a flag |
| `evaluate(key, user)` | `{"variant", "reason", "rule"}` |

- An unknown key raises `FlagNotFound`. Keys are looked up in their normalized form, so `get(" New-Checkout")` works.
- An update is checked as a whole before anything changes, so an invalid one leaves the flag as it was.
- Every change is one atomic step: of two creates with the same key one gets `FlagExists`, and two updates at once both count.
- The store copies what it takes in and what it gives out, nested lists included.

### Evaluating

1. A flag that isn't enabled gives the default, with the reason `disabled`.
2. Rules are tried in order. A rule applies when all of its conditions hold, and the first rule that applies decides. The
   reason is `rule`, and `rule` is its position, starting at 0.
3. Then the rollout: users whose bucket is below `percent * 100` get its variant, with the reason `rollout`. A user without
   an `id` can match rules but never takes part in the rollout.
4. Everybody else gets the default, with the reason `default`. `rule` is `None` unless a rule decided.

## Files

| file | |
| --- | --- |
| `flags.py` | your work goes here |
| `server.py` | the HTTP API in front of it (locked) |
| `test_flags.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |

Try it by hand: `curl localhost:8000/flags/dark-mode/evaluate -d '{"id": "u1", "plan": "pro"}'`.
