---
id: http-cors
lesson: 05
title: CORS for exactly one frontend
level: easy
kind: api
mins: 10
summary: Let your web app call the API from the browser, and nobody else.
---
Browsers block JavaScript from reading responses from another origin unless the server opts in with **CORS** headers. Before "unsafe" requests (like `POST` with JSON, or any `Authorization` header) the browser first sends a **preflight** `OPTIONS` request to ask permission.

Your frontend lives at `https://app.example.com`. Configure `CORSMiddleware` so that:

- `https://app.example.com` may call the API **with credentials** (cookies)
- only `GET` and `POST` are allowed
- only the `Content-Type` and `Authorization` request headers are allowed
- browsers may cache the preflight answer for **10 minutes**
- every other origin gets no CORS headers at all

Don't use `"*"` anywhere: a wildcard can't be combined with credentials, and it lets every site in.

## Hints
- `app.add_middleware(CORSMiddleware, allow_origins=[...], ...)`.
- The options you need: `allow_origins`, `allow_credentials`, `allow_methods`, `allow_headers`, `max_age` (seconds).

## Starter
```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

# TODO: add CORSMiddleware for https://app.example.com


@app.get("/notes")
def list_notes():
    return [{"id": 1, "text": "Buy milk"}]


@app.post("/notes", status_code=201)
def create_note(note: dict):
    return {"id": 2, **note}
```

## Solution
```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://app.example.com"],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
    max_age=600,
)


@app.get("/notes")
def list_notes():
    return [{"id": 1, "text": "Buy milk"}]


@app.post("/notes", status_code=201)
def create_note(note: dict):
    return {"id": 2, **note}
```

## Checks
```python
APP = "https://app.example.com"
EVIL = "https://evil.example"


def preflight(origin, method="POST", headers="content-type, authorization"):
    return {"Origin": origin, "Access-Control-Request-Method": method, "Access-Control-Request-Headers": headers}


async def test_preflight_ok(c):
    """A preflight from the frontend is allowed, with credentials"""
    r = await c.options("/notes", headers=preflight(APP))
    assert r.status_code == 200, f"Preflight from {APP} should be 200, got {r.status_code}"
    assert r.headers.get("access-control-allow-origin") == APP, f"Access-Control-Allow-Origin should be {APP}, got {r.headers.get('access-control-allow-origin')!r}"
    assert r.headers.get("access-control-allow-credentials") == "true", "Credentials should be allowed"


async def test_methods_headers(c):
    """Only GET and POST, only Content-Type and Authorization"""
    r = await c.options("/notes", headers=preflight(APP))
    methods = {m.strip() for m in r.headers.get("access-control-allow-methods", "").split(",") if m.strip()}
    assert "POST" in methods and "GET" in methods, f"Allowed methods should include GET and POST, got {methods or 'none'}"
    assert not methods - {"GET", "POST", "HEAD", "OPTIONS"}, f"Only GET and POST should be allowed, got {sorted(methods)}"
    bad = await c.options("/notes", headers=preflight(APP, "DELETE"))
    assert bad.status_code == 400, f"A DELETE preflight should be rejected (400), got {bad.status_code}"
    bad = await c.options("/notes", headers=preflight(APP, "POST", "x-debug"))
    assert bad.status_code == 400, f"An unexpected header (X-Debug) should be rejected (400), got {bad.status_code}"


async def test_max_age(c):
    """The preflight may be cached for 10 minutes"""
    r = await c.options("/notes", headers=preflight(APP))
    assert r.headers.get("access-control-max-age") == "600", f"Access-Control-Max-Age should be 600, got {r.headers.get('access-control-max-age')!r}"


async def test_other_origin(c):
    """Other origins get no CORS headers"""
    r = await c.options("/notes", headers=preflight(EVIL))
    assert r.headers.get("access-control-allow-origin") is None, f"{EVIL} must not be allowed"
    r = await c.get("/notes", headers={"Origin": EVIL})
    assert r.headers.get("access-control-allow-origin") is None, f"GET from {EVIL} must not get Access-Control-Allow-Origin"


async def test_simple_get(c):
    """A plain GET from the frontend gets the header too"""
    r = await c.get("/notes", headers={"Origin": APP})
    assert r.status_code == 200
    assert r.headers.get("access-control-allow-origin") == APP, "GET from the frontend should get Access-Control-Allow-Origin"
```

## Try
```http
OPTIONS /notes
Origin: https://app.example.com
Access-Control-Request-Method: POST
Access-Control-Request-Headers: content-type, authorization
```

```http
OPTIONS /notes
Origin: https://evil.example
Access-Control-Request-Method: POST
```

## Takeaway
CORS is enforced by **browsers**, not by your server: `curl` or another backend can still call you, so CORS never replaces authentication. It exists to stop *other websites* from using your users' cookies against your API.
