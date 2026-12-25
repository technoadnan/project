---
id: response-shape
lesson: 07
title: Shape what goes out
level: medium
kind: api
mins: 15
summary: Use a response model to hide internal fields, rename to camelCase and format dates.
---
Your database row and your API response are **different things**. The row has a password hash and internal notes; the client gets a clean, stable shape. A response model is the serializer that enforces it.

Make `GET /users` and `GET /users/{id}` return exactly these fields, in camelCase:

```json
{"id": 1, "fullName": "Ada Lovelace", "email": "ada@example.com", "createdAt": "2024-03-01T09:30:00Z", "isActive": true}
```

- `password_hash` and `internal_notes` must **never** leave the server.
- `createdAt` is ISO 8601 with a timezone.
- Python code keeps using snake_case; only the JSON is camelCase.
- `GET /users/{id}` is `404` for unknown users.

## Hints
- Declare `class UserOut(BaseModel)` with the public fields only, then `@app.get(..., response_model=UserOut)`. FastAPI drops everything else.
- `model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)` gives every field a camelCase alias; FastAPI serializes by alias.
- A list endpoint uses `response_model=list[UserOut]`.

## Starter
```python
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

app = FastAPI()

USERS = {
    1: {"id": 1, "full_name": "Ada Lovelace", "email": "ada@example.com", "password_hash": "pbkdf2$...$x81", "internal_notes": "VIP, handle with care",
        "created_at": datetime(2024, 3, 1, 9, 30, tzinfo=timezone.utc), "is_active": True},
    2: {"id": 2, "full_name": "Alan Turing", "email": "alan@example.com", "password_hash": "pbkdf2$...$k20", "internal_notes": "",
        "created_at": datetime(2024, 5, 12, 17, 5, tzinfo=timezone.utc), "is_active": False},
}


@app.get("/users")
def list_users():
    return list(USERS.values())


@app.get("/users/{user_id}")
def get_user(user_id: int):
    if user_id not in USERS:
        raise HTTPException(status_code=404, detail="User not found")
    return USERS[user_id]
```

## Solution
```python
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

app = FastAPI()

USERS = {
    1: {"id": 1, "full_name": "Ada Lovelace", "email": "ada@example.com", "password_hash": "pbkdf2$...$x81", "internal_notes": "VIP, handle with care",
        "created_at": datetime(2024, 3, 1, 9, 30, tzinfo=timezone.utc), "is_active": True},
    2: {"id": 2, "full_name": "Alan Turing", "email": "alan@example.com", "password_hash": "pbkdf2$...$k20", "internal_notes": "",
        "created_at": datetime(2024, 5, 12, 17, 5, tzinfo=timezone.utc), "is_active": False},
}


class UserOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: int
    full_name: str
    email: str
    created_at: datetime
    is_active: bool


@app.get("/users", response_model=list[UserOut])
def list_users():
    return list(USERS.values())


@app.get("/users/{user_id}", response_model=UserOut)
def get_user(user_id: int):
    if user_id not in USERS:
        raise HTTPException(status_code=404, detail="User not found")
    return USERS[user_id]
```

## Checks
```python
from datetime import datetime

PUBLIC = {"id", "fullName", "email", "createdAt", "isActive"}


def walk(value):
    if isinstance(value, dict):
        for k, v in value.items():
            yield k
            yield from walk(v)
    elif isinstance(value, list):
        for v in value:
            yield from walk(v)


async def test_no_secrets(c):
    """password_hash and internal_notes never leave the server"""
    for path in ("/users", "/users/1"):
        r = await c.get(path)
        text = r.text
        for secret in ("password_hash", "passwordHash", "internal_notes", "internalNotes", "pbkdf2", "VIP"):
            assert secret not in text, f"GET {path} leaks {secret!r}"


async def test_shape(c):
    """GET /users/1 has exactly id, fullName, email, createdAt, isActive"""
    r = await c.get("/users/1")
    assert r.status_code == 200, f"GET /users/1 returned {r.status_code}"
    keys = set(r.json())
    assert keys == PUBLIC, f"Expected keys {sorted(PUBLIC)}, got {sorted(keys)}"
    assert r.json()["fullName"] == "Ada Lovelace" and r.json()["isActive"] is True


async def test_dates(c):
    """createdAt is ISO 8601 with a timezone"""
    raw = (await c.get("/users/1")).json().get("createdAt")
    assert isinstance(raw, str), f"createdAt should be a string, got {raw!r}"
    when = datetime.fromisoformat(raw)
    assert when.tzinfo is not None, f"createdAt should include a timezone (like Z or +00:00), got {raw!r}"
    assert (when.year, when.month, when.day, when.hour, when.minute) == (2024, 3, 1, 9, 30), f"Wrong date: {raw}"


async def test_list(c):
    """GET /users returns the same public shape for everyone"""
    r = await c.get("/users")
    items = r.json()
    assert isinstance(items, list) and len(items) == 2, f"Expected a list of 2 users, got {r.text[:120]}"
    for item in items:
        assert set(item) == PUBLIC, f"Every user should have keys {sorted(PUBLIC)}, got {sorted(item)}"


async def test_404(c):
    """Unknown users are 404"""
    r = await c.get("/users/42")
    assert r.status_code == 404, f"GET /users/42 should be 404, got {r.status_code}"
```

## Try
```http
GET /users
```

```http
GET /users/1
```

## Takeaway
Never return database rows directly. An explicit output model is an allow-list: a new column added next month (say, `two_factor_secret`) stays private by default instead of leaking by default.
