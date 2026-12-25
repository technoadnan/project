---
id: bearer-roles
lesson: 08
title: Protect routes with tokens and roles
level: medium
kind: api
mins: 25
summary: Log in, send a Bearer token, and gate an admin action with dependencies. 401 vs 403 done right.
---
Authentication answers **who are you?** and authorization answers **what may you do?** In FastAPI both live in **dependencies** that run before your handler.

Build:

- `POST /login` with `{"username": ..., "password": ...}` returns `{"access_token": <random token>, "token_type": "bearer"}`. Store the token in `SESSIONS`. Wrong username **or** wrong password: `401` with the same message for both.
- `GET /me` returns `{"username", "name", "role"}` for the token in `Authorization: Bearer <token>`. Missing or unknown token: `401` with a `WWW-Authenticate: Bearer` header.
- `DELETE /users/{username}`: admins only. A member gets `403`, an unknown user `404`, success `204`.

(Passwords are plain text here to keep the focus on tokens. The previous exercise shows how to store them for real.)

## Hints
- Write `def current_user(authorization: str | None = Header(default=None))` that parses `"Bearer <token>"` and raises `HTTPException(401, ..., headers={"WWW-Authenticate": "Bearer"})` when anything is off.
- Then `def admin(user = Depends(current_user))` raises `403` unless `user["role"] == "admin"`.
- `secrets.token_urlsafe(32)` makes an unguessable token.
- 401 means "I don't know who you are"; 403 means "I know, and the answer is no".

## Starter
```python
import secrets

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from pydantic import BaseModel

app = FastAPI()

USERS = {
    "ada": {"password": "lovelace", "name": "Ada Lovelace", "role": "admin"},
    "bob": {"password": "builder", "name": "Bob", "role": "member"},
}
SESSIONS: dict[str, str] = {}  # token -> username


class Login(BaseModel):
    username: str
    password: str


@app.post("/login")
def login(data: Login):
    # TODO: check the password, create a token, remember it in SESSIONS
    return {"access_token": "", "token_type": "bearer"}


@app.get("/me")
def me():
    # TODO: read the Bearer token and return that user
    return {"username": "bob", "name": "Bob", "role": "member"}


@app.delete("/users/{username}", status_code=204)
def delete_user(username: str):
    USERS.pop(username, None)
    return Response(status_code=204)
```

## Solution
```python
import secrets

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from pydantic import BaseModel

app = FastAPI()

USERS = {
    "ada": {"password": "lovelace", "name": "Ada Lovelace", "role": "admin"},
    "bob": {"password": "builder", "name": "Bob", "role": "member"},
}
SESSIONS: dict[str, str] = {}  # token -> username


class Login(BaseModel):
    username: str
    password: str


def unauthorized(detail="Not authenticated"):
    return HTTPException(status_code=401, detail=detail, headers={"WWW-Authenticate": "Bearer"})


def current_user(authorization: str | None = Header(default=None)):
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise unauthorized()
    username = SESSIONS.get(token)
    if username is None or username not in USERS:
        raise unauthorized("Invalid or expired token")
    return {"username": username, **USERS[username]}


def admin(user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admins only")
    return user


@app.post("/login")
def login(data: Login):
    user = USERS.get(data.username)
    if user is None or not secrets.compare_digest(user["password"], data.password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = secrets.token_urlsafe(32)
    SESSIONS[token] = data.username
    return {"access_token": token, "token_type": "bearer"}


@app.get("/me")
def me(user=Depends(current_user)):
    return {"username": user["username"], "name": user["name"], "role": user["role"]}


@app.delete("/users/{username}", status_code=204)
def delete_user(username: str, _=Depends(admin)):
    if username not in USERS:
        raise HTTPException(status_code=404, detail="User not found")
    del USERS[username]
    return Response(status_code=204)
```

## Checks
```python
async def login(c, username, password):
    r = await c.post("/login", json={"username": username, "password": password})
    return r


async def token_for(c, username, password):
    r = await login(c, username, password)
    assert r.status_code == 200, f"POST /login for {username} returned {r.status_code}: {r.text}"
    token = r.json().get("access_token")
    assert isinstance(token, str) and len(token) >= 20, f"access_token should be a long random string, got {token!r}"
    return token


async def test_login(c):
    """POST /login returns a fresh random bearer token"""
    a = await token_for(c, "ada", "lovelace")
    b = await token_for(c, "ada", "lovelace")
    assert a != b, "Each login should create a new token"
    r = await login(c, "ada", "lovelace")
    assert r.json().get("token_type") == "bearer", "token_type should be 'bearer'"


async def test_bad_login(c):
    """Wrong password and unknown user both get 401 with the same message"""
    wrong = await login(c, "ada", "nope")
    ghost = await login(c, "ghost", "lovelace")
    assert wrong.status_code == 401 and ghost.status_code == 401, f"Expected 401 and 401, got {wrong.status_code} and {ghost.status_code}"
    assert wrong.json() == ghost.json(), "Use the same message for both, or attackers learn which usernames exist"


async def test_me(c):
    """GET /me returns the token's user, without the password"""
    token = await token_for(c, "bob", "builder")
    r = await c.get("/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, f"GET /me with a valid token returned {r.status_code}"
    assert r.json() == {"username": "bob", "name": "Bob", "role": "member"}, f"Got {r.json()}"
    token = await token_for(c, "ada", "lovelace")
    r = await c.get("/me", headers={"Authorization": f"Bearer {token}"})
    assert r.json().get("username") == "ada", "GET /me must return the user the token belongs to"


async def test_401(c):
    """Missing, malformed or unknown tokens get 401 with WWW-Authenticate"""
    cases = [{}, {"Authorization": "Bearer not-a-real-token"}, {"Authorization": "Basic YWRhOmxvdmVsYWNl"}, {"Authorization": "Bearer"}]
    for headers in cases:
        r = await c.get("/me", headers=headers)
        assert r.status_code == 401, f"GET /me with {headers or 'no header'} should be 401, got {r.status_code}"
        assert r.headers.get("www-authenticate", "").lower().startswith("bearer"), "A 401 should include 'WWW-Authenticate: Bearer'"


async def test_403(c):
    """A member can't delete users: 403"""
    token = await token_for(c, "bob", "builder")
    r = await c.delete("/users/ada", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403, f"A member deleting a user should get 403, got {r.status_code}"
    r = await c.delete("/users/ada")
    assert r.status_code == 401, f"Deleting without a token should be 401, got {r.status_code}"


async def test_admin(c):
    """An admin deletes users (204), unknown users are 404"""
    token = await token_for(c, "ada", "lovelace")
    auth = {"Authorization": f"Bearer {token}"}
    r = await c.delete("/users/bob", headers=auth)
    assert r.status_code == 204, f"Admin deleting bob should be 204, got {r.status_code}"
    r = await login(c, "bob", "builder")
    assert r.status_code == 401, "bob was deleted, so bob can't log in any more"
    r = await c.delete("/users/nobody", headers=auth)
    assert r.status_code == 404, f"Deleting an unknown user should be 404, got {r.status_code}"
```

## Try
```http
POST /login
Content-Type: application/json

{"username": "ada", "password": "lovelace"}
```

```http
# Paste the access_token from the login response
GET /me
Authorization: Bearer paste-token-here
```

## Takeaway
Putting auth in dependencies means a handler can't forget it: the check is in the signature. The same `current_user` works with sessions, JWTs or API keys; only its body changes.
