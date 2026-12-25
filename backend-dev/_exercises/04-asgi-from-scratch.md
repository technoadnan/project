---
id: asgi-from-scratch
lesson: 04
title: A web framework from scratch
level: medium
kind: api
mins: 20
summary: Skip FastAPI and route raw requests yourself, to see what every framework does for you.
---
FastAPI, Express and Django all sit on the same idea: a function that receives a request and sends back a response. In Python that contract is **ASGI**: `async def app(scope, receive, send)`. `scope["method"]` and `scope["path"]` describe the request; `send` writes the response.

Write `app` **without FastAPI**:

- `GET /` → `200` with `{"hello": "world"}`
- `GET /hello/<name>` → `200` with `{"message": "Hello, <name>"}`
- An unknown path → `404` with `{"error": "not found"}`
- A known path with the wrong method → `405` with `{"error": "method not allowed"}` and an `Allow: GET` header

`send_json` is done for you; your job is the routing.

## Hints
- Split the path: `"/hello/Ada".strip("/").split("/")` gives `["hello", "Ada"]`.
- Decide **which route** matches first, then check the **method**. That's how you tell 404 from 405.
- An empty name (`/hello/`) should not match.

## Starter
```python
import json


async def send_json(send, status, data, headers=None):
    body = json.dumps(data).encode()
    raw = [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]
    for k, v in (headers or {}).items():
        raw.append((k.lower().encode(), v.encode()))
    await send({"type": "http.response.start", "status": status, "headers": raw})
    await send({"type": "http.response.body", "body": body})


async def app(scope, receive, send):
    if scope["type"] != "http":
        return
    method, path = scope["method"], scope["path"]
    # TODO: route the request
    await send_json(send, 404, {"error": "not found"})
```

## Solution
```python
import json


async def send_json(send, status, data, headers=None):
    body = json.dumps(data).encode()
    raw = [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]
    for k, v in (headers or {}).items():
        raw.append((k.lower().encode(), v.encode()))
    await send({"type": "http.response.start", "status": status, "headers": raw})
    await send({"type": "http.response.body", "body": body})


def match(path):
    """Return (handler, params) for a path, or (None, None)."""
    parts = path.strip("/").split("/") if path.strip("/") else []
    if parts == []:
        return home, {}
    if len(parts) == 2 and parts[0] == "hello" and parts[1]:
        return hello, {"name": parts[1]}
    return None, None


def home():
    return {"hello": "world"}


def hello(name):
    return {"message": f"Hello, {name}"}


async def app(scope, receive, send):
    if scope["type"] != "http":
        return
    method, path = scope["method"], scope["path"]
    handler, params = match(path)
    if handler is None:
        await send_json(send, 404, {"error": "not found"})
    elif method != "GET":
        await send_json(send, 405, {"error": "method not allowed"}, {"Allow": "GET"})
    else:
        await send_json(send, 200, handler(**params))
```

## Checks
```python
async def test_home(c):
    """GET / returns {"hello": "world"}"""
    r = await c.get("/")
    assert r.status_code == 200, f"GET / returned {r.status_code}"
    assert r.json() == {"hello": "world"}, f"Got {r.json()}"


async def test_hello(c):
    """GET /hello/<name> greets by name"""
    for name in ("Ada", "Grace"):
        r = await c.get(f"/hello/{name}")
        assert r.status_code == 200, f"GET /hello/{name} returned {r.status_code}"
        assert r.json() == {"message": f"Hello, {name}"}, f"Got {r.json()}"


async def test_404(c):
    """Unknown paths are 404"""
    for path in ("/nope", "/hello", "/hello/", "/hello/a/b"):
        r = await c.get(path)
        assert r.status_code == 404, f"GET {path} should be 404, got {r.status_code}"
        assert r.json() == {"error": "not found"}, f"GET {path} body should be {{'error': 'not found'}}, got {r.text}"


async def test_405(c):
    """Wrong method on a known path is 405 with Allow: GET"""
    r = await c.post("/hello/Ada")
    assert r.status_code == 405, f"POST /hello/Ada should be 405, got {r.status_code}"
    assert r.headers.get("allow") == "GET", f"405 needs an 'Allow: GET' header, got {r.headers.get('allow')!r}"
    assert r.json() == {"error": "method not allowed"}, f"Got {r.text}"


async def test_json(c):
    """Every response is JSON"""
    for method, path in (("GET", "/"), ("GET", "/missing"), ("DELETE", "/")):
        r = await c.request(method, path)
        assert r.headers.get("content-type", "").startswith("application/json"), f"{method} {path} is not JSON"


def test_no_framework(m):
    """Doesn't use FastAPI or Starlette"""
    import sys
    used = [name for name in ("fastapi", "starlette") if any(getattr(v, "__module__", "") .startswith(name) for v in vars(m).values())]
    assert not used, f"main.py uses {', '.join(used)}. This one is about doing it by hand."
```

## Try
```http
GET /hello/Ada
```

```http
POST /hello/Ada
```

```http
GET /nope
```

## Takeaway
That's a router: match the path to a handler, check the method, call it, serialize the result. Frameworks add parsing, validation and docs on top, but this loop is the whole core. Notice the 404 vs 405 distinction: the path decides *what*, the method decides *how*.
