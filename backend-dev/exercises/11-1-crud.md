---
id: rest-crud
lesson: 11
title: A complete CRUD resource
level: medium
kind: api
mins: 25
summary: Create, read, replace, patch and delete books with the status codes clients expect.
---
REST is mostly a set of conventions. Clients, SDKs and API gateways rely on them, so getting the **status codes and headers** right matters as much as the data.

Build the `/books` resource. A book has `id` (assigned by the server), `title`, `author`, `year` and `tags` (a list, default `[]`).

| request | success | notes |
|---|---|---|
| `POST /books` | `201` + the book | `Location: /books/<id>` header |
| `GET /books` | `200` + list | |
| `GET /books/{id}` | `200` + the book | `404` if missing |
| `PUT /books/{id}` | `200` + the book | full replace: every field required, else `422` |
| `PATCH /books/{id}` | `200` + the book | only the fields sent change |
| `DELETE /books/{id}` | `204`, empty body | `404` if missing |

## Hints
- Use two models: `BookIn` (all fields, for POST and PUT) and `BookPatch` (every field optional, default `None`).
- `patch.model_dump(exclude_unset=True)` gives only the fields the client actually sent, so `{"year": 1966}` doesn't wipe the title.
- Set headers on a success response with a `response: Response` parameter: `response.headers["Location"] = ...`.
- `Response(status_code=204)` sends no body.

## Starter
```python
from itertools import count

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel

app = FastAPI()

BOOKS: dict[int, dict] = {}
ids = count(1)


class BookIn(BaseModel):
    title: str
    author: str
    year: int
    tags: list[str] = []


class BookPatch(BaseModel):
    title: str | None = None
    author: str | None = None
    year: int | None = None
    tags: list[str] | None = None


@app.post("/books")
def create_book(data: BookIn):
    book = {"id": next(ids), **data.model_dump()}
    BOOKS[book["id"]] = book
    return book


@app.get("/books")
def list_books():
    return list(BOOKS.values())


# TODO: GET, PUT, PATCH and DELETE /books/{book_id}
```

## Solution
```python
from itertools import count

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel

app = FastAPI()

BOOKS: dict[int, dict] = {}
ids = count(1)


class BookIn(BaseModel):
    title: str
    author: str
    year: int
    tags: list[str] = []


class BookPatch(BaseModel):
    title: str | None = None
    author: str | None = None
    year: int | None = None
    tags: list[str] | None = None


def find(book_id: int) -> dict:
    if book_id not in BOOKS:
        raise HTTPException(status_code=404, detail="Book not found")
    return BOOKS[book_id]


@app.post("/books", status_code=201)
def create_book(data: BookIn, response: Response):
    book = {"id": next(ids), **data.model_dump()}
    BOOKS[book["id"]] = book
    response.headers["Location"] = f"/books/{book['id']}"
    return book


@app.get("/books")
def list_books():
    return list(BOOKS.values())


@app.get("/books/{book_id}")
def get_book(book_id: int):
    return find(book_id)


@app.put("/books/{book_id}")
def replace_book(book_id: int, data: BookIn):
    find(book_id)
    BOOKS[book_id] = {"id": book_id, **data.model_dump()}
    return BOOKS[book_id]


@app.patch("/books/{book_id}")
def update_book(book_id: int, data: BookPatch):
    book = find(book_id)
    book.update(data.model_dump(exclude_unset=True))
    return book


@app.delete("/books/{book_id}", status_code=204)
def delete_book(book_id: int):
    find(book_id)
    del BOOKS[book_id]
    return Response(status_code=204)
```

## Checks
```python
DUNE = {"title": "Dune", "author": "Frank Herbert", "year": 1965, "tags": ["sci-fi"]}


async def create(c, data=DUNE):
    r = await c.post("/books", json=data)
    assert r.status_code == 201, f"POST /books should be 201 Created, got {r.status_code}"
    return r


async def test_create(c):
    """POST is 201 with the book and a Location header"""
    r = await create(c)
    book = r.json()
    assert isinstance(book.get("id"), int), f"The created book needs an id, got {book}"
    assert {k: book.get(k) for k in DUNE} == DUNE, f"Got {book}"
    assert r.headers.get("location") == f"/books/{book['id']}", f"Location should be /books/{book['id']}, got {r.headers.get('location')!r}"


async def test_read(c):
    """GET one book, 404 when missing"""
    book = (await create(c)).json()
    r = await c.get(f"/books/{book['id']}")
    assert r.status_code == 200 and r.json() == book, f"GET /books/{book['id']} should return the book, got {r.status_code} {r.text[:120]}"
    r = await c.get("/books/999")
    assert r.status_code == 404, f"GET /books/999 should be 404, got {r.status_code}"


async def test_put(c):
    """PUT replaces the whole book and requires every field"""
    book = (await create(c)).json()
    new = {"title": "Dune Messiah", "author": "Frank Herbert", "year": 1969}
    r = await c.put(f"/books/{book['id']}", json=new)
    assert r.status_code == 200, f"PUT should be 200, got {r.status_code}: {r.text[:120]}"
    assert r.json() == {"id": book["id"], **new, "tags": []}, f"PUT replaces everything (tags reset to []), got {r.json()}"
    r = await c.put(f"/books/{book['id']}", json={"title": "Only a title"})
    assert r.status_code == 422, f"PUT with missing fields should be 422, got {r.status_code}"
    r = await c.put("/books/999", json=new)
    assert r.status_code == 404, f"PUT on a missing book should be 404, got {r.status_code}"


async def test_patch(c):
    """PATCH changes only the fields sent"""
    book = (await create(c)).json()
    r = await c.patch(f"/books/{book['id']}", json={"year": 1966})
    assert r.status_code == 200, f"PATCH should be 200, got {r.status_code}"
    assert r.json() == {**book, "year": 1966}, f"Only year should change, got {r.json()}"
    r = await c.get(f"/books/{book['id']}")
    assert r.json()["title"] == "Dune", "PATCH must not wipe fields that weren't sent"
    r = await c.patch("/books/999", json={"year": 1}) 
    assert r.status_code == 404, f"PATCH on a missing book should be 404, got {r.status_code}"


async def test_delete(c):
    """DELETE is 204 with no body, then the book is gone"""
    book = (await create(c)).json()
    r = await c.delete(f"/books/{book['id']}")
    assert r.status_code == 204, f"DELETE should be 204, got {r.status_code}"
    assert r.content == b"", f"204 means no body, got {r.content[:60]!r}"
    r = await c.get(f"/books/{book['id']}")
    assert r.status_code == 404, "After DELETE the book should be 404"
    r = await c.delete(f"/books/{book['id']}")
    assert r.status_code == 404, f"Deleting twice should be 404, got {r.status_code}"


async def test_list(c):
    """GET /books lists every book"""
    await create(c)
    await create(c, {"title": "Neuromancer", "author": "William Gibson", "year": 1984})
    r = await c.get("/books")
    titles = sorted(b["title"] for b in r.json())
    assert titles == ["Dune", "Neuromancer"], f"Got {titles}"
```

## Try
```http
POST /books
Content-Type: application/json

{"title": "Dune", "author": "Frank Herbert", "year": 1965, "tags": ["sci-fi"]}
```

```http
PATCH /books/1
Content-Type: application/json

{"year": 1966}
```

```http
DELETE /books/1
```

## Takeaway
`PUT` is idempotent: sending the same request twice leaves the same state. `PATCH` with `exclude_unset` is how you tell "not sent" from "set to null". Those two ideas cover most of the confusion around updates in REST APIs.
