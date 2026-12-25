---
id: signup-validation
lesson: 09
title: Validate and clean a signup
level: medium
kind: api
mins: 20
summary: Trim, lowercase and check every field, compare two fields, and answer with precise 422s.
---
Never trust input. A signup form is where it matters most: bad data stored today is a bug report next month. Validation **rejects** what is wrong; transformation **normalizes** what is fine but messy.

Build `POST /signup` taking `username`, `email`, `password`, `confirm_password` and an optional `age`:

| field | transform | rules |
|---|---|---|
| `username` | trim, lowercase | 3–20 chars, only `a-z`, `0-9`, `_` |
| `email` | trim, lowercase | looks like `name@domain.tld` |
| `password` | none | at least 8 chars, with at least one letter **and** one digit |
| `confirm_password` | none | equals `password` |
| `age` | none | optional, whole number, 13–120 |

- Success: `201` with `{"username": ..., "email": ...}` (the cleaned values, never the password).
- Any rule broken: `422`, and the error's `loc` names the field (`["body", "username"]`).
- A taken username (after cleaning, so `" ADA "` clashes with `ada`): `409`.

## Hints
- Pydantic validators run on every field: `@field_validator("username", mode="before")` sees the raw input, so it can strip and lowercase first.
- Raise `ValueError("...")` inside a validator; FastAPI turns it into a `422` with the right `loc`.
- Comparing two fields needs the whole model: `@model_validator(mode="after")`.
- `Field(default=None, ge=13, le=120)` covers the age.

## Starter
```python
import re

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator

app = FastAPI()

TAKEN = {"ada", "admin"}


class Signup(BaseModel):
    username: str
    email: str
    password: str
    confirm_password: str
    age: int | None = None


@app.post("/signup", status_code=201)
def signup(data: Signup):
    TAKEN.add(data.username)
    return {"username": data.username, "email": data.email}
```

## Solution
```python
import re

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator

app = FastAPI()

TAKEN = {"ada", "admin"}
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$")


class Signup(BaseModel):
    username: str
    email: str
    password: str
    confirm_password: str
    age: int | None = Field(default=None, ge=13, le=120)

    @field_validator("username", "email", mode="before")
    @classmethod
    def clean(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("username")
    @classmethod
    def check_username(cls, value):
        if not re.fullmatch(r"[a-z0-9_]{3,20}", value):
            raise ValueError("3-20 characters: letters, digits and underscores")
        return value

    @field_validator("email")
    @classmethod
    def check_email(cls, value):
        if not EMAIL.match(value):
            raise ValueError("Not a valid email address")
        return value

    @field_validator("password")
    @classmethod
    def check_password(cls, value):
        if len(value) < 8 or not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError("At least 8 characters, with a letter and a digit")
        return value

    @model_validator(mode="after")
    def passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Passwords don't match")
        return self


@app.post("/signup", status_code=201)
def signup(data: Signup):
    if data.username in TAKEN:
        raise HTTPException(status_code=409, detail="Username is taken")
    TAKEN.add(data.username)
    return {"username": data.username, "email": data.email}
```

## Checks
```python
GOOD = {"username": "grace_h", "email": "grace@example.com", "password": "c0bolRocks", "confirm_password": "c0bolRocks"}


def body(**changes):
    return {**GOOD, **changes}


def bad_fields(r):
    return [tuple(e.get("loc", [])) for e in r.json().get("detail", [])] if r.status_code == 422 else []


async def test_ok(c):
    """A valid signup is 201 with the username and email only"""
    r = await c.post("/signup", json=body(age=36))
    assert r.status_code == 201, f"Expected 201, got {r.status_code}: {r.text[:200]}"
    assert r.json() == {"username": "grace_h", "email": "grace@example.com"}, f"Got {r.json()}"


async def test_transforms(c):
    """Username and email are trimmed and lowercased"""
    r = await c.post("/signup", json=body(username="  Linus_T ", email=" Linus@Example.COM "))
    assert r.status_code == 201, f"Messy but valid input should be accepted, got {r.status_code}: {r.text[:200]}"
    assert r.json() == {"username": "linus_t", "email": "linus@example.com"}, f"Expected cleaned values, got {r.json()}"


async def test_username(c):
    """Bad usernames are 422 on the username field"""
    for name in ("ab", "x" * 21, "has space", "dash-ed", "émile"):
        r = await c.post("/signup", json=body(username=name))
        assert r.status_code == 422, f"username {name!r} should be rejected, got {r.status_code}"
        assert ("body", "username") in bad_fields(r), f"The error for {name!r} should point at ('body', 'username'), got {bad_fields(r)}"


async def test_email(c):
    """Bad emails are 422 on the email field"""
    for email in ("nope", "a@b", "two@@example.com", "spaces in@example.com"):
        r = await c.post("/signup", json=body(email=email))
        assert r.status_code == 422 and ("body", "email") in bad_fields(r), f"email {email!r} should be a 422 on email, got {r.status_code} {bad_fields(r)}"


async def test_password(c):
    """Weak passwords and mismatches are rejected"""
    for pw in ("short1", "lettersonly", "12345678"):
        r = await c.post("/signup", json=body(password=pw, confirm_password=pw))
        assert r.status_code == 422 and ("body", "password") in bad_fields(r), f"password {pw!r} should be a 422 on password, got {r.status_code} {bad_fields(r)}"
    r = await c.post("/signup", json=body(confirm_password="c0bolRockz"))
    assert r.status_code == 422, f"Different passwords should be 422, got {r.status_code}"


async def test_age(c):
    """Age is optional, 13 to 120"""
    for age in (12, 121, "old"):
        r = await c.post("/signup", json=body(age=age))
        assert r.status_code == 422 and ("body", "age") in bad_fields(r), f"age {age!r} should be a 422 on age, got {r.status_code}"
    r = await c.post("/signup", json=body(username="teen", age=13))
    assert r.status_code == 201, f"age 13 is allowed, got {r.status_code}"


async def test_taken(c):
    """A taken username is 409, even with different case and spaces"""
    r = await c.post("/signup", json=body(username=" ADA "))
    assert r.status_code == 409, f"' ADA ' clashes with the existing 'ada', expected 409, got {r.status_code}"
    await c.post("/signup", json=body(username="newbie"))
    r = await c.post("/signup", json=body(username="NewBie"))
    assert r.status_code == 409, f"Signing up twice as newbie should be 409, got {r.status_code}"
```

## Try
```http
POST /signup
Content-Type: application/json

{"username": "  Grace_H ", "email": "GRACE@example.com", "password": "c0bolRocks", "confirm_password": "c0bolRocks"}
```

```http
POST /signup
Content-Type: application/json

{"username": "x", "email": "nope", "password": "short", "confirm_password": "other"}
```

## Takeaway
Normalize **before** you validate and before you compare: otherwise `Ada` and `ada` become two accounts. Validation in the model means every endpoint that accepts a `Signup` gets the same rules for free, and the client gets every problem in one `422`, not one at a time.
