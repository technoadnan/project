---
id: presigned-urls
lesson: 24
title: Sign and verify presigned URLs
level: medium
kind: py
mins: 20
summary: Let a client upload straight to storage with a URL that expires and can't be tampered with.
---
Uploading big files through your API wastes its bandwidth and memory. Object stores (S3, R2, GCS) let your server hand out a **presigned URL**: a link that grants one operation on one object until a deadline, signed with a secret only the server and the store know.

Implement a simplified version:

- `sign_url(method, bucket, key, expires_at, secret)` returns `/<bucket>/<encoded key>?expires=<expires_at>&signature=<hex>`.
  - Encode the key with `quote(key, safe="/")`, so spaces and unicode are safe in a URL.
  - The signature is HMAC-SHA256 (hex) of the string `f"{METHOD}\n{path}\n{expires_at}"`, where `METHOD` is upper-case and `path` is the encoded `/<bucket>/<key>`.
- `verify_url(method, url, now, secret) -> bool` is `True` only when the signature matches **and** `now < expires`. Any tampering (method, path, expiry), a wrong secret, a malformed URL or missing parameters → `False`, never an exception.

## Hints
- `urllib.parse.urlsplit(url)` splits path and query; `parse_qs(query)` reads the parameters.
- Verify against the path **as it appears in the URL**: it's already encoded.
- Compare signatures with `hmac.compare_digest`.

## Starter
```python
import hashlib
import hmac
from urllib.parse import parse_qs, quote, urlsplit


def sign_url(method: str, bucket: str, key: str, expires_at: int, secret: str) -> str:
    return f"/{bucket}/{key}?expires={expires_at}"


def verify_url(method: str, url: str, now: int, secret: str) -> bool:
    return True
```

## Solution
```python
import hashlib
import hmac
from urllib.parse import parse_qs, quote, urlsplit


def _signature(method: str, path: str, expires_at: int, secret: str) -> str:
    message = f"{method.upper()}\n{path}\n{expires_at}".encode()
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def sign_url(method: str, bucket: str, key: str, expires_at: int, secret: str) -> str:
    path = f"/{bucket}/{quote(key, safe='/')}"
    return f"{path}?expires={expires_at}&signature={_signature(method, path, expires_at, secret)}"


def verify_url(method: str, url: str, now: int, secret: str) -> bool:
    try:
        parts = urlsplit(url)
        params = parse_qs(parts.query)
        expires_at = int(params["expires"][0])
        given = params["signature"][0]
    except (KeyError, IndexError, ValueError):
        return False
    expected = _signature(method, parts.path, expires_at, secret)
    return hmac.compare_digest(expected, given) and now < expires_at
```

## Checks
```python
import hashlib
import hmac
from urllib.parse import parse_qs, urlsplit

SECRET = "storage-secret"


def test_format(m):
    """The URL has the encoded path, expires and signature"""
    url = m.sign_url("PUT", "media", "avatars/ada 1.png", 1_700_000_300, SECRET)
    parts = urlsplit(url)
    assert parts.path == "/media/avatars/ada%201.png", f"Path should be /media/avatars/ada%201.png, got {parts.path}"
    q = parse_qs(parts.query)
    assert q.get("expires") == ["1700000300"], f"expires should be 1700000300, got {q.get('expires')}"
    msg = f"PUT\n/media/avatars/ada%201.png\n1700000300".encode()
    assert q.get("signature") == [hmac.new(SECRET.encode(), msg, hashlib.sha256).hexdigest()], "The signature should be HMAC-SHA256 of METHOD\\npath\\nexpires"


def test_valid(m):
    """A fresh URL verifies"""
    url = m.sign_url("put", "media", "docs/report.pdf", 2000, SECRET)
    assert m.verify_url("PUT", url, now=1000, secret=SECRET) is True, "A valid URL should verify (method is case-insensitive)"
    url = m.sign_url("GET", "media", "naïve café.txt", 2000, SECRET)
    assert " " not in url and m.verify_url("GET", url, 1999, SECRET), "Unicode and spaces should be encoded and still verify"


def test_expired(m):
    """Expired URLs fail"""
    url = m.sign_url("GET", "media", "a.txt", 2000, SECRET)
    assert m.verify_url("GET", url, 2000, SECRET) is False, "At the expiry time the URL is no longer valid"
    assert m.verify_url("GET", url, 9999, SECRET) is False


def test_tampered(m):
    """Changing anything breaks the signature"""
    url = m.sign_url("GET", "media", "invoices/42.pdf", 2000, SECRET)
    cases = {
        "another key": url.replace("42.pdf", "43.pdf"),
        "a later expiry": url.replace("expires=2000", "expires=9000"),
    }
    for what, bad in cases.items():
        assert m.verify_url("GET", bad, 1000, SECRET) is False, f"A URL with {what} must not verify"
    assert m.verify_url("DELETE", url, 1000, SECRET) is False, "A GET URL must not allow DELETE"
    assert m.verify_url("GET", url, 1000, "other-secret") is False, "A different secret must not verify"


def test_malformed(m):
    """Malformed URLs return False"""
    for junk in ("", "/media/a.txt", "/media/a.txt?expires=soon&signature=x", "/media/a.txt?signature=abc", "::::"):
        try:
            ok = m.verify_url("GET", junk, 1000, SECRET)
        except Exception as exc:
            raise AssertionError(f"verify_url raised {type(exc).__name__} for {junk!r}: return False instead")
        assert ok is False, f"{junk!r} should not verify"
```

## Takeaway
Real S3 signatures (SigV4) add the region, a date and signed headers, but the core is this: HMAC over a canonical string, plus an expiry. Keep expiries short (minutes), and pin what you can: content type, size and the exact key, so a URL can't be reused for something else.
