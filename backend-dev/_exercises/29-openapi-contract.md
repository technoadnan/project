---
id: openapi-contract
lesson: 29
title: Make the OpenAPI contract precise
level: medium
kind: api
mins: 20
summary: Response models, error schemas, tags and operation IDs, so generated clients and docs are right.
---
FastAPI generates an OpenAPI document from your code. Clients are generated from it, mock servers run from it and docs are rendered from it, so a sloppy contract becomes sloppy SDKs. The starter works, but its contract is vague: no response schemas, errors undocumented, names generated from function names.

Make `app.openapi()` describe the API precisely:

- Title `Bookstore API`, version `1.2.0`.
- Every operation has tag `books` and an `operationId`: `listBooks`, `createBook`, `getBook`.
- Responses use models: `GET /books` → list of `Book`, `POST /books` → `Book` with status `201`, `GET /books/{book_id}` → `Book`.
- Errors are documented with the `Error` model: `409` on `createBook` (duplicate ISBN), `404` on `getBook`.
- `BookIn.isbn` declares its format: pattern `^\d{13}$` and an example `9780441013593`.
- The real error responses must match the `Error` model, so the contract tells the truth.

## Hints
- `@app.post("/books", status_code=201, response_model=Book, tags=["books"], operation_id="createBook", responses={409: {"model": Error, "description": "..."}})`.
- `isbn: str = Field(pattern=r"^\d{13}$", examples=["9780441013593"])`.
- Return errors with `JSONResponse(Error(...).model_dump(), status_code=404)`, so the body really has the documented shape.

## Starter
```python
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

app = FastAPI()

BOOKS: dict[int, dict] = {1: {"id": 1, "title": "Dune", "isbn": "9780441013593"}}


class BookIn(BaseModel):
    title: str
    isbn: str


class Book(BookIn):
    id: int


class Error(BaseModel):
    error: str
    message: str


@app.get("/books")
def list_books():
    return list(BOOKS.values())


@app.post("/books")
def create_book(data: BookIn):
    if any(b["isbn"] == data.isbn for b in BOOKS.values()):
        raise HTTPException(status_code=409, detail="Duplicate ISBN")
    book = {"id": max(BOOKS, default=0) + 1, **data.model_dump()}
    BOOKS[book["id"]] = book
    return book


@app.get("/books/{book_id}")
def get_book(book_id: int):
    if book_id not in BOOKS:
        raise HTTPException(status_code=404, detail="Not found")
    return BOOKS[book_id]
```

## Solution
```python
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

app = FastAPI(title="Bookstore API", version="1.2.0")

BOOKS: dict[int, dict] = {1: {"id": 1, "title": "Dune", "isbn": "9780441013593"}}


class BookIn(BaseModel):
    title: str
    isbn: str = Field(pattern=r"^\d{13}$", examples=["9780441013593"])


class Book(BookIn):
    id: int


class Error(BaseModel):
    error: str
    message: str


def error(status: int, code: str, message: str):
    return JSONResponse(Error(error=code, message=message).model_dump(), status_code=status)


@app.get("/books", response_model=list[Book], tags=["books"], operation_id="listBooks")
def list_books():
    return list(BOOKS.values())


@app.post(
    "/books",
    status_code=201,
    response_model=Book,
    tags=["books"],
    operation_id="createBook",
    responses={409: {"model": Error, "description": "A book with this ISBN already exists"}},
)
def create_book(data: BookIn):
    if any(b["isbn"] == data.isbn for b in BOOKS.values()):
        return error(409, "duplicate_isbn", f"A book with ISBN {data.isbn} already exists")
    book = {"id": max(BOOKS, default=0) + 1, **data.model_dump()}
    BOOKS[book["id"]] = book
    return book


@app.get(
    "/books/{book_id}",
    response_model=Book,
    tags=["books"],
    operation_id="getBook",
    responses={404: {"model": Error, "description": "No such book"}},
)
def get_book(book_id: int):
    if book_id not in BOOKS:
        return error(404, "not_found", f"Book {book_id} not found")
    return BOOKS[book_id]
```

