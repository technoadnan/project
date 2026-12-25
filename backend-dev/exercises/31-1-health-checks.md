---
id: health-checks
lesson: 31
title: Liveness, readiness and version
level: medium
kind: api
mins: 20
summary: Health endpoints an orchestrator can trust: cheap liveness, timed dependency checks, a version to verify deploys.
---
Kubernetes and load balancers decide what to do with your process by calling it:

- **Liveness** (`/healthz`): "is the process stuck?" If this fails, it gets **restarted**. It must not check dependencies: a database outage shouldn't restart every app server.
- **Readiness** (`/readyz`): "should I send it traffic?" This one checks dependencies.
- **Version** (`/version`): what's running, so you can confirm a deploy actually happened.

Build them:

- `GET /healthz` → `200 {"status": "ok"}`, calling no checks.
- `GET /readyz` runs every function in `CHECKS` **concurrently**, each with a `CHECK_TIMEOUT`. A check passes by returning; it fails by raising or timing out. Answer `200 {"status": "ready", "checks": {...}}` when all pass, else `503 {"status": "not ready", "checks": {...}}`. Each check's value is `"ok"`, `"timeout"` or `"error: <message>"`.
- `GET /version` → `{"version": APP_VERSION, "commit": GIT_SHA}`.

## Hints
- `asyncio.wait_for(check(), CHECK_TIMEOUT)` and catch `asyncio.TimeoutError` separately from `Exception`.
- Wrap one check in `async def run(name, check)` that returns `(name, result)`, then `asyncio.gather` them all.
- Look up `CHECKS` and `CHECK_TIMEOUT` when the request comes in: the checks swap them.

## Starter
```python
import asyncio
import os

from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI()

APP_VERSION = "1.4.2"
GIT_SHA = os.environ.get("GIT_SHA", "unknown")
CHECK_TIMEOUT = 0.5


async def check_database():
    await asyncio.sleep(0.01)  # SELECT 1


async def check_cache():
    await asyncio.sleep(0.01)  # PING


CHECKS = {"database": check_database, "cache": check_cache}


@app.get("/healthz")
async def healthz():
    await check_database()
    return {"status": "ok"}


@app.get("/readyz")
async def readyz():
    return {"status": "ready"}
```

## Solution
```python
import asyncio
import os

from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI()

APP_VERSION = "1.4.2"
GIT_SHA = os.environ.get("GIT_SHA", "unknown")
CHECK_TIMEOUT = 0.5


async def check_database():
    await asyncio.sleep(0.01)  # SELECT 1


async def check_cache():
    await asyncio.sleep(0.01)  # PING


CHECKS = {"database": check_database, "cache": check_cache}


async def run(name, check):
    try:
        await asyncio.wait_for(check(), CHECK_TIMEOUT)
        return name, "ok"
    except asyncio.TimeoutError:
        return name, "timeout"
    except Exception as exc:
        return name, f"error: {exc}"


@app.get("/healthz")
async def healthz():
    return {"status": "ok"}


@app.get("/readyz")
async def readyz():
    results = dict(await asyncio.gather(*(run(name, check) for name, check in CHECKS.items())))
    if all(v == "ok" for v in results.values()):
        return {"status": "ready", "checks": results}
    return JSONResponse({"status": "not ready", "checks": results}, status_code=503)


@app.get("/version")
def version():
    return {"version": APP_VERSION, "commit": GIT_SHA}
```

## Checks
```python
import asyncio
import time


def counting(m):
    calls = []

    def wrap(name, delay=0.0, fail=None):
        async def check():
            calls.append(name)
            await asyncio.sleep(delay)
            if fail:
                raise ConnectionError(fail)
        return check

    return calls, wrap


async def test_liveness(m, c):
    """/healthz is 200 and checks nothing"""
    calls, wrap = counting(m)
    m.CHECKS = {"database": wrap("database", fail="down")}
    r = await c.get("/healthz")
    assert r.status_code == 200 and r.json() == {"status": "ok"}, f"Got {r.status_code} {r.text}"
    assert calls == [], "/healthz must not call dependency checks: a database outage would restart every server"


async def test_ready(m, c):
    """All checks pass: 200 ready"""
    r = await c.get("/readyz")
    assert r.status_code == 200, f"Expected 200, got {r.status_code}"
    assert r.json() == {"status": "ready", "checks": {"database": "ok", "cache": "ok"}}, f"Got {r.json()}"


async def test_not_ready(m, c):
    """A failing check: 503 with the error"""
    _, wrap = counting(m)
    m.CHECKS = {"database": wrap("database"), "cache": wrap("cache", fail="connection refused")}
    r = await c.get("/readyz")
    assert r.status_code == 503, f"A failing check should make /readyz 503, got {r.status_code}"
    assert r.json() == {"status": "not ready", "checks": {"database": "ok", "cache": "error: connection refused"}}, f"Got {r.json()}"


async def test_timeout(m, c):
    """A hanging check times out"""
    _, wrap = counting(m)
    m.CHECK_TIMEOUT = 0.1
    m.CHECKS = {"database": wrap("database", delay=10)}
    start = time.perf_counter()
    r = await c.get("/readyz")
    took = time.perf_counter() - start
    assert r.status_code == 503 and r.json()["checks"] == {"database": "timeout"}, f"Got {r.status_code} {r.text}"
    assert took < 1, f"With CHECK_TIMEOUT=0.1, /readyz took {took:.1f} s"


async def test_concurrent(m, c):
    """Checks run at the same time"""
    _, wrap = counting(m)
    m.CHECKS = {name: wrap(name, delay=0.15) for name in ("database", "cache", "queue", "search")}
    start = time.perf_counter()
    r = await c.get("/readyz")
    took = time.perf_counter() - start
    assert r.status_code == 200
    assert took < 0.45, f"Four 150 ms checks took {took * 1000:.0f} ms: run them concurrently (about 150 ms)"


async def test_version(m, c):
    """/version reports the version and commit"""
    r = await c.get("/version")
    assert r.status_code == 200 and r.json() == {"version": m.APP_VERSION, "commit": m.GIT_SHA}, f"Got {r.status_code} {r.text}"
```

## Try
```http
GET /readyz
```

```http
GET /version
```

## Takeaway
Keep readiness checks cheap (`SELECT 1`, `PING`) because they run every few seconds on every instance. And think about what "not ready" means for a shared dependency: if the database is down, every instance goes unready at once, and the load balancer has nowhere to send traffic. Sometimes serving errors fast is the better outcome.
