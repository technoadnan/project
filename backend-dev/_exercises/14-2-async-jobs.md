---
id: async-job-api
lesson: 14
title: 202 Accepted and a status endpoint
level: medium
kind: api
mins: 20
summary: Accept slow work immediately, process it in a worker, and let clients poll for the result.
---
Generating a report takes a minute. Holding the HTTP request open that long is fragile: proxies time out and clients retry. Instead the API **accepts** the work, queues it, and answers at once with **`202 Accepted`** and somewhere to check on it.

- `POST /reports` with `{"month": "2024-05"}` queues a job and returns `202` with `{"job_id": ..., "status": "queued"}` and a `Location: /jobs/<id>` header.
- `GET /jobs/{id}` returns `{"job_id", "status", "result", "error"}`. Status goes `queued` → `running` → `done` or `failed`. `404` for unknown ids.
- `work_once()` is the worker (a separate process in real life): it takes the oldest queued job, marks it `running`, calls `build_report(month)`, then stores the result as `done`, or the error message as `failed`. It returns `False` if there was nothing to do.

## Hints
- `QUEUE` is a `deque` of job ids; `JOBS` maps id to a dict with the job's state.
- The API never calls `build_report` itself: it only writes to `QUEUE` and `JOBS`.
- `uuid.uuid4().hex` makes an id that can't be guessed.

## Starter
```python
import uuid
from collections import deque

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel

app = FastAPI()

QUEUE: deque[str] = deque()
JOBS: dict[str, dict] = {}


def build_report(month: str) -> dict:
    """The slow part. Raises ValueError for months it can't handle."""
    year, mon = month.split("-")
    if not (1 <= int(mon) <= 12):
        raise ValueError(f"No such month: {month}")
    return {"month": month, "url": f"/files/report-{month}.pdf"}


class ReportIn(BaseModel):
    month: str


@app.post("/reports")
def request_report(data: ReportIn):
    return build_report(data.month)  # blocks the request: move this to the worker


def work_once() -> bool:
    return False
```

## Solution
```python
import uuid
from collections import deque

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel

app = FastAPI()

QUEUE: deque[str] = deque()
JOBS: dict[str, dict] = {}


def build_report(month: str) -> dict:
    """The slow part. Raises ValueError for months it can't handle."""
    year, mon = month.split("-")
    if not (1 <= int(mon) <= 12):
        raise ValueError(f"No such month: {month}")
    return {"month": month, "url": f"/files/report-{month}.pdf"}


class ReportIn(BaseModel):
    month: str


@app.post("/reports", status_code=202)
def request_report(data: ReportIn, response: Response):
    job_id = uuid.uuid4().hex
    JOBS[job_id] = {"job_id": job_id, "status": "queued", "month": data.month, "result": None, "error": None}
    QUEUE.append(job_id)
    response.headers["Location"] = f"/jobs/{job_id}"
    return {"job_id": job_id, "status": "queued"}


@app.get("/jobs/{job_id}")
def job_status(job_id: str):
    job = JOBS.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return {k: job[k] for k in ("job_id", "status", "result", "error")}


def work_once() -> bool:
    if not QUEUE:
        return False
    job = JOBS[QUEUE.popleft()]
    job["status"] = "running"
    try:
        job["result"] = build_report(job["month"])
        job["status"] = "done"
    except Exception as exc:
        job["error"] = str(exc)
        job["status"] = "failed"
    return True
```

## Checks
```python
async def submit(c, month):
    r = await c.post("/reports", json={"month": month})
    assert r.status_code == 202, f"POST /reports should be 202 Accepted, got {r.status_code}"
    return r


async def test_accepted(m, c):
    """POST /reports is 202 with a job id and Location"""
    r = await submit(c, "2024-05")
    body = r.json()
    assert body.get("status") == "queued" and body.get("job_id"), f"Expected {{'job_id': ..., 'status': 'queued'}}, got {body}"
    assert r.headers.get("location") == f"/jobs/{body['job_id']}", f"Location should be /jobs/{body['job_id']}, got {r.headers.get('location')!r}"


async def test_not_inline(m, c):
    """The API doesn't do the work itself"""
    calls = []
    real = m.build_report
    m.build_report = lambda month: calls.append(month) or real(month)
    await submit(c, "2024-05")
    assert calls == [], "POST /reports called build_report directly: queue it for the worker instead"


async def test_queued_status(c):
    """GET /jobs/{id} shows queued before the worker runs"""
    job_id = (await submit(c, "2024-05")).json()["job_id"]
    r = await c.get(f"/jobs/{job_id}")
    assert r.status_code == 200, f"GET /jobs/{job_id} returned {r.status_code}"
    assert r.json() == {"job_id": job_id, "status": "queued", "result": None, "error": None}, f"Got {r.json()}"


async def test_done(m, c):
    """After the worker runs, the job is done with a result"""
    job_id = (await submit(c, "2024-05")).json()["job_id"]
    assert m.work_once() is True, "work_once() should return True when it processed a job"
    body = (await c.get(f"/jobs/{job_id}")).json()
    assert body["status"] == "done", f"Expected done, got {body['status']}"
    assert body["result"] == {"month": "2024-05", "url": "/files/report-2024-05.pdf"}, f"Got {body['result']}"
    assert m.work_once() is False, "work_once() should return False when the queue is empty"


async def test_failed(m, c):
    """A job that raises is failed, with the error message"""
    job_id = (await submit(c, "2024-13")).json()["job_id"]
    m.work_once()
    body = (await c.get(f"/jobs/{job_id}")).json()
    assert body["status"] == "failed" and "No such month" in (body["error"] or ""), f"Got {body}"


async def test_fifo_and_404(m, c):
    """Jobs run oldest first; unknown ids are 404"""
    first = (await submit(c, "2024-01")).json()["job_id"]
    second = (await submit(c, "2024-02")).json()["job_id"]
    m.work_once()
    assert (await c.get(f"/jobs/{first}")).json()["status"] == "done"
    assert (await c.get(f"/jobs/{second}")).json()["status"] == "queued", "The second job waits for the next work_once()"
    assert (await c.get("/jobs/nope")).status_code == 404
```

## Try
```http
POST /reports
Content-Type: application/json

{"month": "2024-05"}
```

```http
# Paste the job_id from above
GET /jobs/paste-job-id-here
```

## Takeaway
Polling is the simplest way to report progress. When clients are servers, a **webhook** (lesson 30) can call them instead; when they're browsers, **server-sent events** (lesson 26) can push the update.
