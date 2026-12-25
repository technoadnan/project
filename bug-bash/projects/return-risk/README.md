# Return Risk Assessment

`risk.py` scores a return and decides what happens with it. Every function is stateless: the same input always gives the same
output, whatever was assessed before.

## `validate(item)`

`item` is a dict. Anything wrong raises `InvalidReturn` with the name of the field.

- `rating` is a whole number from 1 to 5, and both ends are valid.
- `value` is the value of the order: a finite number of at least 0, so `nan` and `inf` are invalid.
- `account_age` is a whole number of days, at least 0.
- `True` and `False` are not numbers here, although Python counts them as integers.
- A missing field raises `InvalidReturn` with its name, like any other wrong input.
- Other fields are allowed and ignored.

## Scores

| rating | score | | value | score | | account age | score |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 or 2 | 40 | | under 50 | 0 | | under 30 days | 30 |
| 3 | 20 | | 50 to under 200 | 15 | | 30 to under 365 days | 10 |
| 4 or 5 | 0 | | 200 and more | 30 | | 365 days and more | 0 |

A limit belongs to the higher tier: a value of exactly 50 scores 15 and exactly 200 scores 30. An account that is exactly 30
days old scores 10, and one of exactly 365 days scores 0.

## `decide(score)`

The score is the sum of the three. Under 30 is `approve`, 30 to under 60 is `review`, 60 and more is `reject`. So a score of
exactly 30 is `review` and exactly 60 is `reject`.

## `assess(item)`

```python
{"score": 25, "decision": "approve", "scores": {"rating": 0, "value": 15, "account_age": 10}, "input": {...}}
```

- Every result is new: a later call never changes an earlier result.
- The `input` in the result is a deep copy, so nothing is shared with the caller's data.

## `assess_batch(items)`

Returns one entry per item, in the order of the input: `{"ok": True, "result": {...}}`.

- An invalid return gets `{"ok": False, "error": ...}` at its own position, and the rest of the batch goes on. `error` is the
  message of the exception.
- The input can be any iterable and is read only once, so a generator works.

## Files

| file | |
| --- | --- |
| `risk.py` | the module, with bugs |
| `server.py` | an HTTP API in front of it (locked) |
| `test_risk.py` | the public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
