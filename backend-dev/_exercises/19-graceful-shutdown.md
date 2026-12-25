---
id: graceful-shutdown
lesson: 19
title: Shut down without dropping requests
level: hard
kind: api
mins: 30
summary: Use lifespan to stop taking traffic, let in-flight requests finish, then close connections.
---
Every deploy stops your old processes. If one dies mid-request, a user sees an error. A graceful shutdown is a sequence:

1. **Fail readiness**: `/readyz` returns `503`, so the load balancer stops sending new traffic.
2. **Drain**: wait for requests already running to finish, but no longer than `DRAIN_TIMEOUT` seconds.
3. **Close resources**: the database pool, then flush buffered logs.

Build it with FastAPI's **lifespan**: code before `yield` runs at startup, code after it at shutdown.

- Startup: `await POOL.connect()`, then mark the app ready.
- `/healthz` (liveness) is always `200`. `/readyz` is `200` when ready, `503` otherwise.
- Count in-flight requests with middleware.
- Shutdown: not ready → wait until nothing is in flight (poll with `await asyncio.sleep(0.005)`) or `DRAIN_TIMEOUT` passes → `await POOL.close()` → `flush_logs()`.

## Hints
- `@asynccontextmanager async def lifespan(app): ...; yield; ...` and `FastAPI(lifespan=lifespan)`.
- Store state in the `STATE` dict so the middleware and routes share it.
- Read `DRAIN_TIMEOUT` when shutdown starts (the checks shorten it), and use `time.monotonic()` for the deadline.
- Don't count `/healthz` and `/readyz` as in-flight work.

## Starter
```python
import asyncio
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class Pool:
    """A pretend database pool."""

    def __init__(self):
        self.connected = False
        self.closed = False

    async def connect(self):
        await asyncio.sleep(0)
        self.connected = True

    async def query(self, sql):
        if not self.connected or self.closed:
            raise RuntimeError("pool is closed")
        await asyncio.sleep(0.05)
        return [{"ok": 1}]

    async def close(self):
        self.connected = False
        self.closed = True


POOL = Pool()
STATE = {"ready": False, "in_flight": 0}
DRAIN_TIMEOUT = 5.0
LOG_BUFFER: list[str] = []
FLUSHED: list[str] = []


def flush_logs():
    FLUSHED.extend(LOG_BUFFER)
    LOG_BUFFER.clear()


app = FastAPI()


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/readyz")
def readyz():
    return {"status": "ready"}


@app.get("/report")
async def report():
    rows = await POOL.query("SELECT 1")
    LOG_BUFFER.append("report served")
    return {"rows": rows}


@app.get("/stuck")
async def stuck():
    await asyncio.sleep(60)
    return {"never": True}
```

## Solution
```python
import asyncio
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class Pool:
    """A pretend database pool."""

    def __init__(self):
        self.connected = False
        self.closed = False

    async def connect(self):
        await asyncio.sleep(0)
        self.connected = True

    async def query(self, sql):
        if not self.connected or self.closed:
            raise RuntimeError("pool is closed")
        await asyncio.sleep(0.05)
        return [{"ok": 1}]

    async def close(self):
        self.connected = False
        self.closed = True


POOL = Pool()
STATE = {"ready": False, "in_flight": 0}
DRAIN_TIMEOUT = 5.0
LOG_BUFFER: list[str] = []
FLUSHED: list[str] = []


def flush_logs():
    FLUSHED.extend(LOG_BUFFER)
    LOG_BUFFER.clear()


@asynccontextmanager
async def lifespan(app):
    await POOL.connect()
    STATE["ready"] = True
    yield
    STATE["ready"] = False
    deadline = time.monotonic() + DRAIN_TIMEOUT
    while STATE["in_flight"] > 0 and time.monotonic() < deadline:
        await asyncio.sleep(0.005)
    await POOL.close()
    flush_logs()


app = FastAPI(lifespan=lifespan)


@app.middleware("http")
async def track_in_flight(request: Request, call_next):
    if request.url.path in ("/healthz", "/readyz"):
        return await call_next(request)
    STATE["in_flight"] += 1
    try:
        return await call_next(request)
    finally:
        STATE["in_flight"] -= 1


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/readyz")
def readyz():
    if not STATE["ready"]:
        return JSONResponse({"status": "shutting down"}, status_code=503)
    return {"status": "ready"}


@app.get("/report")
async def report():
    rows = await POOL.query("SELECT 1")
    LOG_BUFFER.append("report served")
    return {"rows": rows}


@app.get("/stuck")
async def stuck():
    await asyncio.sleep(60)
    return {"never": True}
```

## Checks
```python
import asyncio


async def test_startup(m, app):
    """Startup connects the pool and becomes ready"""
    async with lifespan(app):
        assert m.POOL.connected, "Connect the pool at startup (in the lifespan, before yield)"
        async with client_for(app) as c:
            assert (await c.get("/readyz")).status_code == 200, "/readyz should be 200 after startup"
            r = await c.get("/report")
            assert r.status_code == 200, f"/report should work once started, got {r.status_code}"


async def test_shutdown_closes(m, app):
    """Shutdown closes the pool and flushes logs"""
    async with lifespan(app):
        async with client_for(app) as c:
            await c.get("/report")
    assert m.POOL.closed, "Close the pool at shutdown (after yield)"
    assert m.FLUSHED == ["report served"], f"Flush buffered logs at shutdown, FLUSHED is {m.FLUSHED}"


async def test_not_ready_before_start(app):
    """Before startup /readyz is 503, /healthz is 200"""
    async with client_for(app) as c:
        assert (await c.get("/readyz")).status_code == 503, "Not ready before startup"
        assert (await c.get("/healthz")).status_code == 200, "Liveness is always 200"


async def test_drains(m, app):
    """In-flight requests finish before the pool closes"""
    life = lifespan(app)
    await life.__aenter__()
    async with client_for(app) as c:
        running = asyncio.create_task(c.get("/report"))
        await asyncio.sleep(0.01)
        stopping = asyncio.create_task(life.__aexit__(None, None, None))
        await asyncio.sleep(0.01)
        r = await c.get("/readyz")
        assert r.status_code == 503, f"/readyz should be 503 while shutting down, got {r.status_code}"
        assert (await c.get("/healthz")).status_code == 200, "/healthz stays 200 while draining"
        assert not m.POOL.closed, "The pool was closed while a request was still running"
        r = await running
        assert r.status_code == 200, f"The in-flight request should finish normally, got {r.status_code}"
        await asyncio.wait_for(stopping, 2)
    assert m.POOL.closed and m.FLUSHED == ["report served"]


async def test_drain_timeout(m, app):
    """A stuck request can't block shutdown past DRAIN_TIMEOUT"""
    m.DRAIN_TIMEOUT = 0.1
    life = lifespan(app)
    await life.__aenter__()
    async with client_for(app) as c:
        stuck = asyncio.create_task(c.get("/stuck"))
        await asyncio.sleep(0.01)
        try:
            await asyncio.wait_for(life.__aexit__(None, None, None), 1.5)
        except asyncio.TimeoutError:
            raise AssertionError("Shutdown waited forever for a stuck request: give up after DRAIN_TIMEOUT")
        finally:
            stuck.cancel()
    assert m.POOL.closed, "After the drain timeout, close the pool anyway"
```

## Takeaway
Kubernetes sends `SIGTERM`, waits `terminationGracePeriodSeconds` (30 by default), then sends `SIGKILL`. Uvicorn turns `SIGTERM` into exactly this lifespan shutdown, so the drain timeout must fit inside that window. Queue workers follow the same idea: finish the current job, take no new ones.
