# Return approval

`policy.py` decides about returns, one request per line. `flatjson.py` reads the lines.

```python
evaluate(['{"order_id": "A-1", "customer_id": "c7", "days": 3, "price_cents": 4999, "returns": 0, "opened": false}',
          '{"order_id": "A-2", "customer_id": "c8", "days": 45, "price_cents": 4999, "returns": 0, "opened": true}',
          '{"order_id": "A-3"'])
# [{"line": 1, "order_id": "A-1", "decision": "approved", "score": 0},
#  {"line": 2, "order_id": "A-2", "decision": "rejected", "score": 25, "reason": "too_late"},
#  {"line": 3, "error": "expected '}' at character 19"}]
```

## The format: `flatjson.parse(line)`

A line is a small part of JSON: one object with strings, whole numbers, `true` and `false` as values. There are no lists, no objects
in objects, no fractions and no `null`. Everything that isn't described here raises `ParseError`.

- Each line is read on its own. Nothing from an earlier line shows up in a later one.
- Spaces and tabs may stand around braces, colons and commas. After the object only spaces and tabs may follow.
- After a comma there is another pair. A comma before the closing brace is an error.
- A key that appears twice is an error, also when it is written in two ways: `"id"` and `"\u0069d"` are the same key.
- A line that ends too early raises `ParseError` like any other mistake.

**Strings**

- The escapes are `\"`, `\\`, `\/`, `\b`, `\f`, `\n`, `\r`, `\t` and `\u` with four hex digits. All others are errors.
- `\u` is followed by exactly four characters from `0-9`, `a-f` and `A-F`. Python's `int(text, 16)` takes more than that.
- Two halves of a surrogate pair, such as `\ud83d\ude00`, are one character. One half alone is an error.
- A control character in a string, such as a tab, has to be escaped. Without that it is an error.

**Numbers**

- A number is `0`, or digits from 0 to 9 that don't start with 0, with an optional minus. No plus, no fraction, no exponent.
- Numbers go from -9223372036854775808 to 9223372036854775807, which are 64 bits. Everything outside is an error, also a number with
  thousands of digits.

## The request: `read_request(fields)`

All six fields are required. Anything else raises `InvalidRequest`. Other fields are ignored.

| field | value |
| --- | --- |
| `order_id`, `customer_id` | a string that isn't empty |
| `days` | whole number from 0: days since the delivery |
| `price_cents` | whole number from 0 |
| `returns` | whole number from 0: earlier returns in the last year |
| `opened` | `true` or `false` |

- The types are strict: `true` isn't a number.

## The score: `risk_score(request)`

| points | |
| --- | --- |
| 40 | the price is 50,000 cents or more |
| 15 | the price is 20,000 cents or more, but less than 50,000 |
| 35 | 8 returns or more |
| 15 | 4 returns or more, but less than 8 |
| 25 | the product was opened |

- A value that is exactly at a threshold counts: 20,000 cents are "20,000 cents or more".

## The decision: `decide(request)`

| reason | rejected if |
| --- | --- |
| `too_late` | it is more than 30 days after the delivery |
| `opened` | the product was opened, and it is more than 14 days after the delivery |
| `too_many_returns` | there were more than 10 returns |
| `too_risky` | the score is 70 or more |

- The rules are checked in this order, and the first one that applies gives the reason.
- Day 30 is still in time, and so is day 14 for an opened product.

## The batch: `evaluate(lines)`

Returns a result for each line: a decision, or `{"line": 3, "error": "..."}` if the line is invalid.

- Lines are counted from 1. Blank lines count too, although they have no result.

## Files

| file | |
| --- | --- |
| `flatjson.py` | the parser, with bugs |
| `policy.py` | the business rules, with bugs |
| `data/returns.txt` | lines from last week |
| `server.py` | an HTTP API that takes a batch of lines (locked) |
| `test_returns.py` | the public tests (locked) |
| `test_client.py` | evaluates `data/returns.txt`, change it freely |
