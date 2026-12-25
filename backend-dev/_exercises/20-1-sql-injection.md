---
id: sql-injection
lesson: 20
title: Fix the SQL injection
level: medium
kind: py
mins: 20
summary: Parameterize values, escape LIKE wildcards, and allow-list what can't be parameterized.
---
`search_users` builds SQL with f-strings. Anyone who controls `q` controls your database: `' OR '1'='1` dumps every user, and worse is possible. Fix it in three steps:

1. **Values** go in as parameters (`?`), never pasted into the SQL string.
2. **LIKE wildcards**: in a `LIKE` pattern, `%` and `_` are special. A user searching for `100%` means the literal text, so escape `\`, `%` and `_` and add `ESCAPE '\'`.
3. **Identifiers** (column names in `ORDER BY`) can't be parameters. Allow-list them: `sort` may be `name`, `-name`, `created` or `-created`; anything else raises `ValueError`.

`search_users(conn, q, sort="name")` returns matching names (case-insensitive substring match on `name`), in order.

## Hints
- `conn.execute("... WHERE name LIKE ? ESCAPE '\\'", (pattern,))`.
- Escape the backslash **first**, then `%` and `_`.
- Map allowed sort keys to SQL fragments in a dict: `{"name": "name ASC", "-name": "name DESC", ...}`. Only text from your dict reaches the query.

## Starter
```python
import sqlite3


def setup(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, created TEXT NOT NULL, is_admin INTEGER NOT NULL DEFAULT 0);
        INSERT INTO users (name, created, is_admin) VALUES
            ('Ada Lovelace', '2024-01-05', 1),
            ('Alan Turing', '2024-02-11', 0),
            ('Grace Hopper', '2024-03-02', 0),
            ('100% Coverage Bot', '2024-04-20', 0),
            ('snake_case_fan', '2024-05-01', 0);
    """)


def search_users(conn: sqlite3.Connection, q: str, sort: str = "name") -> list[str]:
    direction = "DESC" if sort.startswith("-") else "ASC"
    column = sort.lstrip("-")
    sql = f"SELECT name FROM users WHERE name LIKE '%{q}%' ORDER BY {column} {direction}"
    return [row[0] for row in conn.execute(sql)]
```

## Solution
```python
import sqlite3


def setup(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, created TEXT NOT NULL, is_admin INTEGER NOT NULL DEFAULT 0);
        INSERT INTO users (name, created, is_admin) VALUES
            ('Ada Lovelace', '2024-01-05', 1),
            ('Alan Turing', '2024-02-11', 0),
            ('Grace Hopper', '2024-03-02', 0),
            ('100% Coverage Bot', '2024-04-20', 0),
            ('snake_case_fan', '2024-05-01', 0);
    """)


SORTS = {
    "name": "name ASC",
    "-name": "name DESC",
    "created": "created ASC",
    "-created": "created DESC",
}


def escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def search_users(conn: sqlite3.Connection, q: str, sort: str = "name") -> list[str]:
    order = SORTS.get(sort)
    if order is None:
        raise ValueError(f"Can't sort by {sort!r}")
    pattern = f"%{escape_like(q)}%"
    sql = f"SELECT name FROM users WHERE name LIKE ? ESCAPE '\\' ORDER BY {order}, id"
    return [row[0] for row in conn.execute(sql, (pattern,))]
```

## Checks
```python
import sqlite3


def db(m):
    conn = sqlite3.connect(":memory:")
    m.setup(conn)
    return conn


def test_search(m):
    """Normal searches still work, case-insensitively"""
    conn = db(m)
    got = m.search_users(conn, "er")
    assert got == ["100% Coverage Bot", "Grace Hopper"], f"'er' should match 100% Coverage Bot and Grace Hopper, sorted by name, got {got}"
    assert m.search_users(conn, "LOVE") == ["Ada Lovelace"], "Search ignores case"
    assert m.search_users(conn, "") == sorted(m.search_users(conn, "")), "Empty search returns everyone, sorted by name"


def test_injection_values(m):
    """Quotes in q are data, not SQL"""
    conn = db(m)
    for evil in ("' OR '1'='1", "x' UNION SELECT name FROM users --", "'; DROP TABLE users; --"):
        try:
            got = m.search_users(conn, evil)
        except sqlite3.Error as exc:
            raise AssertionError(f"q={evil!r} broke the SQL ({exc}): it's still being pasted into the query")
        assert got == [], f"q={evil!r} should match nobody, got {got}"
    assert conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 5, "The users table was damaged"


def test_like_wildcards(m):
    """% and _ are matched literally"""
    conn = db(m)
    assert m.search_users(conn, "%") == ["100% Coverage Bot"], f"Searching '%' should only find the name containing %, got {m.search_users(conn, '%')}"
    assert m.search_users(conn, "_") == ["snake_case_fan"], f"Searching '_' should only find the name containing _, got {m.search_users(conn, '_')}"
    assert m.search_users(conn, "a_a") == [], "'_' must not match any single character"
    assert m.search_users(conn, "\\") == [], "A backslash is just a character"


def test_sort(m):
    """Allowed sort keys work"""
    conn = db(m)
    assert m.search_users(conn, "", "-created")[0] == "snake_case_fan", "-created: newest first"
    assert m.search_users(conn, "", "created")[0] == "Ada Lovelace", "created: oldest first"
    assert m.search_users(conn, "", "-name")[0] == "snake_case_fan", "-name: Z to A (lowercase sorts last)"


def test_sort_allowlist(m):
    """Anything else in sort raises ValueError"""
    conn = db(m)
    for evil in ("is_admin", "name; DROP TABLE users", "(SELECT 1)", "id", "-is_admin"):
        raises(ValueError, m.search_users, conn, "", evil)
    assert conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 5
```

## Takeaway
Parameterization fixes values; allow-lists fix identifiers. Together they cover every query. ORMs and query builders parameterize for you, but raw `ORDER BY` and `LIKE` patterns sneak back in through "just this one" search endpoint, which is exactly where attackers look.
