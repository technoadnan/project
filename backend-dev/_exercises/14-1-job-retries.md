---
id: job-retries
lesson: 14
title: A job queue with retries
level: hard
kind: py
mins: 30
summary: Run background jobs with exponential backoff, a retry limit and a dead-letter list.
---
Background jobs fail: the email provider times out, the API rate-limits you. A good worker **retries** with growing delays, gives up after a limit, and parks hopeless jobs in a **dead-letter** list for a human to look at.

Finish `JobQueue`. Time is passed in as `now` (seconds), so it's easy to test.

- `enqueue(kind, payload, now)` adds a job that's due at `now` and returns its id (1, 2, 3…).
- `run_due(now)` runs every job whose `run_at <= now`, oldest due first, and returns how many ran. It calls `handlers[kind](payload)`.
  - Success: `status = "done"`, `result` = the return value.
  - Failure: `attempts += 1`, `last_error = str(exc)`. If `attempts < max_attempts`: `status = "retrying"`, `run_at = now + base_delay * 2 ** (attempts - 1)` (1 s, 2 s, 4 s… for `base_delay=1`). Otherwise `status = "dead"` and the id goes into `dead`.
  - `PermanentError` or an unknown `kind`: dead right away. Retrying won't fix a malformed payload.
- Successful runs count as attempts too.

## Hints
- Keep jobs in a dict by id. In `run_due`, collect the due ones first, sort them by `(run_at, id)`, then run them, so a job rescheduled during this call doesn't run twice.
- `isinstance(exc, PermanentError)` decides between retry and dead.

## Starter
```python
from dataclasses import dataclass, field
from typing import Any, Callable


class PermanentError(Exception):
    """Raise this from a handler when retrying can't help."""


@dataclass
class Job:
    id: int
    kind: str
    payload: Any
    run_at: float
    status: str = "queued"  # queued | retrying | done | dead
    attempts: int = 0
    last_error: str | None = None
    result: Any = None


class JobQueue:
    def __init__(self, handlers: dict[str, Callable], max_attempts: int = 3, base_delay: float = 1.0):
        self.handlers = handlers
        self.max_attempts = max_attempts
        self.base_delay = base_delay
        self.jobs: dict[int, Job] = {}
        self.dead: list[int] = []

    def enqueue(self, kind: str, payload: Any, now: float) -> int:
        raise NotImplementedError

    def run_due(self, now: float) -> int:
        raise NotImplementedError
```

## Solution
```python
from dataclasses import dataclass, field
from typing import Any, Callable


class PermanentError(Exception):
    """Raise this from a handler when retrying can't help."""


@dataclass
class Job:
    id: int
    kind: str
    payload: Any
    run_at: float
    status: str = "queued"  # queued | retrying | done | dead
    attempts: int = 0
    last_error: str | None = None
    result: Any = None


class JobQueue:
    def __init__(self, handlers: dict[str, Callable], max_attempts: int = 3, base_delay: float = 1.0):
        self.handlers = handlers
        self.max_attempts = max_attempts
        self.base_delay = base_delay
        self.jobs: dict[int, Job] = {}
        self.dead: list[int] = []

    def enqueue(self, kind: str, payload: Any, now: float) -> int:
        job = Job(id=len(self.jobs) + 1, kind=kind, payload=payload, run_at=now)
        self.jobs[job.id] = job
        return job.id

    def run_due(self, now: float) -> int:
        due = sorted(
            (j for j in self.jobs.values() if j.status in ("queued", "retrying") and j.run_at <= now),
            key=lambda j: (j.run_at, j.id),
        )
        for job in due:
            self._run(job, now)
        return len(due)

    def _run(self, job: Job, now: float) -> None:
        job.attempts += 1
        handler = self.handlers.get(job.kind)
        try:
            if handler is None:
                raise PermanentError(f"No handler for {job.kind!r}")
            job.result = handler(job.payload)
            job.status = "done"
        except Exception as exc:
            job.last_error = str(exc)
            if isinstance(exc, PermanentError) or job.attempts >= self.max_attempts:
                job.status = "dead"
                self.dead.append(job.id)
            else:
                job.status = "retrying"
                job.run_at = now + self.base_delay * 2 ** (job.attempts - 1)
```

