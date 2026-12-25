---
id: error-format
lesson: 16
title: One error format for everything
level: medium
kind: api
mins: 20
summary: Turn 404s, validation errors and crashes into one predictable JSON shape, without leaking internals.
---
Clients need one way to read errors. Out of the box, FastAPI returns `{"detail": "..."}` for some errors, `{"detail": [...]}` for others, and plain text for crashes. Unify them as:

```json
{"error": {"code": "not_found", "message": "Order 42 not found", "details": []}}
```

Add exception handlers so that:

- `HTTPException` keeps its status; `code` comes from the status: `400 bad_request`, `401 unauthorized`, `403 forbidden`, `404 not_found`, `409 conflict`, anything else `http_error`. `message` is the exception's `detail`.
- `RequestValidationError` → `422`, code `validation_error`, message `"Invalid request"`, and `details` lists `{"field": "body.quantity", "message": "..."}` for each problem.
- Any other exception → `500`, code `internal_error`, message `"Something went wrong"`. **Never** include the exception text or a traceback: they leak table names, file paths and sometimes secrets. Print it for your logs instead.
- Every error keeps any headers the exception carried (like `WWW-Authenticate`).

## Hints
- `from starlette.exceptions import HTTPException as StarletteHTTPException` catches 404s for unknown routes too, not just the ones you raise.
- Each validation error in `exc.errors()` has `loc` (a tuple like `("body", "quantity")`) and `msg`.
- `@app.exception_handler(Exception)` catches everything else.

## Starter
```python
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

app = FastAPI()

ORDERS = {1: {"id": 1, "item": "Keyboard", "quantity": 1}}
CODES = {400: "bad_request", 401: "unauthorized", 403: "forbidden", 404: "not_found", 409: "conflict"}


def error(status: int, code: str, message: str, details=None, headers=None):
    return JSONResponse({"error": {"code": code, "message": message, "details": details or []}}, status_code=status, headers=headers)


# TODO: exception handlers


class OrderIn(BaseModel):
    item: str = Field(min_length=1)
    quantity: int = Field(gt=0, le=100)


@app.get("/orders/{order_id}")
def get_order(order_id: int):
    if order_id not in ORDERS:
        raise HTTPException(status_code=404, detail=f"Order {order_id} not found")
    return ORDERS[order_id]


@app.post("/orders", status_code=201)
def create_order(data: OrderIn):
    if data.item in {o["item"] for o in ORDERS.values()}:
        raise HTTPException(status_code=409, detail="You already ordered this")
    return {"id": len(ORDERS) + 1, **data.model_dump()}


@app.get("/private")
def private():
    raise HTTPException(status_code=401, detail="Log in first", headers={"WWW-Authenticate": "Bearer"})


@app.get("/reports/{name}")
def report(name: str):
    rows = {"sales": 12}
    return {"total": rows["refunds_table_v2"]}  # a bug: KeyError
```

## Solution
```python
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

app = FastAPI()

ORDERS = {1: {"id": 1, "item": "Keyboard", "quantity": 1}}
CODES = {400: "bad_request", 401: "unauthorized", 403: "forbidden", 404: "not_found", 409: "conflict"}


def error(status: int, code: str, message: str, details=None, headers=None):
    return JSONResponse({"error": {"code": code, "message": message, "details": details or []}}, status_code=status, headers=headers)


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, exc: StarletteHTTPException):
    return error(exc.status_code, CODES.get(exc.status_code, "http_error"), str(exc.detail), headers=getattr(exc, "headers", None))


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    details = [{"field": ".".join(str(p) for p in e["loc"]), "message": e["msg"]} for e in exc.errors()]
    return error(422, "validation_error", "Invalid request", details)


@app.exception_handler(Exception)
async def crash(request: Request, exc: Exception):
    print(f"Unhandled error on {request.method} {request.url.path}: {exc!r}")  # goes to your logs
    return error(500, "internal_error", "Something went wrong")


class OrderIn(BaseModel):
    item: str = Field(min_length=1)
    quantity: int = Field(gt=0, le=100)


@app.get("/orders/{order_id}")
def get_order(order_id: int):
    if order_id not in ORDERS:
        raise HTTPException(status_code=404, detail=f"Order {order_id} not found")
    return ORDERS[order_id]


@app.post("/orders", status_code=201)
def create_order(data: OrderIn):
    if data.item in {o["item"] for o in ORDERS.values()}:
        raise HTTPException(status_code=409, detail="You already ordered this")
    return {"id": len(ORDERS) + 1, **data.model_dump()}


@app.get("/private")
def private():
    raise HTTPException(status_code=401, detail="Log in first", headers={"WWW-Authenticate": "Bearer"})


@app.get("/reports/{name}")
def report(name: str):
    rows = {"sales": 12}
    return {"total": rows["refunds_table_v2"]}  # a bug: KeyError
```

