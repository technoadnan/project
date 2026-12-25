---
id: bounded-gather
lesson: 23
title: Concurrent calls, with limits
level: medium
kind: py
mins: 20
summary: Fetch many URLs at once without opening a thousand connections, and survive the ones that fail.
---
I/O-bound work is mostly waiting. `asyncio.gather` lets the waits overlap, so 50 calls of 100 ms take about 100 ms, not 5 seconds. But unlimited concurrency is its own problem: you open a thousand sockets and get rate-limited or banned. And one failure shouldn't throw away 49 good results.

Write `async fetch_all(urls, fetch, limit=5, timeout=2.0)`:

- Calls `await fetch(url)` for every URL, with **at most `limit` running at once**.
- Each call gets `timeout` seconds; a slow one becomes an error, not a hang.
- Returns one result per URL, **in the same order** as `urls`:
  - success: `{"url": url, "ok": True, "data": <result>}`
  - failure: `{"url": url, "ok": False, "error": <message>}`, where the message is `"timeout"` for timeouts and `str(exc)` otherwise
- Never raises because one call failed.

## Hints
- `sem = asyncio.Semaphore(limit)`, and `async with sem:` around each call.
- `await asyncio.wait_for(fetch(url), timeout)` raises `asyncio.TimeoutError` when time runs out.
- Write one `async def one(url)` that returns a result dict, then `await asyncio.gather(*(one(u) for u in urls))`. `gather` keeps the order.

## Starter
```python
import asyncio


async def fetch_all(urls, fetch, limit=5, timeout=2.0):
    results = []
    for url in urls:
        data = await fetch(url)  # one at a time, and the first failure kills everything
        results.append({"url": url, "ok": True, "data": data})
    return results
```

## Solution
```python
import asyncio


async def fetch_all(urls, fetch, limit=5, timeout=2.0):
    sem = asyncio.Semaphore(limit)

    async def one(url):
        async with sem:
            try:
                data = await asyncio.wait_for(fetch(url), timeout)
            except asyncio.TimeoutError:
                return {"url": url, "ok": False, "error": "timeout"}
            except Exception as exc:
                return {"url": url, "ok": False, "error": str(exc)}
            return {"url": url, "ok": True, "data": data}

    return await asyncio.gather(*(one(u) for u in urls))
```

## Checks
```python
import asyncio
import time


class FakeAPI:
    def __init__(self, delay=0.02):
        self.delay = delay
        self.running = 0
        self.peak = 0
        self.calls = 0

    async def __call__(self, url):
        self.calls += 1
        self.running += 1
        self.peak = max(self.peak, self.running)
        try:
            if "slow" in url:
                await asyncio.sleep(5)
            await asyncio.sleep(self.delay)
            if "bad" in url:
                raise ValueError(f"500 from {url}")
            return url.upper()
        finally:
            self.running -= 1


async def test_results(m):
    """Every URL gets a result, in order"""
    api = FakeAPI()
    urls = [f"/item/{i}" for i in range(8)]
    out = await m.fetch_all(urls, api, limit=3)
    assert [r["url"] for r in out] == urls, "Results must be in the same order as the URLs"
    assert all(r == {"url": u, "ok": True, "data": u.upper()} for r, u in zip(out, urls)), f"Got {out[:2]}..."


async def test_concurrent(m):
    """Calls overlap"""
    api = FakeAPI(delay=0.05)
    start = time.perf_counter()
    await m.fetch_all([f"/u/{i}" for i in range(10)], api, limit=10)
    took = time.perf_counter() - start
    assert took < 0.3, f"10 calls of 50 ms with limit=10 should take about 50 ms, took {took * 1000:.0f} ms. Are they running one at a time?"


async def test_limit(m):
    """Never more than limit at once"""
    api = FakeAPI()
    await m.fetch_all([f"/u/{i}" for i in range(20)], api, limit=4)
    assert api.peak == 4, f"With limit=4, at most 4 calls should run at once (and 4 should), peak was {api.peak}"
    assert api.calls == 20


async def test_errors(m):
    """A failure is captured, not raised"""
    api = FakeAPI()
    out = await m.fetch_all(["/ok/1", "/bad/2", "/ok/3"], api)
    assert [r["ok"] for r in out] == [True, False, True], f"Got {out}"
    assert out[1] == {"url": "/bad/2", "ok": False, "error": "500 from /bad/2"}, f"Got {out[1]}"


async def test_timeout(m):
    """A slow call times out without blocking the rest"""
    api = FakeAPI()
    start = time.perf_counter()
    out = await m.fetch_all(["/slow/1", "/ok/2"], api, timeout=0.1)
    took = time.perf_counter() - start
    assert out[0] == {"url": "/slow/1", "ok": False, "error": "timeout"}, f"Got {out[0]}"
    assert out[1]["ok"] is True
    assert took < 1, f"The timeout is 0.1 s, but fetch_all took {took:.1f} s"
```

## Takeaway
This is the shape of every fan-out: calling 20 microservices for a dashboard, crawling, sending notifications. In threaded code the same idea is a pool with N workers. Always pick a limit: the service you're calling has one whether you know it or not.
