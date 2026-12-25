---
id: idempotency-keys
lesson: 11
title: Idempotency keys for payments
level: hard
kind: api
mins: 25
summary: Make a retried POST safe, so a flaky network never charges a customer twice.
---
A client sends `POST /payments`, the network drops the response, and the client retries. Did the first one go through? Without protection, the customer is charged twice. The fix, used by Stripe and most payment APIs, is an **`Idempotency-Key`** header: the client picks a unique key per *intent*, and the server remembers what it answered for each key.

Make `POST /payments` (body: `{"amount": int, "currency": str}`):

- `Idempotency-Key` header is required: missing → `400`.
- First request with a key: call `charge()` once, store the response, return `201` with `{"id", "amount", "currency", "status": "succeeded"}`.
- Same key, same body: return the **stored** response (same status code, same `id`) and **don't** charge again. Add the header `Idempotent-Replayed: true`.
- Same key, different body: `422`, because the client reused a key by mistake.
- Keys are per client: the same key from another `X-Client-ID` is a different payment.

## Hints
- Store `{(client_id, key): {"body": <request body>, "status": 201, "response": {...}}}`.
- Compare bodies after parsing, so `{"amount":5,"currency":"eur"}` and the same thing with spaces count as equal: `data.model_dump()` works.
- Return `JSONResponse(content, status_code=..., headers=...)` to replay exactly.

## Starter
```python
import uuid

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

app = FastAPI()

CHARGES: list[dict] = []  # every real charge made: a double charge shows up here
SEEN: dict = {}


def charge(amount: int, currency: str) -> str:
    """Talks to the card network. Never call it twice for one payment."""
    charge_id = "ch_" + uuid.uuid4().hex[:12]
    CHARGES.append({"id": charge_id, "amount": amount, "currency": currency})
    return charge_id


class PaymentIn(BaseModel):
    amount: int
    currency: str


@app.post("/payments", status_code=201)
def create_payment(data: PaymentIn):
    charge_id = charge(data.amount, data.currency)
    return {"id": charge_id, "amount": data.amount, "currency": data.currency, "status": "succeeded"}
```

## Solution
```python
import uuid

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

app = FastAPI()

CHARGES: list[dict] = []  # every real charge made: a double charge shows up here
SEEN: dict = {}


def charge(amount: int, currency: str) -> str:
    """Talks to the card network. Never call it twice for one payment."""
    charge_id = "ch_" + uuid.uuid4().hex[:12]
    CHARGES.append({"id": charge_id, "amount": amount, "currency": currency})
    return charge_id


class PaymentIn(BaseModel):
    amount: int
    currency: str


@app.post("/payments", status_code=201)
def create_payment(
    data: PaymentIn,
    idempotency_key: str | None = Header(default=None),
    x_client_id: str = Header(default="anonymous"),
):
    if not idempotency_key:
        raise HTTPException(status_code=400, detail="Idempotency-Key header is required")
    slot = (x_client_id, idempotency_key)
    body = data.model_dump()
    saved = SEEN.get(slot)
    if saved is not None:
        if saved["body"] != body:
            raise HTTPException(status_code=422, detail="This Idempotency-Key was used with a different request")
        return JSONResponse(saved["response"], status_code=saved["status"], headers={"Idempotent-Replayed": "true"})

    charge_id = charge(data.amount, data.currency)
    response = {"id": charge_id, "amount": data.amount, "currency": data.currency, "status": "succeeded"}
    SEEN[slot] = {"body": body, "status": 201, "response": response}
    return response
```

## Checks
```python
PAY = {"amount": 4999, "currency": "eur"}


def h(key, client="shop-1"):
    return {"Idempotency-Key": key, "X-Client-ID": client}


async def test_required(c):
    """No Idempotency-Key is 400"""
    r = await c.post("/payments", json=PAY)
    assert r.status_code == 400, f"A payment without Idempotency-Key should be 400, got {r.status_code}"


async def test_first(m, c):
    """The first request charges once and returns 201"""
    r = await c.post("/payments", json=PAY, headers=h("k-1"))
    assert r.status_code == 201, f"Expected 201, got {r.status_code}: {r.text[:160]}"
    body = r.json()
    assert body.get("status") == "succeeded" and body.get("amount") == 4999, f"Got {body}"
    assert len(m.CHARGES) == 1, f"Expected one charge, got {len(m.CHARGES)}"


async def test_retry(m, c):
    """A retry returns the same payment and doesn't charge again"""
    first = await c.post("/payments", json=PAY, headers=h("k-2"))
    again = await c.post("/payments", json=PAY, headers=h("k-2"))
    third = await c.post("/payments", content='{ "currency": "eur",  "amount": 4999 }', headers={**h("k-2"), "Content-Type": "application/json"})
    assert len(m.CHARGES) == 1, f"Three requests with one key charged {len(m.CHARGES)} times"
    for r in (again, third):
        assert r.status_code == 201, f"A replay should repeat the original 201, got {r.status_code}"
        assert r.json() == first.json(), f"A replay should return the stored response {first.json()}, got {r.json()}"
        assert r.headers.get("idempotent-replayed") == "true", "Mark replays with 'Idempotent-Replayed: true'"
    assert first.headers.get("idempotent-replayed") is None, "The first response isn't a replay"


async def test_mismatch(m, c):
    """Reusing a key with a different body is 422"""
    await c.post("/payments", json=PAY, headers=h("k-3"))
    r = await c.post("/payments", json={"amount": 1, "currency": "eur"}, headers=h("k-3"))
    assert r.status_code == 422, f"Same key, different body should be 422, got {r.status_code}"
    assert len(m.CHARGES) == 1, "A rejected request must not charge"


async def test_per_client(m, c):
    """Keys are scoped per client"""
    a = await c.post("/payments", json=PAY, headers=h("same-key", "shop-1"))
    b = await c.post("/payments", json=PAY, headers=h("same-key", "shop-2"))
    assert len(m.CHARGES) == 2, f"Two clients using the same key are two payments, got {len(m.CHARGES)} charges"
    assert a.json()["id"] != b.json()["id"]


async def test_new_key(m, c):
    """A new key is a new payment"""
    a = await c.post("/payments", json=PAY, headers=h("k-a"))
    b = await c.post("/payments", json=PAY, headers=h("k-b"))
    assert a.json()["id"] != b.json()["id"] and len(m.CHARGES) == 2, "Different keys are different payments"
```

## Try
```http
POST /payments
Idempotency-Key: order-1001-attempt
X-Client-ID: shop-1
Content-Type: application/json

{"amount": 4999, "currency": "eur"}
```

```http
# Send the same request again: same id, no second charge
POST /payments
Idempotency-Key: order-1001-attempt
X-Client-ID: shop-1
Content-Type: application/json

{"amount": 4999, "currency": "eur"}
```

## Takeaway
In production the store is a database table with a unique constraint on `(client_id, key)`, and keys expire after a day or so. There's one more race to handle: two identical requests arriving *at the same moment*. The unique constraint makes the second insert fail, so it can wait for and replay the first one's result.
