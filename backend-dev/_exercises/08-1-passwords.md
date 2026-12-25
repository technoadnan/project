---
id: password-hashing
lesson: 08
title: Store passwords safely
level: medium
kind: py
mins: 15
summary: Salted, slow, versioned password hashes with PBKDF2 and a constant-time compare.
---
Never store passwords. Store a **slow, salted hash** so a stolen database doesn't hand attackers every account. A good stored hash also records **how** it was made, so you can raise the cost later without breaking old logins.

Write two functions:

- `hash_password(password, iterations=600_000) -> str` returns `pbkdf2_sha256$<iterations>$<salt>$<hash>`, where salt is **16 random bytes** and hash is `hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iterations)`, both base64 encoded.
- `verify_password(password, stored) -> bool` recomputes the hash with the **salt and iterations from the stored string** and compares in constant time. A malformed `stored` value returns `False` instead of crashing.

## Hints
- `secrets.token_bytes(16)` gives a random salt; `base64.b64encode(b).decode()` makes it text.
- `stored.split("$")` gives you the four parts back. Wrap the parsing in `try/except` for malformed input.
- Compare with `hmac.compare_digest(a, b)`: `==` stops at the first differing byte, which leaks timing.

## Starter
```python
import base64
import hashlib
import hmac
import secrets


def hash_password(password: str, iterations: int = 600_000) -> str:
    # Fast and unsalted: two users with the same password get the same hash,
    # and a GPU can try billions of guesses a second. Replace it.
    return hashlib.sha256(password.encode()).hexdigest()


def verify_password(password: str, stored: str) -> bool:
    return hash_password(password) == stored
```

## Solution
```python
import base64
import hashlib
import hmac
import secrets

ALGORITHM = "pbkdf2_sha256"


def hash_password(password: str, iterations: int = 600_000) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iterations)
    b64 = lambda b: base64.b64encode(b).decode()
    return f"{ALGORITHM}${iterations}${b64(salt)}${b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, iterations, salt, expected = stored.split("$")
        if algorithm != ALGORITHM:
            return False
        salt = base64.b64decode(salt)
        expected = base64.b64decode(expected)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, int(iterations))
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest, expected)
```

## Checks
```python
import base64
import hashlib
import inspect


def parts(stored):
    bits = stored.split("$")
    assert len(bits) == 4, f"Expected 'pbkdf2_sha256$<iterations>$<salt>$<hash>', got {stored!r}"
    return bits


def test_format(m):
    """The stored value is pbkdf2_sha256$iterations$salt$hash"""
    algorithm, iterations, salt, digest = parts(m.hash_password("hunter2", iterations=1000))
    assert algorithm == "pbkdf2_sha256", f"The first part should be 'pbkdf2_sha256', got {algorithm!r}"
    assert iterations == "1000", f"The iteration count should be stored, got {iterations!r}"
    assert len(base64.b64decode(salt)) == 16, "The salt should be 16 bytes"
    expected = hashlib.pbkdf2_hmac("sha256", b"hunter2", base64.b64decode(salt), 1000)
    assert base64.b64decode(digest) == expected, "The hash isn't pbkdf2_hmac('sha256', password, salt, iterations)"


def test_salted(m):
    """The same password hashes differently every time"""
    a = m.hash_password("hunter2", iterations=1000)
    b = m.hash_password("hunter2", iterations=1000)
    assert a != b, "Two hashes of the same password are identical: the salt must be random"


def test_verify(m):
    """verify_password accepts the right password and rejects others"""
    stored = m.hash_password("correct horse", iterations=1000)
    assert m.verify_password("correct horse", stored) is True, "The right password was rejected"
    assert m.verify_password("correct hors", stored) is False, "A wrong password was accepted"
    assert m.verify_password("", stored) is False, "An empty password was accepted"


def test_stored_cost(m):
    """Verification uses the iteration count from the stored hash"""
    stored = m.hash_password("pw", iterations=1500)
    assert m.verify_password("pw", stored) is True, "A hash made with 1500 iterations didn't verify: read the count from the stored string"


def test_malformed(m):
    """A malformed stored value returns False, never crashes"""
    for junk in ("", "nonsense", "pbkdf2_sha256$x$y$z", "md5$1$AAAA$BBBB"):
        try:
            result = m.verify_password("pw", junk)
        except Exception as exc:
            raise AssertionError(f"verify_password('pw', {junk!r}) raised {type(exc).__name__}: {exc}")
        assert result is False, f"verify_password('pw', {junk!r}) should be False"


def test_strong_defaults(m):
    """Defaults to at least 600,000 iterations and compares in constant time"""
    default = inspect.signature(m.hash_password).parameters["iterations"].default
    assert isinstance(default, int) and default >= 600_000, f"OWASP recommends at least 600,000 PBKDF2-SHA256 iterations, default is {default}"
    assert "compare_digest" in inspect.getsource(m.verify_password), "Compare with hmac.compare_digest, not =="
```

## Takeaway
The `algorithm$cost$salt$hash` format is what Django, Passlib and bcrypt strings use. It lets you raise the cost every few years: when a user logs in with an old, cheaper hash, verify it, then store a new one.
