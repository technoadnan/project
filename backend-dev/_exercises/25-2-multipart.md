---
id: multipart-upload
lesson: 25
title: Multipart upload assembly
level: hard
kind: py
mins: 30
summary: Accept a big file in parts, verify each by checksum, and assemble it like S3 does.
---
Uploading a 5 GB file in one request is fragile: one network hiccup and you start over. **Multipart upload** splits it into parts uploaded independently (in parallel, retried one by one), then a final call stitches them together. This is S3's protocol, simplified.

Implement `MultipartStore`:

- `initiate(key) -> upload_id`: start an upload for `key`.
- `upload_part(upload_id, part_number, data) -> etag`: store a part (`1 <= part_number <= 10000`, else `ValueError`). The etag is `md5(data).hexdigest()`. Uploading the same number again replaces that part.
- `complete(upload_id, parts) -> etag`, where `parts` is a list of `(part_number, etag)`:
  - part numbers must be strictly ascending, each must have been uploaded, and each etag must match, else `InvalidPart`
  - every part **except the last** must be at least `MIN_PART` bytes, else `InvalidPart`
  - save the joined bytes in `objects[key]`, forget the upload (parts not listed are discarded), and return the S3-style etag: `md5` of the **concatenated binary digests** of the parts, in hex, plus `-<number of parts>`
- `abort(upload_id)` forgets the upload.
- Any call with an unknown (or finished, or aborted) `upload_id` raises `NoSuchUpload`.

## Hints
- `self.uploads[upload_id] = {"key": key, "parts": {}}`, with `parts[number] = (etag, data)`.
- `bytes.fromhex(etag)` turns a hex etag back into its 16 binary bytes.
- Check everything before writing `objects[key]`, so a bad `complete` changes nothing.

## Starter
```python
import hashlib
import uuid

MIN_PART = 5  # bytes here; 5 MiB on real S3


class NoSuchUpload(Exception):
    pass


class InvalidPart(Exception):
    pass


class MultipartStore:
    def __init__(self):
        self.uploads: dict[str, dict] = {}
        self.objects: dict[str, bytes] = {}

    def initiate(self, key: str) -> str:
        raise NotImplementedError

    def upload_part(self, upload_id: str, part_number: int, data: bytes) -> str:
        raise NotImplementedError

    def complete(self, upload_id: str, parts: list[tuple[int, str]]) -> str:
        raise NotImplementedError

    def abort(self, upload_id: str) -> None:
        raise NotImplementedError
```

## Solution
```python
import hashlib
import uuid

MIN_PART = 5  # bytes here; 5 MiB on real S3


class NoSuchUpload(Exception):
    pass


class InvalidPart(Exception):
    pass


class MultipartStore:
    def __init__(self):
        self.uploads: dict[str, dict] = {}
        self.objects: dict[str, bytes] = {}

    def _upload(self, upload_id: str) -> dict:
        upload = self.uploads.get(upload_id)
        if upload is None:
            raise NoSuchUpload(upload_id)
        return upload

    def initiate(self, key: str) -> str:
        upload_id = uuid.uuid4().hex
        self.uploads[upload_id] = {"key": key, "parts": {}}
        return upload_id

    def upload_part(self, upload_id: str, part_number: int, data: bytes) -> str:
        upload = self._upload(upload_id)
        if not 1 <= part_number <= 10000:
            raise ValueError("part_number must be 1..10000")
        etag = hashlib.md5(data).hexdigest()
        upload["parts"][part_number] = (etag, bytes(data))
        return etag

    def complete(self, upload_id: str, parts: list[tuple[int, str]]) -> str:
        upload = self._upload(upload_id)
        if not parts:
            raise InvalidPart("No parts")
        numbers = [n for n, _ in parts]
        if any(b <= a for a, b in zip(numbers, numbers[1:])):
            raise InvalidPart("Part numbers must be strictly ascending")
        chunks = []
        for i, (number, etag) in enumerate(parts):
            stored = upload["parts"].get(number)
            if stored is None or stored[0] != etag:
                raise InvalidPart(f"Part {number} is missing or its etag doesn't match")
            if i < len(parts) - 1 and len(stored[1]) < MIN_PART:
                raise InvalidPart(f"Part {number} is smaller than {MIN_PART} bytes")
            chunks.append(stored)
        self.objects[upload["key"]] = b"".join(data for _, data in chunks)
        del self.uploads[upload_id]
        digest = hashlib.md5(b"".join(bytes.fromhex(etag) for etag, _ in chunks)).hexdigest()
        return f"{digest}-{len(chunks)}"

    def abort(self, upload_id: str) -> None:
        self._upload(upload_id)
        del self.uploads[upload_id]
```

