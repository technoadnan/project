---
id: hello-backend
lesson: 01
title: Your first endpoints
level: easy
kind: api
mins: 5
summary: Two JSON endpoints and a health check. A warm-up that shows how practice works.
---
Every backend starts the same way: a process waits for HTTP requests and answers each one with a response. In FastAPI you create an `app`, then attach a function to each **method + path**. Whatever the function returns becomes the JSON body.

Build two endpoints:

- `GET /` returns `{"message": "Hello, backend"}`.
- `GET /health` returns `{"status": "ok"}`. Load balancers and orchestrators call a route like this to decide whether your process should get traffic.

Press **Run checks** (or Ctrl/⌘ + Enter) to grade your code. Use the **Request** tab to call your own API, just like a client would.

## Hints
- `@app.get("/health")` above a function registers it for `GET /health`.
- Return a plain `dict`; FastAPI serializes it to JSON and sets `Content-Type: application/json`.

## Starter
```python
from fastapi import FastAPI

app = FastAPI()


@app.get("/")
def home():
    return {"message": "TODO"}


# Add GET /health below
```

## Solution
```python
from fastapi import FastAPI

app = FastAPI()


@app.get("/")
def home():
    return {"message": "Hello, backend"}


@app.get("/health")
def health():
    return {"status": "ok"}
```

## Checks
```python
async def test_home(c):
    """GET / returns {"message": "Hello, backend"}"""
    r = await c.get("/")
    assert r.status_code == 200, f"Expected status 200, got {r.status_code}"
    assert r.json() == {"message": "Hello, backend"}, f"Expected {{'message': 'Hello, backend'}}, got {r.json()}"


async def test_health(c):
    """GET /health returns {"status": "ok"}"""
    r = await c.get("/health")
    assert r.status_code != 404, "GET /health returned 404 Not Found. Add the route."
    assert r.status_code == 200, f"Expected status 200, got {r.status_code}"
    assert r.json() == {"status": "ok"}, f"Expected {{'status': 'ok'}}, got {r.json()}"


async def test_json(c):
    """Both answer with Content-Type: application/json"""
    for path in ("/", "/health"):
        r = await c.get(path)
        assert r.status_code == 200, f"GET {path} returned {r.status_code}"
        kind = r.headers.get("content-type", "")
        assert kind.startswith("application/json"), f"GET {path} has Content-Type {kind!r}"
```

## Try
```http
GET /
```

```http
GET /health
```

## Takeaway
A route is just **method + path → function**. The framework parses the request, calls your function and turns the return value into a response with a status code, headers and a body. Everything else in this course builds on that loop.
