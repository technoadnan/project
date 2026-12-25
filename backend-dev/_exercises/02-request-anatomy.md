---
id: request-anatomy
lesson: 02
title: Read the raw request
level: easy
kind: api
mins: 10
summary: Every framework hands you the same parts of a request. Reflect them back.
---
Frameworks look different, but underneath every one of them hands your code the same five things: the **method**, the **path**, the **query string**, the **headers** and the **body**. Learn to find them once and you can read any framework's docs in minutes.

Build `/inspect`, accepting both `GET` and `POST`, that answers with what it received:

```json
{
  "method": "POST",
  "path": "/inspect",
  "query": {"debug": "1"},
  "user_agent": "practice-client/1.0",
  "content_type": "application/json",
  "body_length": 17
}
```

- `query` is a plain object of the query parameters.
- `user_agent` and `content_type` come from the request headers, or `null` when missing.
- `body_length` is the number of **bytes** in the body (`0` for a `GET`).

## Hints
- Ask for `request: Request` in your function and FastAPI passes the raw request in.
- `request.query_params` behaves like a dict: `dict(request.query_params)`.
- Headers are case-insensitive: `request.headers.get("user-agent")`.
- The body is read asynchronously: `body = await request.body()` gives you bytes.

## Starter
```python
from fastapi import FastAPI, Request

app = FastAPI()


@app.api_route("/inspect", methods=["GET", "POST"])
async def inspect(request: Request):
    # The request object has everything: request.method, request.url.path,
    # request.query_params, request.headers and await request.body()
    return {"method": request.method}
```

## Solution
```python
from fastapi import FastAPI, Request

app = FastAPI()


@app.api_route("/inspect", methods=["GET", "POST"])
async def inspect(request: Request):
    body = await request.body()
    return {
        "method": request.method,
        "path": request.url.path,
        "query": dict(request.query_params),
        "user_agent": request.headers.get("user-agent"),
        "content_type": request.headers.get("content-type"),
        "body_length": len(body),
    }
```

## Checks
```python
UA = {"User-Agent": "practice-client/1.0"}


async def test_method_path(c):
    """Reports the method and the path"""
    r = await c.get("/inspect", headers=UA)
    data = r.json()
    assert data.get("method") == "GET", f"method should be 'GET', got {data.get('method')!r}"
    assert data.get("path") == "/inspect", f"path should be '/inspect', got {data.get('path')!r}"


async def test_query(c):
    """Turns the query string into an object"""
    r = await c.get("/inspect?debug=1&lang=en", headers=UA)
    q = r.json().get("query")
    assert q == {"debug": "1", "lang": "en"}, f"query should be {{'debug': '1', 'lang': 'en'}}, got {q!r}"


async def test_headers(c):
    """Reads User-Agent and Content-Type from the headers"""
    r = await c.post("/inspect", headers=UA, json={"title": "Dune"})
    data = r.json()
    assert data.get("user_agent") == "practice-client/1.0", f"user_agent should be 'practice-client/1.0', got {data.get('user_agent')!r}"
    assert str(data.get("content_type", "")).startswith("application/json"), f"content_type should be application/json, got {data.get('content_type')!r}"
    r = await c.get("/inspect", headers=UA)
    assert r.json().get("content_type") is None, "A GET without a body has no Content-Type, so content_type should be null"


async def test_body_length(c):
    """Counts the body in bytes, 0 for a GET"""
    body = "héllo wörld".encode()
    r = await c.post("/inspect", headers=UA, content=body)
    got = r.json().get("body_length")
    assert got == len(body), f"body_length should be {len(body)} bytes (not characters), got {got!r}"
    r = await c.get("/inspect", headers=UA)
    assert r.json().get("body_length") == 0, "body_length should be 0 for a GET"


async def test_methods(c):
    """Accepts GET and POST only"""
    r = await c.put("/inspect", headers=UA)
    assert r.status_code == 405, f"PUT /inspect should be 405 Method Not Allowed, got {r.status_code}"
```

## Try
```http
GET /inspect?debug=1&lang=en
```

```http
POST /inspect
Content-Type: application/json

{"title": "Dune"}
```

## Takeaway
`request.method`, `url.path`, `query_params`, `headers` and `body()` exist under other names in Express (`req.method`, `req.path`, `req.query`, `req.headers`, `req.body`), Go's `net/http` and every other stack. That's the payoff of first principles: the protocol is the API.
