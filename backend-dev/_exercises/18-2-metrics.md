---
id: prometheus-metrics
lesson: 18
title: Expose Prometheus metrics
level: hard
kind: api
mins: 25
summary: Count requests by route template and status, and serve them in the Prometheus text format.
---
Logs tell you what happened to one request. **Metrics** tell you how the whole service is doing: request rate, error rate, latency. Prometheus scrapes a `/metrics` endpoint that serves plain text like:

```text
# TYPE http_requests_total counter
http_requests_total{method="GET",route="/users/{user_id}",status="200"} 3
# TYPE http_request_duration_seconds summary
http_request_duration_seconds_sum{route="/users/{user_id}"} 0.0123
http_request_duration_seconds_count{route="/users/{user_id}"} 3
```

Build it:

- Middleware counts every request by `method`, `route` and `status`, and adds its duration to a sum and count per `route`.
- `route` is the route **template** (`/users/{user_id}`), never the raw path: one label per user id would create millions of time series. Requests that match no route use `route="unmatched"`.
- `GET /metrics` returns the text format with content type `text/plain`. Requests to `/metrics` itself aren't counted.

## Hints
- After `await call_next(request)`, `request.scope.get("route")` is the matched route object; its `.path` is the template.
- `collections.Counter` keyed by `(method, route, status)` does the counting.
- `PlainTextResponse` from `fastapi.responses` sets the content type.

## Starter
```python
import time
from collections import Counter, defaultdict

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import PlainTextResponse

app = FastAPI()

REQUESTS: Counter = Counter()  # (method, route, status) -> count
DURATION_SUM: defaultdict = defaultdict(float)  # route -> seconds
DURATION_COUNT: Counter = Counter()  # route -> count


@app.get("/users/{user_id}")
def get_user(user_id: int):
    if user_id > 100:
        raise HTTPException(status_code=404, detail="User not found")
    return {"id": user_id}


@app.post("/users", status_code=201)
def create_user():
    return {"id": 101}


@app.get("/metrics")
def metrics():
    return PlainTextResponse("")
```

## Solution
```python
import time
from collections import Counter, defaultdict

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import PlainTextResponse

app = FastAPI()

REQUESTS: Counter = Counter()  # (method, route, status) -> count
DURATION_SUM: defaultdict = defaultdict(float)  # route -> seconds
DURATION_COUNT: Counter = Counter()  # route -> count


@app.middleware("http")
async def measure(request: Request, call_next):
    if request.url.path == "/metrics":
        return await call_next(request)
    started = time.perf_counter()
    response = await call_next(request)
    route = getattr(request.scope.get("route"), "path", "unmatched")
    REQUESTS[(request.method, route, str(response.status_code))] += 1
    DURATION_SUM[route] += time.perf_counter() - started
    DURATION_COUNT[route] += 1
    return response


@app.get("/users/{user_id}")
def get_user(user_id: int):
    if user_id > 100:
        raise HTTPException(status_code=404, detail="User not found")
    return {"id": user_id}


@app.post("/users", status_code=201)
def create_user():
    return {"id": 101}


@app.get("/metrics")
def metrics():
    lines = ["# TYPE http_requests_total counter"]
    for (method, route, status), n in sorted(REQUESTS.items()):
        lines.append(f'http_requests_total{{method="{method}",route="{route}",status="{status}"}} {n}')
    lines.append("# TYPE http_request_duration_seconds summary")
    for route in sorted(DURATION_COUNT):
        lines.append(f'http_request_duration_seconds_sum{{route="{route}"}} {DURATION_SUM[route]:.6f}')
        lines.append(f'http_request_duration_seconds_count{{route="{route}"}} {DURATION_COUNT[route]}')
    return PlainTextResponse("\n".join(lines) + "\n")
```

## Checks
```python
import re

LINE = re.compile(r'^([a-zA-Z_:][a-zA-Z0-9_:]*)\{(.*)\}\s+([0-9.eE+-]+)$')


async def scrape(c):
    r = await c.get("/metrics")
    assert r.status_code == 200, f"GET /metrics returned {r.status_code}"
    assert r.headers.get("content-type", "").startswith("text/plain"), f"/metrics should be text/plain, got {r.headers.get('content-type')!r}"
    samples = {}
    for line in r.text.splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        match = LINE.match(line.strip())
        assert match, f"Not a valid Prometheus sample line: {line!r}"
        name, labels, value = match.groups()
        pairs = tuple(sorted(re.findall(r'(\w+)="([^"]*)"', labels)))
        samples[(name, pairs)] = float(value)
    return samples


def get(samples, name, **labels):
    return samples.get((name, tuple(sorted(labels.items()))))


async def test_counts(c):
    """Requests are counted by method, route template and status"""
    for uid in (1, 2, 3):
        await c.get(f"/users/{uid}")
    await c.get("/users/500")
    await c.post("/users")
    s = await scrape(c)
    assert get(s, "http_requests_total", method="GET", route="/users/{user_id}", status="200") == 3, f"Expected 3 GET /users/{{user_id}} 200s. Samples: {sorted(k for k in s)}"
    assert get(s, "http_requests_total", method="GET", route="/users/{user_id}", status="404") == 1
    assert get(s, "http_requests_total", method="POST", route="/users", status="201") == 1


async def test_cardinality(c):
    """Raw paths never become labels"""
    for uid in range(1, 30):
        await c.get(f"/users/{uid}")
    s = await scrape(c)
    routes = {dict(labels).get("route") for (name, labels) in s if name == "http_requests_total"}
    assert all("{" in r or r in ("/users", "unmatched") for r in routes), f"Labels must use route templates, found {sorted(routes)}"


async def test_unmatched(c):
    """Unknown paths are counted as unmatched"""
    await c.get("/wp-admin/install.php")
    await c.get("/.env")
    s = await scrape(c)
    assert get(s, "http_requests_total", method="GET", route="unmatched", status="404") == 2, "Requests that match no route should use route='unmatched'"


async def test_duration(c):
    """Duration sum and count per route"""
    await c.get("/users/1")
    await c.get("/users/2")
    s = await scrape(c)
    count = get(s, "http_request_duration_seconds_count", route="/users/{user_id}")
    total = get(s, "http_request_duration_seconds_sum", route="/users/{user_id}")
    assert count == 2, f"Duration count for /users/{{user_id}} should be 2, got {count}"
    assert total is not None and 0 <= total < 5, f"Duration sum should be a small number of seconds, got {total}"


async def test_self_excluded(c):
    """Scraping /metrics doesn't count itself"""
    await scrape(c)
    await scrape(c)
    s = await scrape(c)
    routes = {dict(labels).get("route") for (name, labels) in s}
    assert "/metrics" not in routes, "Don't count requests to /metrics"
```

## Try
```http
GET /users/7
```

```http
GET /metrics
```

## Takeaway
From these two metrics Prometheus derives the golden signals: `rate(http_requests_total[5m])` is traffic, the share with `status=~"5.."` is the error rate, and `sum/count` is average latency. Real setups add a **histogram** so you can see p95 and p99, because averages hide the slow requests users complain about.
