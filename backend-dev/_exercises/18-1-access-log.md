---
id: access-log
lesson: 18
title: Structured access logs
level: medium
kind: api
mins: 20
summary: One JSON line per request, with the fields you'll search by, and nothing you'd regret storing.
---
`print(f"got request {request}")` is useless at scale. Log platforms (Loki, Datadog, CloudWatch) want **structured** lines: one JSON object per event, so you can filter `status >= 500 AND path = "/checkout"`.

Replace the starter's logging middleware. For every request, append **one JSON string** to `LOG` with:

- `level`: `"info"` for status < 400, `"warn"` for 4xx, `"error"` for 5xx
- `method`, `path` (**without** the query string: tokens often hide there), `status`
- `duration_ms`: a number
- `request_id`: from `X-Request-ID`, or a generated one
- `user_agent`: the `User-Agent` header, or `null`

Never log headers wholesale: no `Authorization`, no `Cookie`. A request that crashes is still logged, with status `500`.

## Hints
- `json.dumps({...})` makes the line.
- `request.url.path` has no query string.
- Wrap `await call_next(request)` in `try/except`: if it raises, log status 500, then `raise` again so the app still returns its 500.

## Starter
```python
import json
import time
import uuid

from fastapi import FastAPI, HTTPException, Request

app = FastAPI()

LOG: list[str] = []


@app.middleware("http")
async def access_log(request: Request, call_next):
    response = await call_next(request)
    LOG.append(f"{request.method} {request.url} {dict(request.headers)} -> {response.status_code}")
    return response


@app.get("/orders/{order_id}")
def get_order(order_id: int):
    if order_id > 100:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"id": order_id}


@app.get("/boom")
def boom():
    raise RuntimeError("database connection lost")
```

## Solution
```python
import json
import time
import uuid

from fastapi import FastAPI, HTTPException, Request

app = FastAPI()

LOG: list[str] = []


def level_for(status: int) -> str:
    return "error" if status >= 500 else "warn" if status >= 400 else "info"


@app.middleware("http")
async def access_log(request: Request, call_next):
    started = time.perf_counter()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        return response
    finally:
        LOG.append(json.dumps({
            "level": level_for(status),
            "method": request.method,
            "path": request.url.path,
            "status": status,
            "duration_ms": round((time.perf_counter() - started) * 1000, 2),
            "request_id": request.headers.get("x-request-id") or uuid.uuid4().hex,
            "user_agent": request.headers.get("user-agent"),
        }))


@app.get("/orders/{order_id}")
def get_order(order_id: int):
    if order_id > 100:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"id": order_id}


@app.get("/boom")
def boom():
    raise RuntimeError("database connection lost")
```

## Checks
```python
import json

FIELDS = {"level", "method", "path", "status", "duration_ms", "request_id", "user_agent"}


def lines(m):
    out = []
    for raw in m.LOG:
        try:
            out.append(json.loads(raw))
        except (TypeError, ValueError):
            raise AssertionError(f"Every LOG entry should be a JSON string, got {raw!r:.120}")
    return out


async def test_one_line(m, c):
    """One JSON line per request with the fields"""
    m.LOG.clear()
    await c.get("/orders/7", headers={"User-Agent": "checks/1.0", "X-Request-ID": "r-1"})
    got = lines(m)
    assert len(got) == 1, f"Expected one log line, got {len(got)}"
    entry = got[0]
    assert set(entry) == FIELDS, f"Expected fields {sorted(FIELDS)}, got {sorted(entry)}"
    assert (entry["level"], entry["method"], entry["path"], entry["status"]) == ("info", "GET", "/orders/7", 200), f"Got {entry}"
    assert entry["request_id"] == "r-1" and entry["user_agent"] == "checks/1.0", f"Got {entry}"
    assert isinstance(entry["duration_ms"], (int, float)), "duration_ms should be a number"


async def test_levels(m, c):
    """4xx is warn"""
    m.LOG.clear()
    await c.get("/orders/500")
    entry = lines(m)[0]
    assert entry["status"] == 404 and entry["level"] == "warn", f"A 404 should be level warn, got {entry}"


async def test_crash_logged(m, c):
    """A crash is logged as a 500 error"""
    m.LOG.clear()
    r = await c.get("/boom")
    assert r.status_code == 500
    got = lines(m)
    assert len(got) == 1 and got[0]["status"] == 500 and got[0]["level"] == "error", f"A crashing request should log status 500, level error. Got {got}"


async def test_no_secrets(m, c):
    """No Authorization, cookies or query strings in the logs"""
    m.LOG.clear()
    await c.get(
        "/orders/7?token=sk_live_query",
        headers={"Authorization": "Bearer sk_live_header", "Cookie": "session=sk_live_cookie"},
    )
    text = "\n".join(m.LOG)
    for secret in ("sk_live_header", "sk_live_cookie", "sk_live_query", "Bearer"):
        assert secret not in text, f"The log contains {secret!r}"
    assert lines(m)[0]["path"] == "/orders/7", "Log the path without its query string"


async def test_generated_id(m, c):
    """A request without X-Request-ID still gets one"""
    m.LOG.clear()
    await c.get("/orders/1")
    await c.get("/orders/2")
    ids = [e["request_id"] for e in lines(m)]
    assert all(ids) and ids[0] != ids[1], f"Generate a unique request_id when none is sent, got {ids}"
```

## Try
```http
GET /orders/7?token=abc
Authorization: Bearer secret
```

```http
GET /boom
```

## Takeaway
Structured logs turn debugging into querying. Agree on field names across services (`request_id`, `user_id`, `duration_ms`) so one search finds a request everywhere it went. And keep the deny-list mindset: an access log is read by far more people than your database is.