## Checks
```python
def err(r):
    try:
        body = r.json()
    except ValueError:
        raise AssertionError(f"{r.request.method} {r.request.url.path} returned non-JSON: {r.text[:80]!r}")
    e = body.get("error") if isinstance(body, dict) else None
    assert isinstance(e, dict), f"Expected {{'error': {{...}}}}, got {body}"
    assert set(e) == {"code", "message", "details"}, f"error should have code, message and details, got {sorted(e)}"
    return e


async def test_not_found(c):
    """404s use the error format, including unknown routes"""
    r = await c.get("/orders/42")
    e = err(r)
    assert r.status_code == 404 and e["code"] == "not_found" and e["message"] == "Order 42 not found", f"Got {r.status_code} {e}"
    r = await c.get("/no/such/route")
    assert r.status_code == 404 and err(r)["code"] == "not_found", "Unknown routes should use the same format"


async def test_conflict(c):
    """Other HTTP errors map their status to a code"""
    r = await c.post("/orders", json={"item": "Keyboard", "quantity": 1})
    assert r.status_code == 409 and err(r)["code"] == "conflict", f"Got {r.status_code} {r.text[:120]}"
    r = await c.put("/orders/1")
    assert r.status_code == 405 and err(r)["code"] == "http_error", f"405 should be http_error, got {r.status_code} {r.text[:120]}"


async def test_headers_kept(c):
    """Headers on the exception are kept"""
    r = await c.get("/private")
    assert r.status_code == 401 and err(r)["code"] == "unauthorized"
    assert r.headers.get("www-authenticate") == "Bearer", "Keep the WWW-Authenticate header from the HTTPException"


async def test_validation(c):
    """Validation errors are 422 with a field list"""
    r = await c.post("/orders", json={"item": "", "quantity": 500})
    e = err(r)
    assert r.status_code == 422 and e["code"] == "validation_error" and e["message"] == "Invalid request", f"Got {r.status_code} {e}"
    fields = sorted(d.get("field") for d in e["details"])
    assert fields == ["body.item", "body.quantity"], f"details should name body.item and body.quantity, got {fields}"
    assert all(isinstance(d.get("message"), str) and d["message"] for d in e["details"]), "Each detail needs a message"


async def test_crash_hidden(c):
    """Crashes are 500 and leak nothing"""
    with captured():
        r = await c.get("/reports/monthly")
    assert r.status_code == 500, f"Expected 500, got {r.status_code}"
    e = err(r)
    assert e == {"code": "internal_error", "message": "Something went wrong", "details": []}, f"Got {e}"
    for leak in ("refunds_table_v2", "KeyError", "Traceback", "main.py"):
        assert leak not in r.text, f"The 500 response leaks {leak!r}"
```

## Try
```http
GET /reports/monthly
```

```http
POST /orders
Content-Type: application/json

{"item": "", "quantity": 500}
```

## Takeaway
A stable error shape lets clients write one error handler, and machine-readable `code`s let them react without parsing English. Pair the 500 handler with a request ID (lesson 10) in the response, so a user's bug report points straight at the right log line.
