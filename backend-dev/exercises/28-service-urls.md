---
id: service-urls
lesson: 28
title: Backing services as URLs
level: medium
kind: py
mins: 20
summary: Parse DATABASE_URL and REDIS_URL into connection settings, with defaults, decoding and redaction.
---
Twelve-factor apps treat databases, caches and queues as **attached resources**: swap one for another by changing a URL in the environment, with no code change. That only works if your app reads those URLs properly.

Write `parse_service_url(url)` returning a dict with `scheme`, `user`, `password`, `host`, `port`, `database` and `options`:

- Supported schemes: `postgres` (also written `postgresql`, normalize it to `postgres`), `mysql`, `redis`, `amqp`. Anything else → `ValueError`. A missing host → `ValueError`.
- `user` and `password` are **percent-decoded** (`p%40ss` → `p@ss`), or `None` when absent.
- `port` is an `int`: the one in the URL, else the default (`5432`, `3306`, `6379`, `5672`).
- `database` is the path without its leading `/`, decoded, or `None` when empty, except Redis, where it defaults to `"0"`.
- `options` is the query string as a plain dict.

And `redact(url)`: the same URL with the password replaced by `***` (unchanged when there's no password). This is the form that goes in logs.

## Hints
- `urllib.parse.urlsplit(url)` gives you `.scheme`, `.username`, `.password`, `.hostname`, `.port`, `.path` and `.query`.
- `.username` and `.password` are still encoded: `unquote()` them.
- `dict(parse_qsl(query))` turns `a=1&b=2` into a dict.
- For `redact`, rebuild the netloc: everything after the last `@` is the host part.

## Starter
```python
from urllib.parse import parse_qsl, unquote, urlsplit, urlunsplit

DEFAULT_PORTS = {"postgres": 5432, "mysql": 3306, "redis": 6379, "amqp": 5672}


def parse_service_url(url: str) -> dict:
    scheme, rest = url.split("://")
    creds, hostpart = rest.split("@")
    user, password = creds.split(":")
    host, port_db = hostpart.split(":")
    port, database = port_db.split("/")
    return {"scheme": scheme, "user": user, "password": password, "host": host,
            "port": int(port), "database": database, "options": {}}


def redact(url: str) -> str:
    return url
```

## Solution
```python
from urllib.parse import parse_qsl, unquote, urlsplit, urlunsplit

DEFAULT_PORTS = {"postgres": 5432, "mysql": 3306, "redis": 6379, "amqp": 5672}
ALIASES = {"postgresql": "postgres"}


def parse_service_url(url: str) -> dict:
    parts = urlsplit(url)
    scheme = ALIASES.get(parts.scheme, parts.scheme)
    if scheme not in DEFAULT_PORTS:
        raise ValueError(f"Unsupported scheme: {parts.scheme!r}")
    if not parts.hostname:
        raise ValueError("The URL has no host")
    database = unquote(parts.path.lstrip("/")) or None
    if scheme == "redis" and database is None:
        database = "0"
    return {
        "scheme": scheme,
        "user": unquote(parts.username) if parts.username else None,
        "password": unquote(parts.password) if parts.password is not None else None,
        "host": parts.hostname,
        "port": parts.port or DEFAULT_PORTS[scheme],
        "database": database,
        "options": dict(parse_qsl(parts.query)),
    }


def redact(url: str) -> str:
    parts = urlsplit(url)
    if parts.password is None:
        return url
    userinfo, _, hostpart = parts.netloc.rpartition("@")
    user = userinfo.split(":", 1)[0]
    return urlunsplit(parts._replace(netloc=f"{user}:***@{hostpart}"))
```

## Checks
```python
def test_postgres(m):
    """A full Postgres URL"""
    got = m.parse_service_url("postgres://app:s3cret@db.internal:6543/shop?sslmode=require&connect_timeout=5")
    expected = {"scheme": "postgres", "user": "app", "password": "s3cret", "host": "db.internal", "port": 6543,
                "database": "shop", "options": {"sslmode": "require", "connect_timeout": "5"}}
    assert got == expected, f"Got {got}"


def test_defaults(m):
    """Default ports, aliases and missing parts"""
    got = m.parse_service_url("postgresql://db.internal/shop")
    assert (got["scheme"], got["port"], got["user"], got["password"], got["options"]) == ("postgres", 5432, None, None, {}), f"Got {got}"
    assert m.parse_service_url("mysql://root@mysql.local/")["database"] is None, "An empty path means no database"
    assert m.parse_service_url("amqp://guest:guest@mq/")["port"] == 5672


def test_redis(m):
    """Redis databases default to 0"""
    assert m.parse_service_url("redis://cache:6379")["database"] == "0", "redis://host with no path is database '0'"
    got = m.parse_service_url("redis://:token@cache.internal/3")
    assert (got["host"], got["port"], got["database"], got["password"], got["user"]) == ("cache.internal", 6379, "3", "token", None), f"Got {got}"


def test_decoding(m):
    """Credentials and database names are percent-decoded"""
    got = m.parse_service_url("postgres://app%2Bro:p%40ss%3Aword@db/my%20db")
    assert got["user"] == "app+ro" and got["password"] == "p@ss:word", f"Decode credentials: got user={got['user']!r} password={got['password']!r}"
    assert got["database"] == "my db"


def test_errors(m):
    """Unsupported schemes and missing hosts are rejected"""
    for bad in ("mongodb://db/app", "http://example.com", "postgres:///nohost", "not a url"):
        raises(ValueError, m.parse_service_url, bad)


def test_redact(m):
    """redact() hides only the password"""
    assert m.redact("postgres://app:s3cret@db.internal:5432/shop?sslmode=require") == "postgres://app:***@db.internal:5432/shop?sslmode=require"
    assert m.redact("redis://:token@cache/0") == "redis://:***@cache/0"
    assert m.redact("postgres://db.internal/shop") == "postgres://db.internal/shop", "No password: unchanged"
    assert "p%40ss" not in m.redact("postgres://app:p%40ss@db/x"), "Encoded passwords must be hidden too"
```

## Takeaway
One URL per service keeps config small and swappable: point `DATABASE_URL` at a local container in development, a managed database in production, and nothing else changes. Always log the redacted form: connection strings are the most commonly leaked secret in logs.