## Checks
```python
def flaky(failures, result="sent"):
    """A handler that fails `failures` times, then succeeds."""
    calls = []

    def handler(payload):
        calls.append(payload)
        if len(calls) <= failures:
            raise RuntimeError(f"timeout #{len(calls)}")
        return result

    handler.calls = calls
    return handler


def test_success(m):
    """A job runs once and is done"""
    send = flaky(0, "ok")
    q = m.JobQueue({"email": send})
    jid = q.enqueue("email", {"to": "ada@example.com"}, now=0)
    assert jid == 1, f"The first job id should be 1, got {jid}"
    assert q.run_due(0) == 1, "run_due(0) should run the one due job"
    job = q.jobs[jid]
    assert (job.status, job.attempts, job.result) == ("done", 1, "ok"), f"Got status={job.status}, attempts={job.attempts}, result={job.result}"
    assert q.run_due(100) == 0, "A done job never runs again"


def test_backoff(m):
    """Failures retry after 1, 2, 4... seconds"""
    send = flaky(2)
    q = m.JobQueue({"email": send}, max_attempts=5, base_delay=1.0)
    jid = q.enqueue("email", {}, now=10)
    q.run_due(10)
    job = q.jobs[jid]
    assert job.status == "retrying" and job.run_at == 11, f"After the 1st failure: retrying at 11, got {job.status} at {job.run_at}"
    assert job.last_error == "timeout #1", f"last_error should be the exception text, got {job.last_error!r}"
    assert q.run_due(10.5) == 0, "Not due yet at 10.5"
    q.run_due(11)
    assert job.run_at == 13, f"After the 2nd failure: retry 2 seconds later (13), got {job.run_at}"
    q.run_due(13)
    assert job.status == "done" and job.attempts == 3, f"The 3rd try succeeds: expected done after 3 attempts, got {job.status} after {job.attempts}"


def test_dead_letter(m):
    """After max_attempts the job is dead"""
    send = flaky(99)
    q = m.JobQueue({"email": send}, max_attempts=3, base_delay=2.0)
    jid = q.enqueue("email", {}, now=0)
    for t in (0, 2, 6):
        q.run_due(t)
    job = q.jobs[jid]
    assert job.status == "dead" and job.attempts == 3, f"Expected dead after 3 attempts, got {job.status} after {job.attempts}"
    assert q.dead == [jid], f"The dead list should be [{jid}], got {q.dead}"
    assert q.run_due(1000) == 0 and len(send.calls) == 3, "A dead job never runs again"


def test_permanent(m):
    """PermanentError and unknown kinds skip retries"""
    def bad(payload):
        raise m.PermanentError("invalid address")
    q = m.JobQueue({"email": bad})
    a = q.enqueue("email", {}, now=0)
    b = q.enqueue("sms", {}, now=0)
    q.run_due(0)
    assert q.jobs[a].status == "dead" and q.jobs[a].attempts == 1, "PermanentError should go straight to dead"
    assert q.jobs[b].status == "dead", "A job with no handler should go straight to dead"
    assert sorted(q.dead) == [a, b]


def test_order_and_count(m):
    """Due jobs run oldest first, each once per call"""
    order = []
    q = m.JobQueue({"t": lambda p: order.append(p)})
    q.enqueue("t", "late", now=5)
    q.enqueue("t", "early", now=1)
    q.enqueue("t", "future", now=50)
    assert q.run_due(10) == 2, "Two jobs are due at 10"
    assert order == ["early", "late"], f"Run in order of run_at, got {order}"
```

## Takeaway
Production queues (Celery, Sidekiq, BullMQ, SQS with a DLQ) all have these knobs. Add **jitter** (a random extra delay) in real life, so a thousand jobs that failed together don't all retry in the same second. And make handlers idempotent: a job can run twice if a worker dies after doing the work but before marking it done.
