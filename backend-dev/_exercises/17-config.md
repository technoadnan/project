---
id: config-loading
lesson: 17
title: Fail fast on bad configuration
level: medium
kind: py
mins: 20
summary: Parse settings from the environment, report every problem at once, and never print a secret.
---
A typo in an environment variable should stop the app **at startup**, with a message that lists everything wrong, not crash at 3 a.m. on the first request that reads it.

Write `load_settings(env)` where `env` is a dict like `os.environ`:

| variable | rule | default |
|---|---|---|
| `APP_ENV` | `development`, `staging` or `production` | `development` |
| `DATABASE_URL` | required | |
| `SECRET_KEY` | required, at least 32 characters | |
| `PORT` | whole number, 1–65535 | `8000` |
| `DEBUG` | `true/false`, `1/0`, `yes/no`, any case | `false` |
| `ALLOWED_HOSTS` | comma-separated, trimmed, empties dropped | `localhost` |

Plus two production rules: `DEBUG` must be off, and `ALLOWED_HOSTS` can't contain `*`.

- Return a `Settings` with typed values (`port` an `int`, `debug` a `bool`, `allowed_hosts` a tuple).
- If anything is wrong, raise **one** `ConfigError` whose `problems` lists **every** issue, each mentioning the variable's name.
- `secret_key` and `database_url` are secrets: they must not appear in `repr(settings)`, and `safe_dict()` shows them as `"***"`.

## Hints
- Collect messages in a `problems` list as you go instead of raising at the first one. Raise at the end if the list isn't empty.
- `dataclasses.field(repr=False)` hides a field from `repr`.
- `dataclasses.asdict(self)` is a good start for `safe_dict`.

## Starter
```python
from dataclasses import asdict, dataclass, field


class ConfigError(Exception):
    def __init__(self, problems: list[str]):
        self.problems = problems
        super().__init__("Invalid configuration:\n" + "\n".join(f"  - {p}" for p in problems))


@dataclass(frozen=True)
class Settings:
    env: str
    database_url: str
    secret_key: str
    port: int
    debug: bool
    allowed_hosts: tuple[str, ...]

    def safe_dict(self) -> dict:
        return asdict(self)


def load_settings(env: dict[str, str]) -> Settings:
    return Settings(
        env=env.get("APP_ENV", "development"),
        database_url=env["DATABASE_URL"],
        secret_key=env["SECRET_KEY"],
        port=int(env.get("PORT", 8000)),
        debug=bool(env.get("DEBUG", False)),
        allowed_hosts=tuple(env.get("ALLOWED_HOSTS", "localhost").split(",")),
    )
```

## Solution
```python
from dataclasses import asdict, dataclass, field


class ConfigError(Exception):
    def __init__(self, problems: list[str]):
        self.problems = problems
        super().__init__("Invalid configuration:\n" + "\n".join(f"  - {p}" for p in problems))


@dataclass(frozen=True)
class Settings:
    env: str
    database_url: str = field(repr=False)
    secret_key: str = field(repr=False)
    port: int
    debug: bool
    allowed_hosts: tuple[str, ...]

    def safe_dict(self) -> dict:
        return {**asdict(self), "database_url": "***", "secret_key": "***"}


TRUE, FALSE = {"true", "1", "yes"}, {"false", "0", "no"}


def load_settings(env: dict[str, str]) -> Settings:
    problems = []

    app_env = env.get("APP_ENV", "development")
    if app_env not in ("development", "staging", "production"):
        problems.append(f"APP_ENV must be development, staging or production, got {app_env!r}")

    database_url = env.get("DATABASE_URL", "")
    if not database_url:
        problems.append("DATABASE_URL is required")

    secret_key = env.get("SECRET_KEY", "")
    if len(secret_key) < 32:
        problems.append("SECRET_KEY is required and must be at least 32 characters")

    port = 8000
    raw_port = env.get("PORT", "8000")
    try:
        port = int(raw_port)
        if not 1 <= port <= 65535:
            raise ValueError
    except ValueError:
        problems.append(f"PORT must be a whole number from 1 to 65535, got {raw_port!r}")

    debug = False
    raw_debug = env.get("DEBUG", "false").strip().lower()
    if raw_debug in TRUE:
        debug = True
    elif raw_debug not in FALSE:
        problems.append(f"DEBUG must be true or false, got {env.get('DEBUG')!r}")

    hosts = tuple(h.strip() for h in env.get("ALLOWED_HOSTS", "localhost").split(",") if h.strip())

    if app_env == "production":
        if debug:
            problems.append("DEBUG must be off in production")
        if "*" in hosts:
            problems.append("ALLOWED_HOSTS can't contain * in production")

    if problems:
        raise ConfigError(problems)
    return Settings(app_env, database_url, secret_key, port, debug, hosts)
```

