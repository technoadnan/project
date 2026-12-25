---
id: cache-aside
lesson: 13
title: Cache-aside for a slow endpoint
level: medium
kind: api
mins: 20
summary: Check the cache, fall back to the database, store with a TTL, and invalidate on write.
---
**Cache-aside** is the most common caching pattern: the app checks the cache first, and on a miss reads the database and fills the cache. Writes go to the database and **invalidate** the cached copy so readers don't see stale data.

`db_get()` is slow and counted in `DB_READS`. Put a cache in front of it for `GET /products/{id}`:

- Hit: answer from the cache, header `X-Cache: HIT`, no database read.
- Miss: read the database, store the product for `TTL` seconds, header `X-Cache: MISS`.
- After `TTL` seconds the entry expires.
- `PUT /products/{id}` updates the database **and** removes the cached entry.
- Unknown products are `404` and aren't cached, so a product created later shows up at once.

Always get the time by calling `clock()`: the checks swap it for a fake clock.

## Hints
- Store `CACHE[product_id] = (clock() + TTL, product)`.
- On read: `entry = CACHE.get(product_id)`; it's a hit only if `entry` exists **and** hasn't expired.
- Set a header on a normal response with a `response: Response` parameter.
- Invalidate with `CACHE.pop(product_id, None)`.

## Starter
```python
import time

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel

app = FastAPI()

clock = time.monotonic  # the checks replace this
TTL = 30.0
CACHE: dict[int, tuple[float, dict]] = {}

DB = {
    1: {"id": 1, "name": "Mechanical keyboard", "price": 89},
    2: {"id": 2, "name": "USB-C hub", "price": 35},
}
DB_READS = 0


def db_get(product_id: int) -> dict | None:
    """Pretend this takes 80 ms."""
    global DB_READS
    DB_READS += 1
    row = DB.get(product_id)
    return dict(row) if row else None


class ProductIn(BaseModel):
    name: str
    price: int


@app.get("/products/{product_id}")
def get_product(product_id: int, response: Response):
    product = db_get(product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


@app.put("/products/{product_id}")
def put_product(product_id: int, data: ProductIn):
    if product_id not in DB:
        raise HTTPException(status_code=404, detail="Product not found")
    DB[product_id] = {"id": product_id, **data.model_dump()}
    return DB[product_id]
```

## Solution
```python
import time

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel

app = FastAPI()

clock = time.monotonic  # the checks replace this
TTL = 30.0
CACHE: dict[int, tuple[float, dict]] = {}

DB = {
    1: {"id": 1, "name": "Mechanical keyboard", "price": 89},
    2: {"id": 2, "name": "USB-C hub", "price": 35},
}
DB_READS = 0


def db_get(product_id: int) -> dict | None:
    """Pretend this takes 80 ms."""
    global DB_READS
    DB_READS += 1
    row = DB.get(product_id)
    return dict(row) if row else None


class ProductIn(BaseModel):
    name: str
    price: int


@app.get("/products/{product_id}")
def get_product(product_id: int, response: Response):
    entry = CACHE.get(product_id)
    if entry is not None and entry[0] > clock():
        response.headers["X-Cache"] = "HIT"
        return entry[1]
    product = db_get(product_id)
    if product is None:
        CACHE.pop(product_id, None)
        raise HTTPException(status_code=404, detail="Product not found", headers={"X-Cache": "MISS"})
    CACHE[product_id] = (clock() + TTL, product)
    response.headers["X-Cache"] = "MISS"
    return product


@app.put("/products/{product_id}")
def put_product(product_id: int, data: ProductIn):
    if product_id not in DB:
        raise HTTPException(status_code=404, detail="Product not found")
    DB[product_id] = {"id": product_id, **data.model_dump()}
    CACHE.pop(product_id, None)
    return DB[product_id]
```

## Checks
```python
def fake_clock(m, start=1000.0):
    now = [start]
    m.clock = lambda: now[0]
    return now


async def test_miss_then_hit(m, c):
    """First read misses, second read hits without touching the database"""
    fake_clock(m)
    r1 = await c.get("/products/1")
    r2 = await c.get("/products/1")
    assert r1.status_code == 200 and r2.status_code == 200
    assert r1.headers.get("x-cache") == "MISS", f"First read should be X-Cache: MISS, got {r1.headers.get('x-cache')!r}"
    assert r2.headers.get("x-cache") == "HIT", f"Second read should be X-Cache: HIT, got {r2.headers.get('x-cache')!r}"
    assert r2.json() == r1.json(), "A cache hit must return the same product"
    assert m.DB_READS == 1, f"Two reads should hit the database once, got {m.DB_READS}"


async def test_per_key(m, c):
    """Each product is cached separately"""
    fake_clock(m)
    await c.get("/products/1")
    r = await c.get("/products/2")
    assert r.headers.get("x-cache") == "MISS" and r.json()["id"] == 2, "Product 2 must not be served from product 1's cache entry"


async def test_ttl(m, c):
    """Entries expire after TTL seconds"""
    now = fake_clock(m)
    await c.get("/products/1")
    now[0] += m.TTL - 1
    assert (await c.get("/products/1")).headers.get("x-cache") == "HIT", "Still fresh 1 second before the TTL"
    now[0] += 2
    r = await c.get("/products/1")
    assert r.headers.get("x-cache") == "MISS", "After the TTL the entry must expire"
    assert m.DB_READS == 2, f"Expected 2 database reads, got {m.DB_READS}"


async def test_invalidate(m, c):
    """PUT invalidates the cached copy"""
    fake_clock(m)
    await c.get("/products/1")
    r = await c.put("/products/1", json={"name": "Mechanical keyboard", "price": 79})
    assert r.status_code == 200
    r = await c.get("/products/1")
    assert r.json()["price"] == 79, f"After PUT, readers must see the new price, got {r.json()['price']}"
    assert r.headers.get("x-cache") == "MISS"


async def test_404_not_cached(m, c):
    """Missing products are 404 and not cached"""
    fake_clock(m)
    r = await c.get("/products/3")
    assert r.status_code == 404, f"Unknown product should be 404, got {r.status_code}"
    m.DB[3] = {"id": 3, "name": "Webcam", "price": 59}
    r = await c.get("/products/3")
    assert r.status_code == 200 and r.json()["name"] == "Webcam", "A product added after a 404 should show up immediately"
```

## Try
```http
GET /products/1
```

```http
PUT /products/1
Content-Type: application/json

{"name": "Mechanical keyboard", "price": 79}
```

## Takeaway
Two classic bugs live here: forgetting to invalidate (users see old prices for 30 seconds) and a **stampede** when a hot key expires and a thousand requests all miss at once. Fixes for the second: a short lock per key, or refreshing slightly before expiry.
