---
id: circuit-breaker
lesson: 16
title: A circuit breaker
level: hard
kind: py
mins: 25
summary: Stop hammering a failing dependency, fail fast, and probe carefully until it recovers.
---
When a downstream service is down, retrying every request makes things worse: your threads pile up waiting on timeouts, and the struggling service gets no room to recover. A **circuit breaker** watches failures and, past a threshold, stops calling for a while.

Implement `CircuitBreaker(failure_threshold, reset_timeout, clock)`:

- **closed** (normal): calls go through. Count *consecutive* failures; a success resets the count. At `failure_threshold` failures the breaker **opens**.
- **open**: `call()` raises `CircuitOpenError` immediately, **without calling** the function. After `reset_timeout` seconds it becomes **half_open**.
- **half_open**: the next call is a trial. Success → **closed** (count reset). Failure → **open** again, with a fresh timeout.
- `call(fn, *args, **kwargs)` returns `fn`'s result or re-raises its exception.
- `state` is `"closed"`, `"open"` or `"half_open"`, and must reflect the timeout when read (no call needed).

## Hints
- Store `opened_at`. The breaker is half-open when it's open and `clock() - opened_at >= reset_timeout`; compute it in the `state` property.
- In `call`, read `self.state` first: if it's `"open"`, raise without calling.

## Starter
```python
import time


class CircuitOpenError(Exception):
    pass


class CircuitBreaker:
    def __init__(self, failure_threshold: int = 3, reset_timeout: float = 30.0, clock=time.monotonic):
        self.failure_threshold = failure_threshold
        self.reset_timeout = reset_timeout
        self.clock = clock
        self.failures = 0
        self.opened_at: float | None = None

    @property
    def state(self) -> str:
        return "closed"

    def call(self, fn, *args, **kwargs):
        return fn(*args, **kwargs)
```

## Solution
```python
import time


class CircuitOpenError(Exception):
    pass


class CircuitBreaker:
    def __init__(self, failure_threshold: int = 3, reset_timeout: float = 30.0, clock=time.monotonic):
        self.failure_threshold = failure_threshold
        self.reset_timeout = reset_timeout
        self.clock = clock
        self.failures = 0
        self.opened_at: float | None = None

    @property
    def state(self) -> str:
        if self.opened_at is None:
            return "closed"
        if self.clock() - self.opened_at >= self.reset_timeout:
            return "half_open"
        return "open"

    def call(self, fn, *args, **kwargs):
        state = self.state
        if state == "open":
            raise CircuitOpenError("Circuit is open: failing fast")
        try:
            result = fn(*args, **kwargs)
        except Exception:
            self.failures += 1
            if state == "half_open" or self.failures >= self.failure_threshold:
                self.opened_at = self.clock()
            raise
        self.failures = 0
        self.opened_at = None
        return result
```

## Checks
```python
class Service:
    def __init__(self):
        self.calls = 0
        self.up = True

    def __call__(self, x=1):
        self.calls += 1
        if not self.up:
            raise ConnectionError("service down")
        return x * 2


def setup(m, threshold=3, timeout=30.0):
    now = [100.0]
    cb = m.CircuitBreaker(failure_threshold=threshold, reset_timeout=timeout, clock=lambda: now[0])
    return cb, Service(), now


def fail(cb, svc, times):
    for _ in range(times):
        try:
            cb.call(svc)
        except ConnectionError:
            pass


def test_passthrough(m):
    """Closed: calls go through and return results"""
    cb, svc, _ = setup(m)
    assert cb.call(svc, 21) == 42 and cb.call(svc, x=5) == 10, "call() should pass arguments and return the result"
    assert cb.state == "closed"
    svc.up = False
    raises(ConnectionError, cb.call, svc)


def test_opens(m):
    """Opens after the threshold and fails fast"""
    cb, svc, _ = setup(m, threshold=3)
    svc.up = False
    fail(cb, svc, 2)
    assert cb.state == "closed", "2 failures is below the threshold of 3"
    fail(cb, svc, 1)
    assert cb.state == "open", f"3 failures should open the breaker, state is {cb.state!r}"
    before = svc.calls
    raises(m.CircuitOpenError, cb.call, svc)
    assert svc.calls == before, "An open breaker must not call the service"


def test_consecutive(m):
    """A success resets the failure count"""
    cb, svc, _ = setup(m, threshold=3)
    svc.up = False
    fail(cb, svc, 2)
    svc.up = True
    cb.call(svc)
    svc.up = False
    fail(cb, svc, 2)
    assert cb.state == "closed", "Only consecutive failures count: a success in between resets"


def test_half_open_success(m):
    """After the timeout one trial call goes through; success closes"""
    cb, svc, now = setup(m, threshold=2, timeout=30)
    svc.up = False
    fail(cb, svc, 2)
    now[0] += 29
    assert cb.state == "open", "Still open 1 second before the timeout"
    now[0] += 1
    assert cb.state == "half_open", f"After 30 seconds the breaker should be half_open, got {cb.state!r}"
    svc.up = True
    assert cb.call(svc, 4) == 8
    assert cb.state == "closed", "A successful trial closes the breaker"
    svc.up = False
    fail(cb, svc, 1)
    assert cb.state == "closed", "After closing, the failure count starts from 0"


def test_half_open_failure(m):
    """A failed trial reopens with a fresh timeout"""
    cb, svc, now = setup(m, threshold=2, timeout=30)
    svc.up = False
    fail(cb, svc, 2)
    now[0] += 31
    fail(cb, svc, 1)
    assert cb.state == "open", f"A failed trial should reopen the breaker, got {cb.state!r}"
    now[0] += 29
    assert cb.state == "open", "The timeout restarts from the failed trial"
    now[0] += 1
    assert cb.state == "half_open"
```

## Takeaway
Breakers usually sit around HTTP clients to other services, one per dependency. Pair them with timeouts (a breaker can't help if a call hangs forever) and a **fallback**: cached data, a default, or a clear 503, so users get a fast answer instead of a slow failure.
