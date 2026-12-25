# Rate Limiter

`rate_limiter.py` holds two strategies and the `RateLimiter` that uses one of them. Time is always passed in or read
from an injected clock, in seconds, so nothing here sleeps.

## Decision

Every check returns a `Decision`:

| field | meaning |
| --- | --- |
| `allowed` | `True` if the request is accepted |
| `remaining` | whole requests that would still be accepted right after this one |
| `retry_after` | `0.0` if accepted, otherwise the seconds until a request would be accepted |

## `SlidingWindow(limit, window)`

Accepts at most `limit` requests in any `window` seconds.

- `check(key, now)` decides one request. `key` is any hashable value; each key has its own window.
- A request leaves the window **as soon as it is `window` seconds old**: with `window=10`, a request accepted at 0
  no longer counts at 10.
- A rejected request uses no capacity. Hammering the limiter never extends the wait.
- When rejected, `remaining` is 0 and `retry_after` is the time until the **oldest** accepted request leaves the window.

## `TokenBucket(capacity, refill_rate)`

Every accepted request spends one token. Tokens come back at `refill_rate` per second.

- A new key starts with a full bucket of `capacity` tokens.
- Tokens refill **continuously**: with a rate of 2, a quarter of a second adds half a token. Fractions are kept.
- A bucket never holds more than `capacity` tokens.
- A request needs one whole token. `remaining` is the number of whole tokens left.
- When rejected, `retry_after` is the time until the bucket holds one whole token.

## `RateLimiter(strategy, clock)`

- `allow(client, resource)` asks the strategy about one request made now (`clock()`) and returns its `Decision`.
- Every pair of client and resource has its own state, whatever characters the names contain:
  `("ab", "c")` and `("a", "bc")` are different.
- `stats(client)` returns `{"accepted": n, "rejected": n}` for one client across all resources. A client that was never
  seen gets zeros, and asking about it changes nothing. Changing the returned dict changes nothing either.
- Requests arrive on many threads. Deciding a request and updating the state and the statistics is **one atomic step**.

## Files

| file | |
| --- | --- |
| `rate_limiter.py` | your work goes here |
| `server.py` | the HTTP gateway in front of it (locked) |
| `test_rate_limiter.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |

Try it by hand: `python server.py`, then
`curl -X POST localhost:8000/v1/chat -H "X-Client-Id: ada"`.