## Checks
```python
import hashlib


def md5(b):
    return hashlib.md5(b).hexdigest()


def test_happy_path(m):
    """Parts upload and assemble in order"""
    s = m.MultipartStore()
    uid = s.initiate("videos/cat.mp4")
    e1 = s.upload_part(uid, 1, b"hello ")
    e2 = s.upload_part(uid, 2, b"world!")
    e3 = s.upload_part(uid, 3, b"?")
    assert e1 == md5(b"hello "), "A part's etag is md5(data) in hex"
    etag = s.complete(uid, [(1, e1), (2, e2), (3, e3)])
    assert s.objects["videos/cat.mp4"] == b"hello world!?", f"Got {s.objects.get('videos/cat.mp4')!r}"
    expected = hashlib.md5(bytes.fromhex(e1) + bytes.fromhex(e2) + bytes.fromhex(e3)).hexdigest() + "-3"
    assert etag == expected, f"The final etag should be md5 of the binary part digests plus '-3', got {etag!r}"


def test_out_of_order_upload(m):
    """Parts can arrive in any order and be replaced"""
    s = m.MultipartStore()
    uid = s.initiate("k")
    e2 = s.upload_part(uid, 2, b"BBBBB")
    s.upload_part(uid, 1, b"wrong")
    e1 = s.upload_part(uid, 1, b"AAAAA")
    s.upload_part(uid, 7, b"never used")
    s.complete(uid, [(1, e1), (2, e2)])
    assert s.objects["k"] == b"AAAAABBBBB", f"Re-uploading a part replaces it; unlisted parts are dropped. Got {s.objects['k']!r}"


def test_invalid_parts(m):
    """Bad part lists raise InvalidPart and change nothing"""
    s = m.MultipartStore()
    uid = s.initiate("k")
    e1 = s.upload_part(uid, 1, b"AAAAA")
    e2 = s.upload_part(uid, 2, b"BBBBB")
    raises(m.InvalidPart, s.complete, uid, [(2, e2), (1, e1)])
    raises(m.InvalidPart, s.complete, uid, [(1, e1), (1, e1)])
    raises(m.InvalidPart, s.complete, uid, [(1, e1), (2, md5(b"other"))])
    raises(m.InvalidPart, s.complete, uid, [(1, e1), (3, e2)])
    raises(m.InvalidPart, s.complete, uid, [])
    assert "k" not in s.objects, "A failed complete must not create the object"
    s.complete(uid, [(1, e1), (2, e2)])
    assert s.objects["k"] == b"AAAAABBBBB", "The upload should still be completable after rejected attempts"


def test_min_size(m):
    """Every part but the last must be at least MIN_PART bytes"""
    s = m.MultipartStore()
    uid = s.initiate("k")
    e1 = s.upload_part(uid, 1, b"tiny")
    e2 = s.upload_part(uid, 2, b"BBBBB")
    raises(m.InvalidPart, s.complete, uid, [(1, e1), (2, e2)])
    uid2 = s.initiate("k2")
    a = s.upload_part(uid2, 1, b"AAAAA")
    b = s.upload_part(uid2, 2, b"z")
    s.complete(uid2, [(1, a), (2, b)])
    assert s.objects["k2"] == b"AAAAAz", "A small LAST part is fine"


def test_lifecycle(m):
    """Unknown, completed and aborted uploads raise NoSuchUpload"""
    s = m.MultipartStore()
    raises(m.NoSuchUpload, s.upload_part, "nope", 1, b"x")
    uid = s.initiate("k")
    raises(ValueError, s.upload_part, uid, 0, b"x")
    raises(ValueError, s.upload_part, uid, 10001, b"x")
    e = s.upload_part(uid, 1, b"data")
    s.complete(uid, [(1, e)])
    raises(m.NoSuchUpload, s.upload_part, uid, 2, b"late")
    raises(m.NoSuchUpload, s.complete, uid, [(1, e)])
    uid = s.initiate("k3")
    s.abort(uid)
    raises(m.NoSuchUpload, s.upload_part, uid, 1, b"x")
    raises(m.NoSuchUpload, s.abort, uid)
    assert "k3" not in s.objects
```

## Takeaway
The `-N` suffix is why an S3 etag isn't always the file's md5: multipart objects get this hash-of-hashes. Real buckets also need a lifecycle rule to abort uploads that never complete, or their parts sit there costing money forever.
