---
id: range-requests
lesson: 25
title: Serve byte ranges
level: medium
kind: api
mins: 25
summary: Support Range requests so videos can seek and broken downloads can resume.
---
When you scrub a video or resume a download, the client asks for part of a file: `Range: bytes=1000-1999`. The server answers **`206 Partial Content`** with just those bytes. Storage services and CDNs all support this; here you'll build it.

`GET /files/{name}` serves bytes from `FILES`:

- Always send `Accept-Ranges: bytes`. Unknown file → `404`.
- No `Range` header → `200` with the whole file.
- One range in one of these forms → `206`, the bytes, and `Content-Range: bytes <start>-<end>/<total>`:
  - `bytes=10-19`: bytes 10 to 19 inclusive
  - `bytes=90-`: from 90 to the end
  - `bytes=-5`: the **last** 5 bytes
  - An `end` past the file is clamped to the last byte.
- A well-formed range that starts at or past the end of the file → `416` with `Content-Range: bytes */<total>` and an empty body.
- Anything else (not `bytes=`, several ranges, `end` before `start`, junk) → ignore the header and send `200` with the whole file.

## Hints
- `re.fullmatch(r"bytes=(\d*)-(\d*)", header)` matches the three forms; check that at least one number is present.
- Suffix form: `start = max(0, total - n)`, `end = total - 1`.
- `Response(content=..., status_code=206, media_type=..., headers=...)` sends raw bytes.

## Starter
```python
import re

from fastapi import FastAPI, HTTPException, Request, Response

app = FastAPI()

FILES = {
    "alphabet.txt": b"abcdefghijklmnopqrstuvwxyz" * 4,  # 104 bytes
    "tiny.bin": bytes(range(10)),
}


@app.get("/files/{name}")
def get_file(name: str, request: Request):
    data = FILES.get(name)
    if data is None:
        raise HTTPException(status_code=404, detail="No such file")
    return Response(content=data, media_type="application/octet-stream")
```

## Solution
```python
import re

from fastapi import FastAPI, HTTPException, Request, Response

app = FastAPI()

FILES = {
    "alphabet.txt": b"abcdefghijklmnopqrstuvwxyz" * 4,  # 104 bytes
    "tiny.bin": bytes(range(10)),
}


def parse_range(header: str | None, total: int):
    """(start, end) for a usable range, "unsatisfiable", or None to ignore the header."""
    if not header:
        return None
    match = re.fullmatch(r"bytes=(\d*)-(\d*)", header.strip())
    if not match or match.group(1) == match.group(2) == "":
        return None
    first, last = match.groups()
    if first == "":
        n = int(last)
        if n == 0:
            return "unsatisfiable"
        return max(0, total - n), total - 1
    start = int(first)
    if last and int(last) < start:
        return None
    if start >= total:
        return "unsatisfiable"
    end = min(int(last), total - 1) if last else total - 1
    return start, end


@app.get("/files/{name}")
def get_file(name: str, request: Request):
    data = FILES.get(name)
    if data is None:
        raise HTTPException(status_code=404, detail="No such file")
    total = len(data)
    wanted = parse_range(request.headers.get("range"), total)
    headers = {"Accept-Ranges": "bytes"}
    if wanted is None:
        return Response(content=data, media_type="application/octet-stream", headers=headers)
    if wanted == "unsatisfiable":
        return Response(status_code=416, headers={**headers, "Content-Range": f"bytes */{total}"})
    start, end = wanted
    headers["Content-Range"] = f"bytes {start}-{end}/{total}"
    return Response(content=data[start : end + 1], status_code=206, media_type="application/octet-stream", headers=headers)
```

## Checks
```python
DATA = b"abcdefghijklmnopqrstuvwxyz" * 4


async def ranged(c, value, name="alphabet.txt"):
    return await c.get(f"/files/{name}", headers={"Range": value} if value else {})


async def test_full(c):
    """No Range: 200, the whole file and Accept-Ranges"""
    r = await ranged(c, None)
    assert r.status_code == 200 and r.content == DATA, f"Expected 200 with all 104 bytes, got {r.status_code} with {len(r.content)}"
    assert r.headers.get("accept-ranges") == "bytes", "Advertise Accept-Ranges: bytes"
    assert (await c.get("/files/nope.txt")).status_code == 404


async def test_closed_range(c):
    """bytes=10-19 is 206 with 10 bytes"""
    r = await ranged(c, "bytes=10-19")
    assert r.status_code == 206, f"Expected 206 Partial Content, got {r.status_code}"
    assert r.content == DATA[10:20], f"Expected {DATA[10:20]!r}, got {r.content!r}"
    assert r.headers.get("content-range") == "bytes 10-19/104", f"Got Content-Range {r.headers.get('content-range')!r}"
    assert r.headers.get("content-length") == "10"


async def test_open_and_suffix(c):
    """bytes=100- and bytes=-5"""
    r = await ranged(c, "bytes=100-")
    assert (r.status_code, r.content, r.headers.get("content-range")) == (206, DATA[100:], "bytes 100-103/104"), f"bytes=100- got {r.status_code} {r.content!r} {r.headers.get('content-range')!r}"
    r = await ranged(c, "bytes=-5")
    assert (r.status_code, r.content, r.headers.get("content-range")) == (206, DATA[-5:], "bytes 99-103/104"), f"bytes=-5 means the last 5 bytes, got {r.status_code} {r.content!r} {r.headers.get('content-range')!r}"
    r = await ranged(c, "bytes=-500")
    assert r.status_code == 206 and r.content == DATA and r.headers.get("content-range") == "bytes 0-103/104", "A suffix longer than the file returns the whole file as a 206"


async def test_clamp(c):
    """An end past the file is clamped"""
    r = await ranged(c, "bytes=95-5000")
    assert r.status_code == 206 and r.content == DATA[95:], f"Got {r.status_code} {r.content!r}"
    assert r.headers.get("content-range") == "bytes 95-103/104", f"Got {r.headers.get('content-range')!r}"


async def test_416(c):
    """A range past the end is 416"""
    for value in ("bytes=104-", "bytes=500-600"):
        r = await ranged(c, value)
        assert r.status_code == 416, f"{value} should be 416 Range Not Satisfiable, got {r.status_code}"
        assert r.headers.get("content-range") == "bytes */104", f"A 416 needs Content-Range: bytes */104, got {r.headers.get('content-range')!r}"
        assert r.content == b""


async def test_ignored(c):
    """Malformed or multi-range headers are ignored"""
    for value in ("items=0-5", "bytes=abc", "bytes=0-1,5-6", "bytes=9-3", "bytes=-"):
        r = await ranged(c, value)
        assert r.status_code == 200 and r.content == DATA, f"Range {value!r} should be ignored (200, whole file), got {r.status_code}"
```

## Try
```http
GET /files/alphabet.txt
Range: bytes=10-19
```

```http
GET /files/alphabet.txt
Range: bytes=-5
```

## Takeaway
Range support is what makes `<video>` seeking, resumable downloads and parallel download managers work. Pair it with an `ETag` and `If-Range`, so a resumed download restarts from scratch if the file changed in between.
