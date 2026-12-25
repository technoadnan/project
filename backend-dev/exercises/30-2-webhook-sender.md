---
id: webhook-sender
lesson: 30
title: Send webhooks reliably
level: hard
kind: py
mins: 25
summary: Sign outgoing events, retry what can succeed later, drop what can't, and disable dead endpoints.
---
Now you're the provider. Your customers register URLs, and you must deliver events to them. Their servers will be slow, down, misconfigured or gone. A good sender tells those apart.

Implement `Dispatcher(send, secret, clock)`. `send(url, headers, body)` performs the HTTP call and returns the status code, or raises `ConnectionError` or `TimeoutError`.

`deliver(url, event, attempt=1)` returns a dict:

- Endpoint disabled → `{"status": "skipped"}` without calling `send`.
- The body is `json.dumps(event, separators=(",", ":")).encode()`. Headers: `Content-Type: application/json`, `Webhook-Id: <event id>` and `Webhook-Signature: t=<now>,v1=<hex HMAC-SHA256 of f"{t}." + body>` (the format from the previous exercise).
- `2xx` → `{"status": "delivered"}`, and the endpoint's failure count resets to 0.
- `410 Gone` → the receiver says it's gone for good: disable the endpoint, `{"status": "dropped"}`.
- Other `4xx` except `429` → their request handling is broken, retrying won't help: `{"status": "dropped"}`.
- `429`, `5xx`, `ConnectionError`, `TimeoutError` → retry: `{"status": "retry", "next_attempt": now + RETRY_DELAYS[attempt - 1]}`. When `attempt` is already `len(RETRY_DELAYS) + 1`, give up: `{"status": "dropped"}`.
- Every outcome except `delivered` and `skipped` adds 1 to the endpoint's consecutive failures. At `DISABLE_AFTER` failures, disable it.

`is_disabled(url)` reports whether an endpoint is disabled.

## Hints
- Keep `self.failures: dict[url, int]` and `self.disabled: set[url]`.
- Sort the outcome first, then apply the shared bookkeeping (failure count, disabling) in one place.

## Starter
```python
import hashlib
import hmac
import json

RETRY_DELAYS = [30, 120, 600, 3600]  # seconds before attempts 2, 3, 4, 5
DISABLE_AFTER = 5


class Dispatcher:
    def __init__(self, send, secret: str, clock):
        self.send = send
        self.secret = secret
        self.clock = clock
        self.failures: dict[str, int] = {}
        self.disabled: set[str] = set()

    def is_disabled(self, url: str) -> bool:
        return url in self.disabled

    def deliver(self, url: str, event: dict, attempt: int = 1) -> dict:
        body = json.dumps(event).encode()
        self.send(url, {"Content-Type": "application/json"}, body)
        return {"status": "delivered"}
```

## Solution
```python
import hashlib
import hmac
import json

RETRY_DELAYS = [30, 120, 600, 3600]  # seconds before attempts 2, 3, 4, 5
DISABLE_AFTER = 5


class Dispatcher:
    def __init__(self, send, secret: str, clock):
        self.send = send
        self.secret = secret
        self.clock = clock
        self.failures: dict[str, int] = {}
        self.disabled: set[str] = set()

    def is_disabled(self, url: str) -> bool:
        return url in self.disabled

    def _headers(self, event: dict, body: bytes, now: int) -> dict:
        signature = hmac.new(self.secret.encode(), f"{now}.".encode() + body, hashlib.sha256).hexdigest()
        return {
            "Content-Type": "application/json",
            "Webhook-Id": str(event["id"]),
            "Webhook-Signature": f"t={now},v1={signature}",
        }

    def deliver(self, url: str, event: dict, attempt: int = 1) -> dict:
        if url in self.disabled:
            return {"status": "skipped"}
        now = int(self.clock())
        body = json.dumps(event, separators=(",", ":")).encode()
        try:
            status = self.send(url, self._headers(event, body, now), body)
        except (ConnectionError, TimeoutError):
            status = None

        if status is not None and 200 <= status < 300:
            self.failures[url] = 0
            return {"status": "delivered"}

        self.failures[url] = self.failures.get(url, 0) + 1
        if status == 410 or self.failures[url] >= DISABLE_AFTER:
            self.disabled.add(url)
        if status is not None and 400 <= status < 500 and status != 429:
            return {"status": "dropped"}
        if attempt > len(RETRY_DELAYS):
            return {"status": "dropped"}
        return {"status": "retry", "next_attempt": now + RETRY_DELAYS[attempt - 1]}
```

