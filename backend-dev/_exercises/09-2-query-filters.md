---
id: query-filters
lesson: 09
title: Validate search filters
level: medium
kind: api
mins: 20
summary: Parse comma lists, date ranges and sort keys from the query string, with clear 422s.
---
Query strings are all text. A search endpoint has to turn `status=paid,shipped&start=2024-01-01&sort=-total` into real types, reject nonsense, and only then touch the data.

Make `GET /orders` accept these optional query parameters:

- `status`: a comma-separated list, each one of `pending`, `paid`, `shipped`, `cancelled`. Unknown values → `422`.
- `start`, `end`: dates (`YYYY-MM-DD`), inclusive. `start` after `end` → `422`.
- `min_total`: a number `>= 0`.
- `sort`: `created`, `total`, `-created` or `-total` (`-` means descending). Default `-created`. Anything else → `422`. This matters: sort keys often end up in SQL, where they can't be parameterized.

Return the matching orders as a list, sorted.

## Hints
- Put the filters in a Pydantic model and take it as `filters: Annotated[OrderFilters, Query()]`; FastAPI reads each field from the query string.
- A `field_validator("status")` can split the string and check each part.
- A `model_validator(mode="after")` sees both dates at once.
- `sort: Literal["created", "-created", "total", "-total"] = "-created"` is an allow-list in one line.

## Starter
```python
from datetime import date
from typing import Annotated, Literal

from fastapi import FastAPI, Query
from pydantic import BaseModel, Field, field_validator, model_validator

app = FastAPI()

ORDERS = [
    {"id": 1, "status": "paid", "total": 120.0, "created": "2024-01-03"},
    {"id": 2, "status": "pending", "total": 15.5, "created": "2024-01-10"},
    {"id": 3, "status": "shipped", "total": 64.0, "created": "2024-02-01"},
    {"id": 4, "status": "cancelled", "total": 300.0, "created": "2024-02-14"},
    {"id": 5, "status": "paid", "total": 42.0, "created": "2024-03-05"},
]
STATUSES = {"pending", "paid", "shipped", "cancelled"}


@app.get("/orders")
def list_orders(status: str | None = None, sort: str = "-created"):
    rows = [o for o in ORDERS if status is None or o["status"] == status]
    return rows
```

## Solution
```python
from datetime import date
from typing import Annotated, Literal

from fastapi import FastAPI, Query
from pydantic import BaseModel, Field, field_validator, model_validator

app = FastAPI()

ORDERS = [
    {"id": 1, "status": "paid", "total": 120.0, "created": "2024-01-03"},
    {"id": 2, "status": "pending", "total": 15.5, "created": "2024-01-10"},
    {"id": 3, "status": "shipped", "total": 64.0, "created": "2024-02-01"},
    {"id": 4, "status": "cancelled", "total": 300.0, "created": "2024-02-14"},
    {"id": 5, "status": "paid", "total": 42.0, "created": "2024-03-05"},
]
STATUSES = {"pending", "paid", "shipped", "cancelled"}


class OrderFilters(BaseModel):
    status: str | None = None
    start: date | None = None
    end: date | None = None
    min_total: float | None = Field(default=None, ge=0)
    sort: Literal["created", "-created", "total", "-total"] = "-created"

    @field_validator("status")
    @classmethod
    def check_status(cls, value):
        if value is None:
            return None
        wanted = [s.strip() for s in value.split(",") if s.strip()]
        unknown = [s for s in wanted if s not in STATUSES]
        if unknown or not wanted:
            raise ValueError(f"Unknown status: {', '.join(unknown) or '(empty)'}")
        return ",".join(wanted)

    @model_validator(mode="after")
    def check_range(self):
        if self.start and self.end and self.start > self.end:
            raise ValueError("start must be on or before end")
        return self


@app.get("/orders")
def list_orders(filters: Annotated[OrderFilters, Query()]):
    statuses = set(filters.status.split(",")) if filters.status else None
    rows = []
    for o in ORDERS:
        created = date.fromisoformat(o["created"])
        if statuses and o["status"] not in statuses:
            continue
        if filters.start and created < filters.start:
            continue
        if filters.end and created > filters.end:
            continue
        if filters.min_total is not None and o["total"] < filters.min_total:
            continue
        rows.append(o)
    key = filters.sort.lstrip("-")
    return sorted(rows, key=lambda o: (o[key], o["id"]), reverse=filters.sort.startswith("-"))
```

## Checks
```python
async def ids(c, **params):
    r = await c.get("/orders", params=params)
    assert r.status_code == 200, f"GET /orders with {params} returned {r.status_code}: {r.text[:200]}"
    return [o["id"] for o in r.json()]


async def test_default(c):
    """No filters: everything, newest first"""
    assert await ids(c) == [5, 4, 3, 2, 1], "Default sort is -created (newest first)"


async def test_status_list(c):
    """status takes a comma-separated list"""
    got = await ids(c, status="paid,shipped")
    assert sorted(got) == [1, 3, 5], f"status=paid,shipped should match orders 1, 3, 5, got {got}"
    got = await ids(c, status="pending")
    assert got == [2], f"status=pending should match order 2, got {got}"


async def test_dates(c):
    """start and end filter by date, inclusive"""
    got = await ids(c, start="2024-01-10", end="2024-02-14")
    assert sorted(got) == [2, 3, 4], f"2024-01-10..2024-02-14 should match 2, 3, 4, got {got}"


async def test_sort(c):
    """sort by total or created, either direction"""
    assert await ids(c, sort="total") == [2, 5, 3, 1, 4], "sort=total should be cheapest first"
    assert await ids(c, sort="-total") == [4, 1, 3, 5, 2], "sort=-total should be most expensive first"
    assert await ids(c, sort="created") == [1, 2, 3, 4, 5], "sort=created should be oldest first"


async def test_combined(c):
    """Filters combine"""
    got = await ids(c, status="paid,cancelled", min_total=50, sort="total")
    assert got == [1, 4], f"paid or cancelled, total >= 50, sorted by total should be [1, 4], got {got}"


async def test_rejects(c):
    """Bad values are 422"""
    cases = [
        {"status": "paid,refunded"},
        {"start": "2024-13-01"},
        {"start": "2024-03-01", "end": "2024-01-01"},
        {"min_total": -1},
        {"sort": "price"},
        {"sort": "total; DROP TABLE orders"},
    ]
    for params in cases:
        r = await c.get("/orders", params=params)
        assert r.status_code == 422, f"{params} should be 422, got {r.status_code}"
```

## Try
```http
GET /orders?status=paid,cancelled&min_total=50&sort=-total
```

```http
GET /orders?start=2024-03-01&end=2024-01-01
```

## Takeaway
A filters model gives you one place for every rule, docs in `/docs` for free, and a typed object for the query code. The sort allow-list is a security control, not a nicety: lesson 20 shows what happens when user text reaches `ORDER BY`.