## Checks
```python
def spec(app):
    return app.openapi()


def op(app, path, method):
    operation = spec(app)["paths"].get(path, {}).get(method)
    assert operation, f"No {method.upper()} {path} in the OpenAPI document"
    return operation


def schema_ref(response):
    return response.get("content", {}).get("application/json", {}).get("schema", {})


def test_info(app):
    """Title and version are set"""
    info = spec(app)["info"]
    assert (info.get("title"), info.get("version")) == ("Bookstore API", "1.2.0"), f"Got title={info.get('title')!r} version={info.get('version')!r}"


def test_operation_ids(app):
    """Each operation has tag books and a clean operationId"""
    for path, method, op_id in (("/books", "get", "listBooks"), ("/books", "post", "createBook"), ("/books/{book_id}", "get", "getBook")):
        o = op(app, path, method)
        assert o.get("operationId") == op_id, f"{method.upper()} {path} should have operationId {op_id!r}, got {o.get('operationId')!r}"
        assert o.get("tags") == ["books"], f"{method.upper()} {path} should be tagged ['books'], got {o.get('tags')}"


def test_response_models(app):
    """Success responses reference the Book schema"""
    create = op(app, "/books", "post")["responses"]
    assert "201" in create, f"createBook should document a 201, has {sorted(create)}"
    assert schema_ref(create["201"]).get("$ref", "").endswith("/Book"), f"createBook 201 should use Book, got {schema_ref(create['201'])}"
    get = op(app, "/books/{book_id}", "get")["responses"]["200"]
    assert schema_ref(get).get("$ref", "").endswith("/Book"), "getBook 200 should use Book"
    items = schema_ref(op(app, "/books", "get")["responses"]["200"])
    assert items.get("type") == "array" and items.get("items", {}).get("$ref", "").endswith("/Book"), f"listBooks should return an array of Book, got {items}"


def test_errors_documented(app):
    """409 and 404 are documented with the Error model"""
    create = op(app, "/books", "post")["responses"]
    get = op(app, "/books/{book_id}", "get")["responses"]
    assert "409" in create and schema_ref(create["409"]).get("$ref", "").endswith("/Error"), "Document the 409 on createBook with the Error model"
    assert "404" in get and schema_ref(get["404"]).get("$ref", "").endswith("/Error"), "Document the 404 on getBook with the Error model"


def test_isbn_schema(app):
    """BookIn.isbn has a pattern and an example"""
    isbn = spec(app)["components"]["schemas"]["BookIn"]["properties"]["isbn"]
    assert isbn.get("pattern") == r"^\d{13}$", f"isbn should have pattern ^\\d{{13}}$, got {isbn.get('pattern')!r}"
    assert isbn.get("examples") == ["9780441013593"], f"isbn should have the example 9780441013593, got {isbn.get('examples')}"


async def test_contract_true(c):
    """Real responses match the documented shapes"""
    r = await c.post("/books", json={"title": "Dune", "isbn": "9780441013593"})
    assert r.status_code == 409 and set(r.json()) == {"error", "message"}, f"The 409 body should match Error (error, message), got {r.status_code} {r.text}"
    r = await c.get("/books/99")
    assert r.status_code == 404 and set(r.json()) == {"error", "message"}, f"The 404 body should match Error, got {r.status_code} {r.text}"
    r = await c.post("/books", json={"title": "Neuromancer", "isbn": "123"})
    assert r.status_code == 422, "An ISBN that isn't 13 digits should be rejected"
    r = await c.post("/books", json={"title": "Neuromancer", "isbn": "9780441569595"})
    assert r.status_code == 201 and set(r.json()) == {"id", "title", "isbn"}
```

## Try
```http
GET /openapi.json
```

```http
GET /books/99
```

## Takeaway
`operationId` becomes the method name in generated clients (`client.getBook(1)` instead of `get_book_books__book_id__get`). Contract tests like these, run in CI, catch the day someone changes a response shape without telling the mobile team.