## Checks
```python
SECRET = "k" * 40
DB = "postgres://app:hunter2@db.internal/app"
GOOD = {"DATABASE_URL": DB, "SECRET_KEY": SECRET}


def problems_for(m, env):
    try:
        m.load_settings(env)
    except m.ConfigError as exc:
        return exc.problems
    raise AssertionError(f"load_settings({env}) should raise ConfigError")


def test_defaults(m):
    """Minimal config gets typed defaults"""
    s = m.load_settings(GOOD)
    assert (s.env, s.port, s.debug, s.allowed_hosts) == ("development", 8000, False, ("localhost",)), f"Got env={s.env!r} port={s.port!r} debug={s.debug!r} hosts={s.allowed_hosts!r}"


def test_parsing(m):
    """Values are parsed into real types"""
    s = m.load_settings({**GOOD, "APP_ENV": "staging", "PORT": "9090", "DEBUG": "YES", "ALLOWED_HOSTS": " api.example.com, ,admin.example.com "})
    assert s.port == 9090 and isinstance(s.port, int), f"PORT should be the int 9090, got {s.port!r}"
    assert s.debug is True, f"DEBUG=YES should be True, got {s.debug!r}"
    assert s.allowed_hosts == ("api.example.com", "admin.example.com"), f"Got {s.allowed_hosts!r}"
    for value, expected in (("0", False), ("False", False), ("1", True), ("true", True), ("no", False)):
        assert m.load_settings({**GOOD, "DEBUG": value}).debug is expected, f"DEBUG={value!r} should be {expected}"


def test_all_problems(m):
    """Every problem is reported at once"""
    problems = problems_for(m, {"APP_ENV": "prod", "PORT": "eighty", "DEBUG": "maybe", "SECRET_KEY": "short"})
    text = "\n".join(problems)
    for name in ("APP_ENV", "DATABASE_URL", "SECRET_KEY", "PORT", "DEBUG"):
        assert name in text, f"Missing a problem about {name}. Got:\n{text}"
    assert len(problems) == 5, f"Expected 5 separate problems, got {len(problems)}:\n{text}"


def test_ranges(m):
    """PORT must be 1-65535"""
    for port in ("0", "65536", "-1", "80.5"):
        assert any("PORT" in p for p in problems_for(m, {**GOOD, "PORT": port})), f"PORT={port} should be rejected"


def test_production(m):
    """Production forbids DEBUG and wildcard hosts"""
    text = "\n".join(problems_for(m, {**GOOD, "APP_ENV": "production", "DEBUG": "true", "ALLOWED_HOSTS": "*"}))
    assert "DEBUG" in text and "ALLOWED_HOSTS" in text, f"Production with DEBUG and * should report both. Got:\n{text}"
    assert m.load_settings({**GOOD, "APP_ENV": "development", "ALLOWED_HOSTS": "*", "DEBUG": "1"}).debug, "Those are fine outside production"


def test_secrets_hidden(m):
    """Secrets never show up in repr or safe_dict"""
    s = m.load_settings(GOOD)
    text = repr(s) + str(s)
    assert SECRET not in text and "hunter2" not in text, f"repr(settings) leaks a secret: {text}"
    safe = s.safe_dict()
    assert safe["secret_key"] == "***" and safe["database_url"] == "***", f"safe_dict should mask secrets, got {safe}"
    assert safe["port"] == 8000 and safe["env"] == "development", "safe_dict keeps the other values"
    assert s.secret_key == SECRET, "The real value is still available to code that needs it"
```

## Takeaway
This is the twelve-factor rule (lesson 28) in practice: config lives in the environment, and the app validates it once, at the door. Libraries like `pydantic-settings` do the parsing for you; the "collect every problem" and "mask secrets in logs" parts are still yours to get right.
