---
id: upload-init
lesson: 24
title: Start an upload safely
level: medium
kind: api
mins: 20
summary: Validate type and size, pick the storage key yourself, and hand back a presigned URL.
---
Before a client uploads a file to storage, it asks your API for permission. That request is your one chance to check what's coming, because the bytes won't pass through your server.

Build `POST /uploads` with `{"filename", "content_type", "size"}`:

- The user comes from the `X-User-ID` header. Missing → `401`.
- Only `image/png`, `image/jpeg` and `application/pdf` are allowed. Anything else → `415`.
- `size` must be positive (`422` otherwise) and at most `MAX_SIZE` (10 MB) → `413` when larger.
- **You** choose the storage key: `uploads/<user id>/<random 32 hex chars><extension>`, where the extension comes from the **content type** (`.png`, `.jpg`, `.pdf`), never from the filename. The filename could be `../../etc/passwd` or `invoice.pdf.exe`.
- Success: `201` with `{"key", "upload_url", "expires_in"}`, where `upload_url = presign("PUT", key, UPLOAD_TTL)` and `expires_in = UPLOAD_TTL`.

## Hints
- A dict `{"image/png": ".png", ...}` is both your allow-list and your extension map.
- `uuid.uuid4().hex` is 32 random hex characters.
- `Field(gt=0)` on `size` gives the `422`; raise `HTTPException(413)` yourself for the upper limit.
- Validate the user ID too: keep it to letters, digits and `-`, or it ends up in your key.

## Starter
```python
import re
import uuid

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()

MAX_SIZE = 10 * 1024 * 1024
UPLOAD_TTL = 300


def presign(method: str, key: str, expires_in: int) -> str:
    """Pretend presigner (see the previous exercise for a real one)."""
    return f"https://storage.example.com/{key}?method={method}&expires_in={expires_in}&signature=abc123"


class UploadIn(BaseModel):
    filename: str
    content_type: str
    size: int


@app.post("/uploads", status_code=201)
def start_upload(data: UploadIn):
    key = f"uploads/{data.filename}"
    return {"key": key, "upload_url": presign("PUT", key, UPLOAD_TTL), "expires_in": UPLOAD_TTL}
```

## Solution
```python
import re
import uuid

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()

MAX_SIZE = 10 * 1024 * 1024
UPLOAD_TTL = 300
ALLOWED = {"image/png": ".png", "image/jpeg": ".jpg", "application/pdf": ".pdf"}
USER_ID = re.compile(r"[A-Za-z0-9-]{1,64}")


def presign(method: str, key: str, expires_in: int) -> str:
    """Pretend presigner (see the previous exercise for a real one)."""
    return f"https://storage.example.com/{key}?method={method}&expires_in={expires_in}&signature=abc123"


class UploadIn(BaseModel):
    filename: str
    content_type: str
    size: int = Field(gt=0)


@app.post("/uploads", status_code=201)
def start_upload(data: UploadIn, x_user_id: str | None = Header(default=None)):
    if not x_user_id or not USER_ID.fullmatch(x_user_id):
        raise HTTPException(status_code=401, detail="Log in first")
    ext = ALLOWED.get(data.content_type)
    if ext is None:
        raise HTTPException(status_code=415, detail=f"{data.content_type} isn't allowed")
    if data.size > MAX_SIZE:
        raise HTTPException(status_code=413, detail="File is too large")
    key = f"uploads/{x_user_id}/{uuid.uuid4().hex}{ext}"
    return {"key": key, "upload_url": presign("PUT", key, UPLOAD_TTL), "expires_in": UPLOAD_TTL}
```

## Checks
```python
import re

USER = {"X-User-ID": "u-42"}


def body(**changes):
    return {"filename": "cat.png", "content_type": "image/png", "size": 2048, **changes}


async def test_ok(m, c):
    """A valid request gets a key, a URL and the TTL"""
    r = await c.post("/uploads", json=body(), headers=USER)
    assert r.status_code == 201, f"Expected 201, got {r.status_code}: {r.text[:160]}"
    data = r.json()
    assert re.fullmatch(r"uploads/u-42/[0-9a-f]{32}\.png", data.get("key", "")), f"Key should look like uploads/u-42/<32 hex>.png, got {data.get('key')!r}"
    assert data.get("upload_url") == m.presign("PUT", data["key"], m.UPLOAD_TTL), "upload_url should come from presign('PUT', key, UPLOAD_TTL)"
    assert data.get("expires_in") == m.UPLOAD_TTL


async def test_unique(c):
    """Each upload gets its own key"""
    a = (await c.post("/uploads", json=body(), headers=USER)).json()["key"]
    b = (await c.post("/uploads", json=body(), headers=USER)).json()["key"]
    assert a != b, "Two uploads of cat.png must not overwrite each other"


async def test_filename_ignored(c):
    """The filename never reaches the key"""
    for name in ("../../etc/passwd", "invoice.pdf.exe", "a/b/c.png", "x" * 300):
        r = await c.post("/uploads", json=body(filename=name), headers=USER)
        key = r.json().get("key", "")
        assert re.fullmatch(r"uploads/u-42/[0-9a-f]{32}\.png", key), f"filename {name[:30]!r} produced key {key!r}"
    r = await c.post("/uploads", json=body(filename="report.exe", content_type="application/pdf"), headers=USER)
    assert r.json()["key"].endswith(".pdf"), "The extension comes from the content type"


async def test_types(c):
    """Only PNG, JPEG and PDF are allowed"""
    for ct, ext in (("image/jpeg", ".jpg"), ("application/pdf", ".pdf")):
        r = await c.post("/uploads", json=body(content_type=ct), headers=USER)
        assert r.status_code == 201 and r.json()["key"].endswith(ext), f"{ct} should be allowed with {ext}"
    for ct in ("text/html", "image/svg+xml", "application/x-msdownload"):
        r = await c.post("/uploads", json=body(content_type=ct), headers=USER)
        assert r.status_code == 415, f"{ct} should be 415 Unsupported Media Type, got {r.status_code}"


async def test_size(m, c):
    """Size must be positive and at most MAX_SIZE"""
    assert (await c.post("/uploads", json=body(size=m.MAX_SIZE), headers=USER)).status_code == 201, "Exactly MAX_SIZE is allowed"
    r = await c.post("/uploads", json=body(size=m.MAX_SIZE + 1), headers=USER)
    assert r.status_code == 413, f"Too large should be 413, got {r.status_code}"
    for size in (0, -5):
        r = await c.post("/uploads", json=body(size=size), headers=USER)
        assert r.status_code == 422, f"size={size} should be 422, got {r.status_code}"


async def test_auth(c):
    """No user, or a weird user id, is 401"""
    assert (await c.post("/uploads", json=body())).status_code == 401, "No X-User-ID should be 401"
    r = await c.post("/uploads", json=body(), headers={"X-User-ID": "../admin"})
    assert r.status_code == 401, f"A user id with path characters must be rejected, got {r.status_code}"
```

## Try
```http
POST /uploads
X-User-ID: u-42
Content-Type: application/json

{"filename": "../../etc/passwd", "content_type": "image/png", "size": 2048}
```

## Takeaway
The client can still lie: the size and type it declared aren't the bytes it sends. Real presigned uploads pin `Content-Type` and a size range in the signature, and a follow-up "upload complete" step (or a storage event) should check the actual object before you trust it.
