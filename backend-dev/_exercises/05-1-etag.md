---
id: http-etag
lesson: 05
title: Conditional requests with ETag
level: medium
kind: api
mins: 15
summary: Let clients skip downloading what they already have, with ETag, If-None-Match and 304.
---
HTTP caching saves bandwidth with a simple deal: the server labels each version of a resource with an **ETag**; the client sends that label back in `If-None-Match`; if nothing changed the server replies **`304 Not Modified`** with no body.

Make `GET /articles/{id}`:

- send an `ETag` header: a quoted string derived from the article's content, like `"3f2a9c..."`
- send `Cache-Control: max-age=60`
- answer `304` with an **empty body** (and the `ETag`) when `If-None-Match` matches the current ETag
- still answer `404` for unknown articles

`PUT /articles/{id}` already updates an article. After an update the ETag must change.

## Hints
- Hash a stable serialization: `hashlib.sha256(json.dumps(article, sort_keys=True).encode()).hexdigest()`.
- ETags are quoted: `f'"{digest}"'`.
- Read the header with a parameter: `if_none_match: str | None = Header(default=None)`.
- `Response(status_code=304, headers=...)` sends no body; `JSONResponse(data, headers=...)` sends JSON with extra headers.

## Starter
```python
import hashlib
import json

from fastapi import FastAPI, Header, HTTPException, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

app = FastAPI()

ARTICLES = {
    1: {"id": 1, "title": "HTTP is stateless", "body": "Every request carries what it needs."},
    2: {"id": 2, "title": "Caching", "body": "The fastest request is the one you never send."},
}


class ArticleIn(BaseModel):
    title: str
    body: str


@app.get("/articles/{article_id}")
def get_article(article_id: int):
    article = ARTICLES.get(article_id)
    if article is None:
        raise HTTPException(status_code=404, detail="Article not found")
    return article


@app.put("/articles/{article_id}")
def put_article(article_id: int, data: ArticleIn):
    if article_id not in ARTICLES:
        raise HTTPException(status_code=404, detail="Article not found")
    ARTICLES[article_id] = {"id": article_id, **data.model_dump()}
    return ARTICLES[article_id]
```

## Solution
```python
import hashlib
import json

from fastapi import FastAPI, Header, HTTPException, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

app = FastAPI()

ARTICLES = {
    1: {"id": 1, "title": "HTTP is stateless", "body": "Every request carries what it needs."},
    2: {"id": 2, "title": "Caching", "body": "The fastest request is the one you never send."},
}


class ArticleIn(BaseModel):
    title: str
    body: str


def etag_for(article):
    digest = hashlib.sha256(json.dumps(article, sort_keys=True).encode()).hexdigest()
    return f'"{digest[:20]}"'


@app.get("/articles/{article_id}")
def get_article(article_id: int, if_none_match: str | None = Header(default=None)):
    article = ARTICLES.get(article_id)
    if article is None:
        raise HTTPException(status_code=404, detail="Article not found")
    etag = etag_for(article)
    headers = {"ETag": etag, "Cache-Control": "max-age=60"}
    if if_none_match == etag:
        return Response(status_code=304, headers=headers)
    return JSONResponse(article, headers=headers)


@app.put("/articles/{article_id}")
def put_article(article_id: int, data: ArticleIn):
    if article_id not in ARTICLES:
        raise HTTPException(status_code=404, detail="Article not found")
    ARTICLES[article_id] = {"id": article_id, **data.model_dump()}
    return ARTICLES[article_id]
```

## Checks
```python
import re


async def test_headers(c):
    """GET sends a quoted ETag and Cache-Control: max-age=60"""
    r = await c.get("/articles/1")
    assert r.status_code == 200, f"GET /articles/1 returned {r.status_code}"
    etag = r.headers.get("etag")
    assert etag, "The response has no ETag header"
    assert re.fullmatch(r'"[^"]+"', etag), f"An ETag is a quoted string like \"abc123\", got {etag!r}"
    assert r.headers.get("cache-control") == "max-age=60", f"Cache-Control should be 'max-age=60', got {r.headers.get('cache-control')!r}"
    assert r.json()["title"] == "HTTP is stateless", "The body should still be the article"


async def test_stable(c):
    """The ETag is the same until the article changes, and differs per article"""
    a = (await c.get("/articles/1")).headers.get("etag")
    b = (await c.get("/articles/1")).headers.get("etag")
    other = (await c.get("/articles/2")).headers.get("etag")
    assert a and a == b, f"Two GETs of the same article gave different ETags: {a} and {b}"
    assert a != other, "Different articles should have different ETags"


async def test_304(c):
    """If-None-Match with the current ETag gets 304 and no body"""
    etag = (await c.get("/articles/1")).headers.get("etag")
    r = await c.get("/articles/1", headers={"If-None-Match": etag or '"x"'})
    assert r.status_code == 304, f"Expected 304 Not Modified, got {r.status_code}"
    assert r.content == b"", f"A 304 must not have a body, got {r.content[:60]!r}"
    assert r.headers.get("etag") == etag, "The 304 should repeat the ETag"


async def test_changed(c):
    """After PUT, the old ETag no longer matches"""
    old = (await c.get("/articles/1")).headers.get("etag")
    await c.put("/articles/1", json={"title": "HTTP is still stateless", "body": "Updated."})
    r = await c.get("/articles/1", headers={"If-None-Match": old or '"x"'})
    assert r.status_code == 200, f"The article changed, so a stale ETag should get 200, got {r.status_code}"
    assert r.headers.get("etag") and r.headers.get("etag") != old, "The ETag should change when the content changes"
    assert r.json()["title"] == "HTTP is still stateless"


async def test_404(c):
    """Unknown articles are still 404"""
    r = await c.get("/articles/99")
    assert r.status_code == 404, f"GET /articles/99 should be 404, got {r.status_code}"
```

## Try
```http
GET /articles/1
```

```http
# Paste the ETag from the response above
GET /articles/1
If-None-Match: "paste-the-etag-here"
```

## Takeaway
A 304 still costs a round trip, but no body: for a large JSON list or an image that's most of the cost. `Cache-Control: max-age` goes one step further and lets the client skip the request entirely for 60 seconds. CDNs and browsers speak both out of the box.
