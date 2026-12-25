---
id: webhook-receiver
lesson: 30
title: Receive webhooks safely
level: hard
kind: api
mins: 25
summary: Verify HMAC signatures on the raw body, reject replays, and process each event exactly once.
---
A payment provider calls `POST /webhooks/payments` when a charge succeeds. Anyone on the internet can call that URL too, so every request must prove it came from the provider. The provider signs it:

```text
Webhook-Signature: t=1700000000,v1=5257a869e7...
```

where `v1` = hex HMAC-SHA256 of `f"{t}.{raw body}"` with the shared `SECRET`. During secret rotation a header can carry several `v1=` values; any one matching is enough.

Make the endpoint:

- Missing or malformed header (no `t`, no `v1`, `t` not a number) → `400`.
- `t` more than `TOLERANCE` seconds away from `clock()` → `400` (an attacker replaying an old captured request).
- No `v1` matches → `401`.
- Valid, but the event `id` was already processed → `200` with `{"status": "duplicate"}`, and don't process it again. Providers retry, so duplicates are normal.
- Otherwise call `handle_event(event)` and return `200` with `{"status": "processed"}`.

Sign over the **raw bytes** you received. Parsing the JSON and dumping it again changes spacing and key order, and the signature no longer matches.

## Hints
- `raw = await request.body()` in an `async def` endpoint; `json.loads(raw)` afterwards.
- Parse the header: `[part.split("=", 1) for part in header.split(",")]`, collect `t` and all `v1`s.
- `hmac.compare_digest(expected, candidate)` for each `v1`.

## Starter
```python
import hashlib
import hmac
import json
import time

from fastapi import FastAPI, HTTPException, Request

app = FastAPI()

SECRET = "whsec_practice"
TOLERANCE = 300
clock = time.time  # the checks replace this
PROCESSED: list[str] = []
SEEN: set[str] = set()


def handle_event(event: dict) -> None:
    PROCESSED.append(event["id"])


@app.post("/webhooks/payments")
async def payments_webhook(request: Request):
    event = await request.json()
    handle_event(event)
    return {"status": "processed"}
```

## Solution
```python
import hashlib
import hmac
import json
import time

from fastapi import FastAPI, HTTPException, Request

app = FastAPI()

SECRET = "whsec_practice"
TOLERANCE = 300
clock = time.time  # the checks replace this
PROCESSED: list[str] = []
SEEN: set[str] = set()


def handle_event(event: dict) -> None:
    PROCESSED.append(event["id"])


def parse_signature(header: str | None) -> tuple[int, list[str]]:
    if not header:
        raise HTTPException(status_code=400, detail="Missing Webhook-Signature")
    timestamp, signatures = None, []
    for part in header.split(","):
        key, _, value = part.strip().partition("=")
        if key == "t":
            timestamp = value
        elif key == "v1" and value:
            signatures.append(value)
    if timestamp is None or not timestamp.isdigit() or not signatures:
        raise HTTPException(status_code=400, detail="Malformed Webhook-Signature")
    return int(timestamp), signatures


@app.post("/webhooks/payments")
async def payments_webhook(request: Request):
    raw = await request.body()
    timestamp, signatures = parse_signature(request.headers.get("webhook-signature"))
    if abs(clock() - timestamp) > TOLERANCE:
        raise HTTPException(status_code=400, detail="Timestamp outside the tolerance window")
    expected = hmac.new(SECRET.encode(), f"{timestamp}.".encode() + raw, hashlib.sha256).hexdigest()
    if not any(hmac.compare_digest(expected, s) for s in signatures):
        raise HTTPException(status_code=401, detail="Bad signature")

    event = json.loads(raw)
    if event["id"] in SEEN:
        return {"status": "duplicate"}
    handle_event(event)
    SEEN.add(event["id"])
    return {"status": "processed"}
```

## Checks
```python
import hashlib
import hmac

SECRET = "whsec_practice"
NOW = 1_700_000_000


def sign(raw, t=NOW, secret=SECRET):
    return hmac.new(secret.encode(), f"{t}.".encode() + raw, hashlib.sha256).hexdigest()


def body(event_id="evt_1"):
    # unusual spacing on purpose: re-serializing would change it
    return ('{ "type":"charge.succeeded",  "id": "%s", "amount" :4999 }' % event_id).encode()


async def send(c, raw, header):
    headers = {"Content-Type": "application/json"}
    if header is not None:
        headers["Webhook-Signature"] = header
    return await c.post("/webhooks/payments", content=raw, headers=headers)


def at(m, now=NOW):
    m.clock = lambda: now


async def test_valid(m, c):
    """A correctly signed event is processed"""
    at(m)
    raw = body()
    r = await send(c, raw, f"t={NOW},v1={sign(raw)}")
    assert r.status_code == 200 and r.json() == {"status": "processed"}, f"Got {r.status_code} {r.text}. Are you signing the raw body bytes?"
    assert m.PROCESSED == ["evt_1"]


async def test_bad_signature(m, c):
    """Wrong signatures are 401 and nothing is processed"""
    at(m)
    raw = body()
    for header in (f"t={NOW},v1={sign(raw, secret='other')}", f"t={NOW},v1={sign(body('evt_2'))}", f"t={NOW},v1=deadbeef"):
        r = await send(c, raw, header)
        assert r.status_code == 401, f"A bad signature should be 401, got {r.status_code}"
    assert m.PROCESSED == [], "Unverified events must not be processed"


async def test_malformed(m, c):
    """Missing or malformed headers are 400"""
    at(m)
    raw = body()
    for header in (None, "", "v1=abc", f"t={NOW}", "t=soon,v1=abc", "garbage"):
        r = await send(c, raw, header)
        assert r.status_code == 400, f"Header {header!r} should be 400, got {r.status_code}"


async def test_replay(m, c):
    """Old or future timestamps are rejected"""
    raw = body()
    old = NOW - 301
    at(m)
    r = await send(c, raw, f"t={old},v1={sign(raw, old)}")
    assert r.status_code == 400, f"A request signed 301 s ago should be 400, got {r.status_code}"
    future = NOW + 301
    r = await send(c, raw, f"t={future},v1={sign(raw, future)}")
    assert r.status_code == 400, "A timestamp from the future is just as suspicious"
    edge = NOW - 300
    r = await send(c, raw, f"t={edge},v1={sign(raw, edge)}")
    assert r.status_code == 200, "Exactly TOLERANCE seconds old is still fine"


async def test_rotation(m, c):
    """Any matching v1 is accepted"""
    at(m)
    raw = body("evt_9")
    r = await send(c, raw, f"t={NOW},v1={sign(raw, secret='old-secret')},v1={sign(raw)}")
    assert r.status_code == 200, f"One of several v1 signatures matching should be accepted, got {r.status_code}"


async def test_duplicates(m, c):
    """Retries of the same event are acknowledged once"""
    at(m)
    raw = body("evt_7")
    header = f"t={NOW},v1={sign(raw)}"
    first = await send(c, raw, header)
    second = await send(c, raw, header)
    assert first.json() == {"status": "processed"}
    assert second.status_code == 200 and second.json() == {"status": "duplicate"}, f"A retry should be 200 duplicate, got {second.status_code} {second.text}"
    assert m.PROCESSED == ["evt_7"], f"The event should be processed once, PROCESSED is {m.PROCESSED}"
```

## Takeaway
This is how Stripe, GitHub and Shopify webhooks work. Two more production habits: answer `200` quickly and do the real work in a background job (lesson 14), because providers time out after a few seconds; and keep the seen-ids set in the database, inside the same transaction as the work.
