---
id: stateless-sessions
lesson: 22
title: Stateless servers, shared sessions
level: medium
kind: api
mins: 20
summary: Move sessions out of process memory so any server behind the load balancer can serve any user.
---
To scale horizontally you run several copies of your app behind a load balancer. Any request can land on any copy. If a session lives in one process's memory, the user is logged in on server A and a stranger to server B.

`create_app(store)` builds one server. The `store` stands in for Redis: it's **shared** by every server. The starter keeps sessions in a dict inside `create_app`, so each server has its own. Fix it:

- `POST /login` with `{"username": ...}` creates a random token, saves it in the store as `session:<token>` → username, with `ttl=SESSION_TTL`, and sets the `session` cookie (HttpOnly).
- `GET /me` reads the cookie and looks it up in the store: `200 {"username": ...}`, or `401`.
- `POST /logout` deletes the session from the store, so it's gone on **every** server.
- Keep no session state inside the app.

## Hints
- Replace the `sessions` dict with `store.get`, `store.set` and `store.delete`.
- `request.cookies.get("session")` reads the cookie; `response.set_cookie(...)` writes it.
- Prefixing keys (`session:`) keeps them apart from other data in the same Redis.

## Starter
```python
import secrets

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel

SESSION_TTL = 3600


class MemoryStore:
    """Stands in for Redis: one instance is shared by every server."""

    def __init__(self):
        self.data: dict[str, str] = {}
        self.ttls: dict[str, int | None] = {}

    def get(self, key):
        return self.data.get(key)

    def set(self, key, value, ttl=None):
        self.data[key] = value
        self.ttls[key] = ttl

    def delete(self, key):
        self.data.pop(key, None)
        self.ttls.pop(key, None)


class Login(BaseModel):
    username: str


def create_app(store: MemoryStore) -> FastAPI:
    app = FastAPI()
    sessions: dict[str, str] = {}  # lives in this process only

    @app.post("/login")
    def login(data: Login, response: Response):
        token = secrets.token_urlsafe(24)
        sessions[token] = data.username
        response.set_cookie("session", token, httponly=True)
        return {"ok": True}

    @app.get("/me")
    def me(request: Request):
        username = sessions.get(request.cookies.get("session", ""))
        if username is None:
            raise HTTPException(status_code=401, detail="Not logged in")
        return {"username": username}

    @app.post("/logout")
    def logout(request: Request):
        sessions.pop(request.cookies.get("session", ""), None)
        return {"ok": True}

    return app


app = create_app(MemoryStore())  # for the Request tab
```

## Solution
```python
import secrets

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel

SESSION_TTL = 3600


class MemoryStore:
    """Stands in for Redis: one instance is shared by every server."""

    def __init__(self):
        self.data: dict[str, str] = {}
        self.ttls: dict[str, int | None] = {}

    def get(self, key):
        return self.data.get(key)

    def set(self, key, value, ttl=None):
        self.data[key] = value
        self.ttls[key] = ttl

    def delete(self, key):
        self.data.pop(key, None)
        self.ttls.pop(key, None)


class Login(BaseModel):
    username: str


def create_app(store: MemoryStore) -> FastAPI:
    app = FastAPI()

    @app.post("/login")
    def login(data: Login, response: Response):
        token = secrets.token_urlsafe(24)
        store.set(f"session:{token}", data.username, ttl=SESSION_TTL)
        response.set_cookie("session", token, httponly=True)
        return {"ok": True}

    @app.get("/me")
    def me(request: Request):
        token = request.cookies.get("session")
        username = store.get(f"session:{token}") if token else None
        if username is None:
            raise HTTPException(status_code=401, detail="Not logged in")
        return {"username": username}

    @app.post("/logout")
    def logout(request: Request):
        token = request.cookies.get("session")
        if token:
            store.delete(f"session:{token}")
        return {"ok": True}

    return app


app = create_app(MemoryStore())  # for the Request tab
```

## Checks
```python
import re


async def login(app, username):
    async with client_for(app) as c:
        r = await c.post("/login", json={"username": username})
    assert r.status_code == 200, f"POST /login returned {r.status_code}"
    raw = r.headers.get("set-cookie", "")
    match = re.search(r"session=([^;]+)", raw)
    assert match, f"POST /login should set a session cookie, got {raw!r}"
    assert "httponly" in raw.lower(), "Make the session cookie HttpOnly"
    return match.group(1)


async def me(app, token):
    async with client_for(app) as c:
        return await c.get("/me", headers={"Cookie": f"session={token}"})


async def test_same_server(m):
    """Login and /me work on one server"""
    a = m.create_app(m.MemoryStore())
    token = await login(a, "ada")
    r = await me(a, token)
    assert r.status_code == 200 and r.json() == {"username": "ada"}, f"Got {r.status_code} {r.text}"


async def test_any_server(m):
    """A session made on server A works on server B"""
    store = m.MemoryStore()
    a, b = m.create_app(store), m.create_app(store)
    token = await login(a, "grace")
    r = await me(b, token)
    assert r.status_code == 200, f"Server B doesn't know a session created on server A (got {r.status_code}). Keep sessions in the shared store."
    assert r.json() == {"username": "grace"}


async def test_logout_everywhere(m):
    """Logging out on one server logs out everywhere"""
    store = m.MemoryStore()
    a, b = m.create_app(store), m.create_app(store)
    token = await login(a, "linus")
    async with client_for(b) as c:
        await c.post("/logout", headers={"Cookie": f"session={token}"})
    r = await me(a, token)
    assert r.status_code == 401, f"After logout on B, server A should reject the session, got {r.status_code}"


async def test_store_format(m):
    """Sessions are stored as session:<token> with a TTL"""
    store = m.MemoryStore()
    token = await login(m.create_app(store), "ken")
    assert store.get(f"session:{token}") == "ken", f"Expected store key 'session:{token}' -> 'ken', store has {list(store.data)}"
    assert store.ttls.get(f"session:{token}") == m.SESSION_TTL, "Store the session with ttl=SESSION_TTL so it expires"


async def test_no_local_state(m):
    """Servers keep nothing locally"""
    a = m.create_app(m.MemoryStore())
    token = await login(a, "barbara")
    stranger = m.create_app(m.MemoryStore())
    assert (await me(stranger, token)).status_code == 401, "A server with a different store must not know the session"
    r = await me(a, "made-up-token")
    assert r.status_code == 401
    async with client_for(a) as c:
        assert (await c.get("/me")).status_code == 401, "No cookie is 401"
```

## Try
```http
POST /login
Content-Type: application/json

{"username": "ada"}
```

## Takeaway
"Stateless" doesn't mean no state: it means the state lives in a shared service (Redis, a database) instead of the web process. Then you can add servers, kill them and replace them freely, which is what autoscaling and rolling deploys need.
