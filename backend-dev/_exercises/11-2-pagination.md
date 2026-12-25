---
id: rest-pagination
lesson: 11
title: Paginate, filter and sort a list
level: medium
kind: api
mins: 20
summary: Return a page of results with metadata a client can build a pager from.
---
No real list endpoint returns everything. It returns **one page**, plus enough metadata for the client to ask for the next one.

Make `GET /products` return:

```json
{
  "data": [...],
  "meta": {"page": 2, "per_page": 5, "total": 23, "total_pages": 5},
  "links": {"next": "/products?page=3&per_page=5", "prev": "/products?page=1&per_page=5"}
}
```

- `page` starts at 1 (default `1`); `per_page` is 1–100 (default `20`). Out of range → `422`.
- `category` filters exactly; `q` matches anywhere in the name, ignoring case.
- `sort` is `name`, `price` or `-price` (default `name`). Ties break by `id` so pages never overlap.
- `total` and `total_pages` count the **filtered** results.
- `links.next` is `null` on the last page and `links.prev` is `null` on the first. Keep the active filters in the links.
- A page past the end returns `data: []`, not an error.

## Hints
- Filter, then sort, then slice: `rows[(page - 1) * per_page : page * per_page]`.
- `math.ceil(total / per_page)` gives `total_pages`.
- `urllib.parse.urlencode(params)` builds a query string from a dict. Leave out parameters that are `None`.

## Starter
```python
import math
from typing import Literal
from urllib.parse import urlencode

from fastapi import FastAPI, Query

app = FastAPI()

CATEGORIES = ["books", "games", "music"]
PRODUCTS = [
    {"id": i, "name": f"{adj} {noun}", "category": CATEGORIES[i % 3], "price": round(5 + (i * 7.3) % 90, 2)}
    for i, (adj, noun) in enumerate(
        [(a, n) for a in ("Red", "Blue", "Green", "Silent", "Loud") for n in ("Planet", "River", "Engine", "Garden", "Signal")],
        start=1,
    )
]


@app.get("/products")
def list_products(page: int = 1, per_page: int = 20):
    return {"data": PRODUCTS, "meta": {}, "links": {}}
```

## Solution
```python
import math
from typing import Literal
from urllib.parse import urlencode

from fastapi import FastAPI, Query

app = FastAPI()

CATEGORIES = ["books", "games", "music"]
PRODUCTS = [
    {"id": i, "name": f"{adj} {noun}", "category": CATEGORIES[i % 3], "price": round(5 + (i * 7.3) % 90, 2)}
    for i, (adj, noun) in enumerate(
        [(a, n) for a in ("Red", "Blue", "Green", "Silent", "Loud") for n in ("Planet", "River", "Engine", "Garden", "Signal")],
        start=1,
    )
]


@app.get("/products")
def list_products(
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=20, ge=1, le=100),
    category: str | None = None,
    q: str | None = None,
    sort: Literal["name", "price", "-price"] = "name",
):
    rows = [
        p for p in PRODUCTS
        if (category is None or p["category"] == category) and (q is None or q.lower() in p["name"].lower())
    ]
    key = sort.lstrip("-")
    rows.sort(key=lambda p: (p[key], p["id"]), reverse=sort.startswith("-"))

    total = len(rows)
    total_pages = math.ceil(total / per_page)
    data = rows[(page - 1) * per_page : page * per_page]

    def link(n):
        params = {"page": n, "per_page": per_page, "category": category, "q": q, "sort": sort if sort != "name" else None}
        return "/products?" + urlencode({k: v for k, v in params.items() if v is not None})

    return {
        "data": data,
        "meta": {"page": page, "per_page": per_page, "total": total, "total_pages": total_pages},
        "links": {
            "next": link(page + 1) if page < total_pages else None,
            "prev": link(page - 1) if 1 < page <= total_pages + 1 else None,
        },
    }
```

## Checks
```python
from urllib.parse import parse_qs, urlparse


async def get(c, **params):
    r = await c.get("/products", params=params)
    assert r.status_code == 200, f"GET /products {params} returned {r.status_code}: {r.text[:160]}"
    return r.json()


def query_of(link):
    assert link, "Expected a link, got null"
    u = urlparse(link)
    assert u.path == "/products", f"Links should point at /products, got {link}"
    return {k: v[0] for k, v in parse_qs(u.query).items()}


async def test_default_page(c):
    """Default is page 1 of 20, sorted by name"""
    body = await get(c)
    assert len(body.get("data", [])) == 20, f"Default page size is 20, got {len(body.get('data', []))}"
    assert body.get("meta") == {"page": 1, "per_page": 20, "total": 25, "total_pages": 2}, f"Got meta {body.get('meta')}"
    names = [p["name"] for p in body["data"]]
    assert names == sorted(names), "Default sort is by name"


async def test_pages_cover_all(c):
    """Walking every page returns each product exactly once"""
    seen = []
    for page in range(1, 6):
        seen += [p["id"] for p in (await get(c, page=page, per_page=6))["data"]]
    assert sorted(seen) == list(range(1, 26)), f"Pages should cover ids 1..25 once each, got {sorted(seen)}"


async def test_links(c):
    """links.next and links.prev, null at the ends"""
    first = await get(c, per_page=10)
    assert first["links"]["prev"] is None, "There is no previous page on page 1"
    nxt = query_of(first["links"]["next"])
    assert nxt.get("page") == "2" and nxt.get("per_page") == "10", f"next should be page 2 with per_page 10, got {first['links']['next']}"
    last = await get(c, page=3, per_page=10)
    assert last["links"]["next"] is None, "There is no next page on the last page"
    assert query_of(last["links"]["prev"]).get("page") == "2"


async def test_filters(c):
    """category and q filter, and the totals follow"""
    body = await get(c, category="games")
    assert all(p["category"] == "games" for p in body["data"]), "category=games returned other categories"
    assert body["meta"]["total"] == len([i for i in range(1, 26) if i % 3 == 1]), f"total should count filtered rows, got {body['meta']['total']}"
    body = await get(c, q="RIVER")
    assert sorted(p["name"] for p in body["data"]) == ["Blue River", "Green River", "Loud River", "Red River", "Silent River"], "q is a case-insensitive substring match"
    body = await get(c, q="river", per_page=2)
    assert query_of(body["links"]["next"]).get("q") == "river", "Keep filters in the links"


async def test_sort(c):
    """sort by price either way"""
    up = [p["price"] for p in (await get(c, sort="price", per_page=100))["data"]]
    down = [p["price"] for p in (await get(c, sort="-price", per_page=100))["data"]]
    assert up == sorted(up), "sort=price should be cheapest first"
    assert down == sorted(down, reverse=True), "sort=-price should be most expensive first"


async def test_bounds(c):
    """Bad page sizes are 422, a page past the end is empty"""
    for params in ({"page": 0}, {"per_page": 0}, {"per_page": 101}, {"sort": "id"}):
        r = await c.get("/products", params=params)
        assert r.status_code == 422, f"{params} should be 422, got {r.status_code}"
    body = await get(c, page=9)
    assert body["data"] == [] and body["links"]["next"] is None, "A page past the end should be empty with no next link"
```

## Try
```http
GET /products?per_page=5&page=2
```

```http
GET /products?q=river&sort=-price
```

## Takeaway
Offset pagination is simple but drifts when rows are inserted while someone pages through, and `OFFSET 100000` gets slow. Large feeds switch to **cursor** pagination (`?after=<last id>`), with the same `data` + `links.next` shape on the outside.