## Checks
```python
import hashlib
import hmac
import json

URL = "https://customer.example/hooks"
EVENT = {"id": "evt_1", "type": "invoice.paid", "amount": 1200}


class FakeHTTP:
    def __init__(self, *outcomes):
        self.outcomes = list(outcomes)
        self.calls = []

    def __call__(self, url, headers, body):
        self.calls.append((url, headers, body))
        outcome = self.outcomes.pop(0) if self.outcomes else 200
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


def make(m, *outcomes):
    http = FakeHTTP(*outcomes)
    return m.Dispatcher(http, "whsec_out", clock=lambda: 1_700_000_000), http


def test_signed(m):
    """Deliveries are signed and carry the event id"""
    d, http = make(m, 200)
    assert d.deliver(URL, EVENT) == {"status": "delivered"}
    url, headers, body = http.calls[0]
    assert body == json.dumps(EVENT, separators=(",", ":")).encode(), f"Body should be compact JSON, got {body!r}"
    assert headers.get("Content-Type") == "application/json" and headers.get("Webhook-Id") == "evt_1", f"Got headers {headers}"
    expected = hmac.new(b"whsec_out", b"1700000000." + body, hashlib.sha256).hexdigest()
    assert headers.get("Webhook-Signature") == f"t=1700000000,v1={expected}", f"Got {headers.get('Webhook-Signature')!r}"


def test_retryable(m):
    """5xx, 429 and network errors are retried with growing delays"""
    for outcome in (500, 503, 429, ConnectionError("refused"), TimeoutError("slow")):
        d, _ = make(m, outcome)
        got = d.deliver(URL, EVENT, attempt=1)
        assert got == {"status": "retry", "next_attempt": 1_700_000_030}, f"{outcome!r} on attempt 1 should retry in 30 s, got {got}"
    d, _ = make(m, 502)
    assert d.deliver(URL, EVENT, attempt=3) == {"status": "retry", "next_attempt": 1_700_000_600}, "Attempt 3 waits RETRY_DELAYS[2]"
    d, _ = make(m, 502)
    assert d.deliver(URL, EVENT, attempt=5) == {"status": "dropped"}, "After the last delay, give up"


def test_permanent(m):
    """Other 4xx are dropped without retry; 410 disables"""
    for code in (400, 401, 404, 422):
        d, _ = make(m, code)
        assert d.deliver(URL, EVENT) == {"status": "dropped"}, f"{code} means retrying won't help: drop it"
        assert not d.is_disabled(URL), f"One {code} shouldn't disable the endpoint"
    d, http = make(m, 410)
    assert d.deliver(URL, EVENT) == {"status": "dropped"}
    assert d.is_disabled(URL), "410 Gone should disable the endpoint"
    assert d.deliver(URL, {"id": "evt_2"}) == {"status": "skipped"} and len(http.calls) == 1, "A disabled endpoint is skipped without calling it"


def test_disable_after(m):
    """Five failures in a row disable the endpoint"""
    d, http = make(m, 500, 500, 500, 500, 500, 200)
    for i in range(4):
        d.deliver(URL, {"id": f"e{i}"})
    assert not d.is_disabled(URL), "4 failures is not enough"
    d.deliver(URL, {"id": "e4"})
    assert d.is_disabled(URL), "5 consecutive failures should disable the endpoint"
    assert d.deliver(URL, {"id": "e5"}) == {"status": "skipped"}


def test_success_resets(m):
    """A success resets the failure count"""
    d, _ = make(m, 500, 500, 500, 500, 200, 500, 500, 500, 500)
    for i in range(9):
        d.deliver(URL, {"id": f"e{i}"})
    assert not d.is_disabled(URL), "Failures must be consecutive: the success in the middle resets the count"
    other = "https://other.example/hooks"
    assert not d.is_disabled(other)
```

## Takeaway
Retries plus signatures plus disabling is the whole of webhook reliability: Stripe retries for three days, GitHub shows a delivery log, Shopify removes endpoints that fail for 48 hours. Expose a delivery log to your customers too; it saves you a support ticket every time.
