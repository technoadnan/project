---
id: sql-schema
lesson: 12
title: Schema, constraints and safe queries
level: medium
kind: py
mins: 25
summary: Let the database enforce the rules: keys, uniqueness, checks and cascades, with parameterized SQL.
---
Your application code has bugs. Your database schema is the last line of defense: **constraints** reject bad data no matter which code path wrote it. This runs on SQLite (built into Python); the ideas carry over to Postgres unchanged.

Write `init_db(conn)` that creates:

- `users`: `id` integer primary key, `email` text, **not null and unique**, `name` text not null, `created_at` text defaulting to the current timestamp
- `posts`: `id` integer primary key, `user_id` **not null, referencing `users(id)`, deleted with its user** (`ON DELETE CASCADE`), `title` text not null and not empty, `status` text not null, default `'draft'`, only `'draft'` or `'published'`

SQLite needs foreign keys switched on per connection, so `init_db` must run `PRAGMA foreign_keys = ON`.

Then write the queries, always **parameterized** (`?` placeholders, never f-strings):

- `create_user(conn, email, name) -> int` returns the new id
- `create_post(conn, user_id, title, status="draft") -> int`
- `posts_by_user(conn, user_id) -> list[dict]` with `id`, `title`, `status`, oldest first

## Hints
- `CHECK (status IN ('draft', 'published'))` and `CHECK (length(title) > 0)` live right in the column definition.
- `cursor = conn.execute("INSERT ... VALUES (?, ?)", (email, name))`, then `cursor.lastrowid`.
- `conn.executescript(...)` runs several statements at once.
- Let constraint violations raise `sqlite3.IntegrityError`: the caller decides what to do.

## Starter
```python
import sqlite3


def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript("""
        CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, name TEXT);
        CREATE TABLE posts (id INTEGER PRIMARY KEY, user_id INTEGER, title TEXT, status TEXT);
    """)


def create_user(conn, email, name) -> int:
    cur = conn.execute(f"INSERT INTO users (email, name) VALUES ('{email}', '{name}')")
    return cur.lastrowid


def create_post(conn, user_id, title, status="draft") -> int:
    raise NotImplementedError


def posts_by_user(conn, user_id) -> list[dict]:
    raise NotImplementedError
```

## Solution
```python
import sqlite3


def init_db(conn: sqlite3.Connection) -> None:
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript("""
        CREATE TABLE users (
            id INTEGER PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE posts (
            id INTEGER PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title TEXT NOT NULL CHECK (length(title) > 0),
            status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published'))
        );
    """)


def create_user(conn, email, name) -> int:
    cur = conn.execute("INSERT INTO users (email, name) VALUES (?, ?)", (email, name))
    return cur.lastrowid


def create_post(conn, user_id, title, status="draft") -> int:
    cur = conn.execute("INSERT INTO posts (user_id, title, status) VALUES (?, ?, ?)", (user_id, title, status))
    return cur.lastrowid


def posts_by_user(conn, user_id) -> list[dict]:
    rows = conn.execute("SELECT id, title, status FROM posts WHERE user_id = ? ORDER BY id", (user_id,))
    return [{"id": r[0], "title": r[1], "status": r[2]} for r in rows]
```

## Checks
```python
import sqlite3


def db(m):
    conn = sqlite3.connect(":memory:")
    m.init_db(conn)
    return conn


def test_basic(m):
    """Users and posts round-trip"""
    conn = db(m)
    uid = m.create_user(conn, "ada@example.com", "Ada")
    assert isinstance(uid, int), f"create_user should return the new id, got {uid!r}"
    p1 = m.create_post(conn, uid, "Notes on the engine")
    p2 = m.create_post(conn, uid, "Loops", status="published")
    got = m.posts_by_user(conn, uid)
    assert got == [{"id": p1, "title": "Notes on the engine", "status": "draft"}, {"id": p2, "title": "Loops", "status": "published"}], f"Got {got}"
    created = conn.execute("SELECT created_at FROM users WHERE id = ?", (uid,)).fetchone()[0]
    assert created, "created_at should default to the current timestamp"


def test_parameterized(m):
    """Quotes in data are stored as data"""
    conn = db(m)
    try:
        uid = m.create_user(conn, "conan@example.com", "Conan O'Brien")
    except sqlite3.Error as exc:
        raise AssertionError(f"A name with a quote broke the query ({exc}). Use ? placeholders.")
    pid = m.create_post(conn, uid, "Robert'); DROP TABLE users;--")
    assert conn.execute("SELECT name FROM users").fetchone()[0] == "Conan O'Brien"
    assert m.posts_by_user(conn, uid)[0]["title"] == "Robert'); DROP TABLE users;--"


def test_not_null_unique(m):
    """Emails are required and unique"""
    conn = db(m)
    m.create_user(conn, "ada@example.com", "Ada")
    raises(sqlite3.IntegrityError, m.create_user, conn, "ada@example.com", "Ada again")
    raises(sqlite3.IntegrityError, m.create_user, conn, None, "No email")
    raises(sqlite3.IntegrityError, m.create_user, conn, "x@example.com", None)


def test_foreign_key(m):
    """A post needs a real user"""
    conn = db(m)
    raises(sqlite3.IntegrityError, m.create_post, conn, 999, "Orphan")


def test_checks(m):
    """Titles can't be empty and status is draft or published"""
    conn = db(m)
    uid = m.create_user(conn, "ada@example.com", "Ada")
    raises(sqlite3.IntegrityError, m.create_post, conn, uid, "")
    raises(sqlite3.IntegrityError, m.create_post, conn, uid, "Fine title", "archived")


def test_cascade(m):
    """Deleting a user deletes their posts"""
    conn = db(m)
    ada = m.create_user(conn, "ada@example.com", "Ada")
    bob = m.create_user(conn, "bob@example.com", "Bob")
    m.create_post(conn, ada, "One")
    m.create_post(conn, bob, "Two")
    conn.execute("DELETE FROM users WHERE id = ?", (ada,))
    left = [r[0] for r in conn.execute("SELECT title FROM posts")]
    assert left == ["Two"], f"Ada's posts should be gone with her, left: {left}"
```

## Takeaway
Constraints are documentation that can't go stale and validation that can't be bypassed. App-level checks give friendly messages; the database guarantees correctness even when two requests race or someone runs a script against production.
