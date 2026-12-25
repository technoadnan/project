---
id: request-context
lesson: 10
title: Request IDs with middleware and context
level: medium
kind: api
mins: 20
summary: Tag every log line with the request's ID without passing it through every function.
---
When ten requests run at once, logs interleave. A **request ID** ties each line to its request. Passing it as an argument through every function is noise, so backends keep it in **request context**. In Python that's a `contextvars.ContextVar`: each request (each asyncio task) sees its own value.

Write middleware that:

- reads `X-Request-ID` from the request, or generates one (`uuid4().hex`) when it's missing **or** isn't 1–64 characters of letters, digits and `-` (never echo arbitrary client text into your logs)
- stores it in the `request_id` context variable
- adds `X-Request-ID` and `X-Process-Time` (milliseconds as a number, like `3.2`) to the response

Then make `log()` prefix each line with `[<request id>]`, read from context. The handlers already call `log()` and don't know about IDs.

## Hints
- `@app.middleware("http")` gives you `async def mw(request, call_next)`.
- `token = request_id.set(value)` … `request_id.reset(token)` in a `finally`.
- A module-level global would *seem* to work, until two requests overlap. One check runs requests concurrently.
- `time.perf_counter()` before and after `await call_next(request)`.

## Starter
```python
import asyncio
import re
import time
import uuid
from contextvars import ContextVar

from fastapi import FastAPI, Request

app = FastAPI()

request_id: ContextVar[str] = ContextVar("request_id", default="-")
LOGS: list[str] = []
VALID_ID = re.compile(r"[A-Za-z0-9-]{1,64}")


def log(message: str):
    LOGS.append(message)


# TODO: middleware


@app.get("/work/{name}")
async def work(name: str):
    log(f"start {name}")
    await asyncio.sleep(0.01)  # pretend to call a database
    log(f"done {name}")
    return {"ok": True}
```

## Solution
```python
import asyncio
import re
import time
import uuid
from contextvars import ContextVar

from fastapi import FastAPI, Request

app = FastAPI()

request_id: ContextVar[str] = ContextVar("request_id", default="-")
LOGS: list[str] = []
VALID_ID = re.compile(r"[A-Za-z0-9-]{1,64}")


def log(message: str):
    LOGS.append(f"[{request_id.get()}] {message}")


@app.middleware("http")
async def request_context(request: Request, call_next):
    incoming = request.headers.get("x-request-id", "")
    rid = incoming if VALID_ID.fullmatch(incoming) else uuid.uuid4().hex
    token = request_id.set(rid)
    started = time.perf_counter()
    try:
        response = await call_next(request)
    finally:
        request_id.reset(token)
    response.headers["X-Request-ID"] = rid
    response.headers["X-Process-Time"] = f"{(time.perf_counter() - started) * 1000:.1f}"
    return response


@app.get("/work/{name}")
async def work(name: str):
    log(f"start {name}")
    await asyncio.sleep(0.01)  # pretend to call a database
    log(f"done {name}")
    return {"ok": True}
```

## Checks
```python
import asyncio
import re


async def test_echo(c):
    """A valid incoming X-Request-ID is kept and echoed"""
    r = await c.get("/work/a", headers={"X-Request-ID": "abc-123"})
    assert r.headers.get("x-request-id") == "abc-123", f"Expected X-Request-ID 'abc-123', got {r.headers.get('x-request-id')!r}"


async def test_generate(c):
    """A missing ID is generated, unique per request"""
    a = (await c.get("/work/a")).headers.get("x-request-id")
    b = (await c.get("/work/b")).headers.get("x-request-id")
    assert a and b, "Generate an X-Request-ID when the client didn't send one"
    assert a != b, "Each request needs its own ID"


async def test_invalid(c):
    """Junk IDs are replaced, not echoed"""
    for junk in ("x" * 65, "evil\ttab", "<script>", "a b"):
        r = await c.get("/work/a", headers={"X-Request-ID": junk})
        rid = r.headers.get("x-request-id", "")
        assert rid != junk and re.fullmatch(r"[A-Za-z0-9-]{1,64}", rid), f"{junk!r} should be replaced with a generated ID, got {rid!r}"


async def test_process_time(c):
    """X-Process-Time is a number of milliseconds"""
    r = await c.get("/work/a")
    value = r.headers.get("x-process-time")
    assert value is not None, "Add an X-Process-Time header"
    assert float(value) >= 10 * 0.5, f"The handler sleeps 10 ms, so X-Process-Time should be about 10 or more, got {value}"


async def test_logs_tagged(m, c):
    """log() lines carry the request ID"""
    m.LOGS.clear()
    await c.get("/work/solo", headers={"X-Request-ID": "req-1"})
    assert m.LOGS == ["[req-1] start solo", "[req-1] done solo"], f"Got {m.LOGS}"


async def test_concurrent(m, c):
    """Overlapping requests keep their own IDs"""
    m.LOGS.clear()
    await asyncio.gather(*(c.get(f"/work/{n}", headers={"X-Request-ID": f"id-{n}"}) for n in ("a", "b", "c")))
    for n in ("a", "b", "c"):
        for step in ("start", "done"):
            assert f"[id-{n}] {step} {n}" in m.LOGS, f"Missing '[id-{n}] {step} {n}' in logs: requests got mixed up\n{m.LOGS}"
    assert m.request_id.get() == "-", "Reset the context variable after the request"
```

## Try
```http
GET /work/report
X-Request-ID: trace-42
```

```http
GET /work/report
```

## Takeaway
Real systems pass the request ID onward too: to downstream services in the same header, to queue jobs in their payload, and to error reports. One ID then follows a request across every service it touched: that's the core of distributed tracing.
