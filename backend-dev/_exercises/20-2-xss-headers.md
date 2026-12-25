---
id: xss-headers
lesson: 20
title: Escape output and harden responses
level: medium
kind: api
mins: 20
summary: Stop XSS on an HTML page, add security headers to every response, and set a safe session cookie.
---
`GET /hello?name=` echoes the name into HTML. Send `<script>alert(1)</script>` and the browser runs it: that's **cross-site scripting** (XSS). Fix it, then add defense in depth.

1. **Escape** user input before putting it in HTML. `<` must become `&lt;`, quotes too.
2. Add these headers to **every** response, with middleware:
   - `Content-Security-Policy: default-src 'self'` (blocks inline scripts even if one slips through)
   - `X-Content-Type-Options: nosniff`
   - `X-Frame-Options: DENY` (no clickjacking in iframes)
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
3. `POST /login` sets the `session` cookie with `HttpOnly` (JavaScript can't read it), `Secure` (HTTPS only), `SameSite=Lax` (not sent on cross-site POSTs) and `Path=/`.

## Hints
- `html.escape(name)` escapes `<`, `>`, `&` and both quotes.
- `@app.middleware("http")`: `response = await call_next(request)`, then set `response.headers[...]`.
- `response.set_cookie("session", token, httponly=True, secure=True, samesite="lax")`.

## Starter
```python
import html
import secrets

from fastapi import FastAPI, Request, Response
from fastapi.responses import HTMLResponse

app = FastAPI()


@app.get("/hello", response_class=HTMLResponse)
def hello(name: str = "stranger"):
    return f"<!doctype html><title>Hi</title><h1>Hello, {name}!</h1><input value='{name}'>"


@app.post("/login")
def login(response: Response):
    response.set_cookie("session", secrets.token_urlsafe(24))
    return {"ok": True}


@app.get("/api/ping")
def ping():
    return {"pong": True}
```

## Solution
```python
import html
import secrets

from fastapi import FastAPI, Request, Response
from fastapi.responses import HTMLResponse

app = FastAPI()

SECURITY_HEADERS = {
    "Content-Security-Policy": "default-src 'self'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
}


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    for name, value in SECURITY_HEADERS.items():
        response.headers[name] = value
    return response


@app.get("/hello", response_class=HTMLResponse)
def hello(name: str = "stranger"):
    safe = html.escape(name, quote=True)
    return f"<!doctype html><title>Hi</title><h1>Hello, {safe}!</h1><input value='{safe}'>"


@app.post("/login")
def login(response: Response):
    response.set_cookie("session", secrets.token_urlsafe(24), httponly=True, secure=True, samesite="lax", path="/")
    return {"ok": True}


@app.get("/api/ping")
def ping():
    return {"pong": True}
```

## Checks
```python
EXPECTED = {
    "content-security-policy": "default-src 'self'",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
}


async def test_normal(c):
    """Normal names still render"""
    r = await c.get("/hello", params={"name": "Ada"})
    assert r.status_code == 200 and "Hello, Ada!" in r.text, f"Got {r.text[:120]}"


async def test_script_escaped(c):
    """Script tags are escaped"""
    r = await c.get("/hello", params={"name": "<script>alert(1)</script>"})
    assert "<script>" not in r.text, "The page contains a raw <script> tag: escape user input"
    assert "&lt;script&gt;" in r.text, "Expected the name to appear escaped as &lt;script&gt;"


async def test_attribute_escaped(c):
    """Quotes can't break out of an attribute"""
    r = await c.get("/hello", params={"name": "x' autofocus onfocus='alert(1)"})
    assert "onfocus='alert" not in r.text, "A single quote broke out of the value='...' attribute"
    assert "&#x27;" in r.text or "&#39;" in r.text, "Escape single quotes too (html.escape does with quote=True)"


async def test_headers_everywhere(c):
    """Security headers are on every response"""
    for method, path in (("GET", "/hello"), ("GET", "/api/ping"), ("POST", "/login"), ("GET", "/missing")):
        r = await c.request(method, path)
        for name, value in EXPECTED.items():
            assert r.headers.get(name) == value, f"{method} {path} should have {name}: {value}, got {r.headers.get(name)!r}"


async def test_cookie(c):
    """The session cookie is HttpOnly, Secure and SameSite=Lax"""
    r = await c.post("/login")
    raw = r.headers.get("set-cookie", "")
    assert raw.startswith("session="), f"Expected a session cookie, got {raw!r}"
    lowered = raw.lower()
    for flag in ("httponly", "secure", "samesite=lax", "path=/"):
        assert flag in lowered, f"The session cookie is missing {flag}: {raw}"
```

## Try
```http
GET /hello?name=<script>alert(1)</script>
```

```http
POST /login
```

## Takeaway
Escaping is the fix; headers are the seatbelt. Template engines (Jinja2, React) escape by default, which is why XSS today usually comes from code that turns escaping off (`|safe`, `dangerouslySetInnerHTML`) or builds HTML with string formatting, exactly like the starter.
