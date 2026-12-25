---
id: rate-limit
lesson: 21
title: Token-bucket rate limiting
level: hard
kind: api
mins: 25
summary: Allow bursts, refill steadily, answer 429 with Retry-After, and keep every client separate.
---
One client in a loop can starve everyone else. A **token bucket** is the classic limiter: each client has a bucket of `CAPACITY` tokens; each request takes one; tokens refill at `REFILL_RATE` per second, never above capacity. Bursts are fine, sustained floods are not.

Write middleware that limits every route except `/healthz`:

- The client is identified by its `X-API-Key` header, or by `request.client.host` when there isn't one.
- A request with a token available goes through. Add `X-RateLimit-Limit` (the capacity) and `X-RateLimit-Remaining` (whole tokens left after this request).
- Without a token: `429` with `{"error": "rate_limited"}`, `Retry-After` set to the whole seconds (rounded **up**) until one token is back, and `X-RateLimit-Remaining: 0`.

Get the time from `clock()`; the checks control it.

## Hints
- Refill lazily: store `(tokens, last_seen)` per client. On each request, `tokens = min(CAPACITY, tokens + (now - last_seen) * REFILL_RATE)`.
- New clients start with a full bucket.
- Time until the next token: `(1 - tokens) / REFILL_RATE`; `math.ceil` it.

## Starter
```python
import math
import time

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI()

clock = time.monotonic  # the checks replace this
CAPACITY = 5
REFILL_RATE = 1.0  # tokens per second
BUCKETS: dict[str, tuple[float, float]] = {}  # client -> (tokens, last_seen)


# TODO: rate-limiting middleware


@app.get("/search")
def search(q: str = ""):
    return {"results": [], "q": q}


@app.get("/healthz")
def healthz():
    return {"status": "ok"}
```

## Solution
```python
import math
import time

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI()

clock = time.monotonic  # the checks replace this
CAPACITY = 5
REFILL_RATE = 1.0  # tokens per second
BUCKETS: dict[str, tuple[float, float]] = {}  # client -> (tokens, last_seen)


def take_token(client: str) -> tuple[bool, float]:
    now = clock()
    tokens, last = BUCKETS.get(client, (CAPACITY, now))
    tokens = min(CAPACITY, tokens + (now - last) * REFILL_RATE)
    allowed = tokens >= 1
    if allowed:
        tokens -= 1
    BUCKETS[client] = (tokens, now)
    return allowed, tokens


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    if request.url.path == "/healthz":
        return await call_next(request)
    client = request.headers.get("x-api-key") or (request.client.host if request.client else "unknown")
    allowed, tokens = take_token(client)
    headers = {"X-RateLimit-Limit": str(CAPACITY), "X-RateLimit-Remaining": str(math.floor(tokens))}
    if not allowed:
        retry = math.ceil((1 - tokens) / REFILL_RATE)
        return JSONResponse({"error": "rate_limited"}, status_code=429, headers={**headers, "Retry-After": str(retry)})
    response = await call_next(request)
    response.headers.update(headers)
    return response


@app.get("/search")
def search(q: str = ""):
    return {"results": [], "q": q}


@app.get("/healthz")
def healthz():
    return {"status": "ok"}
```

## Checks
```python
def fake_clock(m, start=500.0):
    now = [start]
    m.clock = lambda: now[0]
    return now


def key(k):
    return {"X-API-Key": k}


async def test_burst(m, c):
    """A full bucket allows CAPACITY requests, then 429"""
    fake_clock(m)
    codes = [(await c.get("/search", headers=key("alice"))).status_code for _ in range(6)]
    assert codes == [200] * 5 + [429], f"Expected five 200s then a 429, got {codes}"


async def test_headers(m, c):
    """Limit and Remaining headers count down"""
    fake_clock(m)
    remaining = []
    for _ in range(5):
        r = await c.get("/search", headers=key("bob"))
        assert r.headers.get("x-ratelimit-limit") == "5", f"X-RateLimit-Limit should be 5, got {r.headers.get('x-ratelimit-limit')!r}"
        remaining.append(r.headers.get("x-ratelimit-remaining"))
    assert remaining == ["4", "3", "2", "1", "0"], f"X-RateLimit-Remaining should count 4..0, got {remaining}"


async def test_429(m, c):
    """A limited request gets 429, a JSON error and Retry-After"""
    now = fake_clock(m)
    for _ in range(5):
        await c.get("/search", headers=key("carol"))
    now[0] += 0.25
    r = await c.get("/search", headers=key("carol"))
    assert r.status_code == 429, f"Expected 429, got {r.status_code}"
    assert r.json() == {"error": "rate_limited"}, f"Got {r.text}"
    assert r.headers.get("retry-after") == "1", f"0.75 s until the next token rounds up to Retry-After: 1, got {r.headers.get('retry-after')!r}"
    assert r.headers.get("x-ratelimit-remaining") == "0"


async def test_refill(m, c):
    """Tokens refill over time, up to CAPACITY"""
    now = fake_clock(m)
    for _ in range(5):
        await c.get("/search", headers=key("dave"))
    now[0] += 2
    codes = [(await c.get("/search", headers=key("dave"))).status_code for _ in range(3)]
    assert codes == [200, 200, 429], f"After 2 seconds, 2 tokens are back: expected [200, 200, 429], got {codes}"
    now[0] += 3600
    codes = [(await c.get("/search", headers=key("dave"))).status_code for _ in range(6)]
    assert codes == [200] * 5 + [429], f"An idle bucket refills only up to CAPACITY (5), got {codes}"


async def test_per_client(m, c):
    """Clients have separate buckets"""
    fake_clock(m)
    for _ in range(6):
        await c.get("/search", headers=key("eve"))
    r = await c.get("/search", headers=key("frank"))
    assert r.status_code == 200, "One client being limited must not affect another"
    r = await c.get("/search")
    assert r.status_code == 200, "Clients without a key are tracked by IP, separately from keyed clients"


async def test_health_exempt(m, c):
    """/healthz is never limited"""
    fake_clock(m)
    codes = {(await c.get("/healthz")).status_code for _ in range(20)}
    assert codes == {200}, f"/healthz should never be rate limited, got {codes}"
```

## Try
```http
GET /search?q=backend
X-API-Key: demo
```

## Takeaway
With several servers, buckets must live in a shared store such as Redis, updated atomically (a Lua script or `INCR` with expiry), or each server allows `CAPACITY` on its own. Limiting by IP alone also punishes everyone behind one office NAT, so prefer API keys or user IDs when you have them.
