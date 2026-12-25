---
id: routes-routers
lesson: 06
title: Routes, parameters and routers
level: medium
kind: api
mins: 15
summary: Static, dynamic, query and nested routes under a versioned prefix, in the right order.
---
Routing turns **method + path** into a handler. This exercise uses every kind of route from the lesson, grouped under a versioned prefix with an `APIRouter`.

All routes live under `/api/v1`:

- `GET /api/v1/users` lists users. Optional query parameters: `role` filters by role, `limit` caps the count (default `10`, between `1` and `50`, otherwise `422`).
- `GET /api/v1/users/me` returns the current user (always user `1` here).
- `GET /api/v1/users/{user_id}` returns one user. `404` if there's no such user, `422` if the id isn't a number.
- `GET /api/v1/users/{user_id}/posts` returns that user's posts. `404` if the user doesn't exist.

The starter has a bug that the lesson warned about: look at the order of the routes.

## Hints
- Routes are matched **in the order they're registered**. `/users/{user_id}` registered first swallows `/users/me` and fails to parse `"me"` as an int.
- `limit: int = Query(default=10, ge=1, le=50)` validates and documents the parameter at once.
- `role: str | None = None` makes a query parameter optional.

## Starter
```python
from fastapi import APIRouter, FastAPI, HTTPException, Query

app = FastAPI()
router = APIRouter(prefix="/api/v1")

USERS = {
    1: {"id": 1, "name": "Ada", "role": "admin"},
    2: {"id": 2, "name": "Linus", "role": "member"},
    3: {"id": 3, "name": "Grace", "role": "admin"},
    4: {"id": 4, "name": "Ken", "role": "member"},
}
POSTS = [
    {"id": 10, "user_id": 1, "title": "Notes on the engine"},
    {"id": 11, "user_id": 1, "title": "Loops"},
    {"id": 12, "user_id": 2, "title": "Just a hobby"},
]


@router.get("/users")
def list_users():
    return list(USERS.values())


@router.get("/users/{user_id}")
def get_user(user_id: int):
    return USERS[user_id]


@router.get("/users/me")
def me():
    return USERS[1]


app.include_router(router)
```

## Solution
```python
from fastapi import APIRouter, FastAPI, HTTPException, Query

app = FastAPI()
router = APIRouter(prefix="/api/v1")

USERS = {
    1: {"id": 1, "name": "Ada", "role": "admin"},
    2: {"id": 2, "name": "Linus", "role": "member"},
    3: {"id": 3, "name": "Grace", "role": "admin"},
    4: {"id": 4, "name": "Ken", "role": "member"},
}
POSTS = [
    {"id": 10, "user_id": 1, "title": "Notes on the engine"},
    {"id": 11, "user_id": 1, "title": "Loops"},
    {"id": 12, "user_id": 2, "title": "Just a hobby"},
]


def find_user(user_id: int):
    user = USERS.get(user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.get("/users")
def list_users(role: str | None = None, limit: int = Query(default=10, ge=1, le=50)):
    users = [u for u in USERS.values() if role is None or u["role"] == role]
    return users[:limit]


@router.get("/users/me")  # static before dynamic
def me():
    return USERS[1]


@router.get("/users/{user_id}")
def get_user(user_id: int):
    return find_user(user_id)


@router.get("/users/{user_id}/posts")
def user_posts(user_id: int):
    find_user(user_id)
    return [p for p in POSTS if p["user_id"] == user_id]


app.include_router(router)
```

## Checks
```python
async def test_list(c):
    """GET /api/v1/users lists users and filters by role"""
    r = await c.get("/api/v1/users")
    assert r.status_code == 200, f"GET /api/v1/users returned {r.status_code}"
    assert len(r.json()) == 4, f"Expected 4 users, got {len(r.json())}"
    r = await c.get("/api/v1/users", params={"role": "admin"})
    names = sorted(u["name"] for u in r.json())
    assert names == ["Ada", "Grace"], f"?role=admin should return Ada and Grace, got {names}"


async def test_limit(c):
    """limit caps the list and must be between 1 and 50"""
    r = await c.get("/api/v1/users", params={"limit": 2})
    assert len(r.json()) == 2, f"?limit=2 should return 2 users, got {len(r.json())}"
    for bad in (0, 51):
        r = await c.get("/api/v1/users", params={"limit": bad})
        assert r.status_code == 422, f"?limit={bad} should be 422, got {r.status_code}"


async def test_me(c):
    """/users/me returns user 1 (static route before the dynamic one)"""
    r = await c.get("/api/v1/users/me")
    assert r.status_code == 200, f"GET /api/v1/users/me returned {r.status_code}. Is /users/{{user_id}} catching it first?"
    assert r.json()["name"] == "Ada", f"Expected Ada, got {r.json()}"


async def test_one(c):
    """/users/{id} returns one user, 404 if missing, 422 if not a number"""
    r = await c.get("/api/v1/users/2")
    assert r.status_code == 200 and r.json()["name"] == "Linus", f"GET /api/v1/users/2 should return Linus, got {r.status_code} {r.text}"
    r = await c.get("/api/v1/users/99")
    assert r.status_code == 404, f"GET /api/v1/users/99 should be 404, got {r.status_code}"
    r = await c.get("/api/v1/users/abc")
    assert r.status_code == 422, f"GET /api/v1/users/abc should be 422, got {r.status_code}"


async def test_posts(c):
    """/users/{id}/posts returns that user's posts, 404 for unknown users"""
    r = await c.get("/api/v1/users/1/posts")
    assert r.status_code == 200, f"GET /api/v1/users/1/posts returned {r.status_code}"
    assert [p["id"] for p in r.json()] == [10, 11], f"User 1 has posts 10 and 11, got {r.json()}"
    r = await c.get("/api/v1/users/99/posts")
    assert r.status_code == 404, f"Posts of an unknown user should be 404, got {r.status_code}"


async def test_prefix(c):
    """Nothing is served outside /api/v1"""
    r = await c.get("/users")
    assert r.status_code == 404, f"GET /users (without the prefix) should be 404, got {r.status_code}"
```

## Try
```http
GET /api/v1/users?role=admin&limit=5
```

```http
GET /api/v1/users/me
```

```http
GET /api/v1/users/1/posts
```

## Takeaway
Route order bites in every framework that matches top to bottom (Express, Flask, FastAPI). Grouping under a prefix is how real APIs version themselves: `/api/v2` can live next to `/api/v1` while old clients migrate.
