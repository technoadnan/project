---
id: shared-state
lesson: 03
title: Why a server? Shared state and secrets
level: easy
kind: api
mins: 10
summary: Keep one counter for every client and use an API key the browser never sees.
---
A browser can do a lot, but two things need a server: **state shared by every user**, and **secrets** that must never be shipped to the client. This exercise has both.

1. A like counter that every client shares:
   - `POST /likes` adds one and returns `{"likes": <new total>}`.
   - `GET /likes` returns `{"likes": <total>}`.
2. A weather endpoint that uses a paid API key:
   - `GET /weather?city=Paris` returns `{"city": "Paris", "forecast": "Sunny in Paris"}` by calling `fetch_forecast(city, WEATHER_API_KEY)`.
   - The key must **never** appear in a response.
   - Without `city`, the API answers `422`.

## Hints
- A module-level variable lives as long as the server process, so every request sees the same value. Use `global likes` inside the function to change it.
- A function parameter that isn't part of the path, like `city: str`, becomes a required query parameter.

## Starter
```python
from fastapi import FastAPI

app = FastAPI()

WEATHER_API_KEY = "sk_live_7f3a9c"  # a secret: it must never reach the browser
likes = 0


def fetch_forecast(city: str, api_key: str) -> str:
    """Pretend call to a paid weather API. Only works with the right key."""
    if api_key != WEATHER_API_KEY:
        raise PermissionError("invalid API key")
    return f"Sunny in {city}"


@app.get("/likes")
def get_likes():
    return {"likes": 0}


# TODO: POST /likes and GET /weather
```

## Solution
```python
from fastapi import FastAPI

app = FastAPI()

WEATHER_API_KEY = "sk_live_7f3a9c"  # a secret: it must never reach the browser
likes = 0


def fetch_forecast(city: str, api_key: str) -> str:
    """Pretend call to a paid weather API. Only works with the right key."""
    if api_key != WEATHER_API_KEY:
        raise PermissionError("invalid API key")
    return f"Sunny in {city}"


@app.get("/likes")
def get_likes():
    return {"likes": likes}


@app.post("/likes")
def add_like():
    global likes
    likes += 1
    return {"likes": likes}


@app.get("/weather")
def weather(city: str):
    return {"city": city, "forecast": fetch_forecast(city, WEATHER_API_KEY)}
```

## Checks
```python
async def test_like(c):
    """POST /likes adds one and returns the new total"""
    r = await c.post("/likes")
    assert r.status_code == 200, f"POST /likes returned {r.status_code}"
    assert r.json() == {"likes": 1}, f"First like should return {{'likes': 1}}, got {r.json()}"
    r = await c.post("/likes")
    assert r.json() == {"likes": 2}, f"Second like should return {{'likes': 2}}, got {r.json()}"


async def test_shared(app):
    """Every client sees the same total"""
    async with client_for(app) as alice, client_for(app) as bob:
        await alice.post("/likes")
        await alice.post("/likes")
        await bob.post("/likes")
        r = await bob.get("/likes")
        assert r.json() == {"likes": 3}, f"After 3 likes from two clients GET /likes should be 3, got {r.json()}"


async def test_weather(c):
    """GET /weather?city=Paris returns the forecast"""
    r = await c.get("/weather", params={"city": "Paris"})
    assert r.status_code == 200, f"GET /weather?city=Paris returned {r.status_code}"
    assert r.json() == {"city": "Paris", "forecast": "Sunny in Paris"}, f"Got {r.json()}"


async def test_secret(c):
    """The API key never appears in a response"""
    for path in ("/weather?city=Lima", "/likes"):
        r = await c.get(path)
        blob = r.text + " ".join(f"{k}: {v}" for k, v in r.headers.items())
        assert "sk_live_7f3a9c" not in blob, f"GET {path} leaked the API key"


async def test_city_required(c):
    """GET /weather without a city is 422"""
    r = await c.get("/weather")
    assert r.status_code == 422, f"Expected 422 when city is missing, got {r.status_code}"
```

## Try
```http
POST /likes
```

```http
GET /weather?city=Paris
```

## Takeaway
The counter works because one process holds it for everyone. That's also its weakness: restart the process and it's gone, and a second server keeps its own copy. Later lessons move this state into a database or Redis for exactly that reason.
