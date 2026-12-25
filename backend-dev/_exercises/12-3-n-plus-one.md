---
id: sql-n-plus-one
lesson: 12
title: Kill the N+1 query
level: medium
kind: py
mins: 20
summary: Load posts with their authors and comment counts in a fixed number of queries.
---
The **N+1 problem**: one query fetches N posts, then the code runs one more query per post to get its author. With 50 posts that's 51 round trips to the database. It hides in development (10 rows, local DB) and melts production.

`feed(conn)` returns every post, newest first, as:

```python
{"id": 3, "title": "...", "author": {"id": 1, "name": "Ada"}, "comments": 2}
```

The starter is correct but runs `1 + 2N` queries. Rewrite it to use **at most 2 queries** however many posts there are. The checks count your queries.

## Hints
- A `JOIN` brings the author's columns into the post rows: `SELECT p.id, p.title, u.id, u.name FROM posts p JOIN users u ON u.id = p.user_id`.
- Count comments with a `LEFT JOIN` and `GROUP BY p.id`, or with a subquery. `LEFT` keeps posts that have no comments.
- `COUNT(c.id)` counts only matched rows, so posts without comments get `0`.

## Starter
```python
import sqlite3


def setup(conn: sqlite3.Connection, posts: int = 5) -> None:
    conn.executescript("""
        CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE posts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL);
        CREATE TABLE comments (id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id), body TEXT);
        INSERT INTO users (id, name) VALUES (1, 'Ada'), (2, 'Grace'), (3, 'Linus');
    """)
    for i in range(1, posts + 1):
        conn.execute("INSERT INTO posts (id, user_id, title) VALUES (?, ?, ?)", (i, i % 3 + 1, f"Post {i}"))
        for j in range(i % 4):
            conn.execute("INSERT INTO comments (post_id, body) VALUES (?, ?)", (i, f"Comment {j}"))


def feed(conn: sqlite3.Connection) -> list[dict]:
    out = []
    for post_id, user_id, title in conn.execute("SELECT id, user_id, title FROM posts ORDER BY id DESC").fetchall():
        name = conn.execute("SELECT name FROM users WHERE id = ?", (user_id,)).fetchone()[0]
        comments = conn.execute("SELECT COUNT(*) FROM comments WHERE post_id = ?", (post_id,)).fetchone()[0]
        out.append({"id": post_id, "title": title, "author": {"id": user_id, "name": name}, "comments": comments})
    return out
```

## Solution
```python
import sqlite3


def setup(conn: sqlite3.Connection, posts: int = 5) -> None:
    conn.executescript("""
        CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE posts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL);
        CREATE TABLE comments (id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id), body TEXT);
        INSERT INTO users (id, name) VALUES (1, 'Ada'), (2, 'Grace'), (3, 'Linus');
    """)
    for i in range(1, posts + 1):
        conn.execute("INSERT INTO posts (id, user_id, title) VALUES (?, ?, ?)", (i, i % 3 + 1, f"Post {i}"))
        for j in range(i % 4):
            conn.execute("INSERT INTO comments (post_id, body) VALUES (?, ?)", (i, f"Comment {j}"))


def feed(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute("""
        SELECT p.id, p.title, u.id, u.name, COUNT(c.id)
        FROM posts p
        JOIN users u ON u.id = p.user_id
        LEFT JOIN comments c ON c.post_id = p.id
        GROUP BY p.id
        ORDER BY p.id DESC
    """)
    return [
        {"id": pid, "title": title, "author": {"id": uid, "name": name}, "comments": count}
        for pid, title, uid, name, count in rows
    ]
```

## Checks
```python
import sqlite3


def counted(m, posts):
    conn = sqlite3.connect(":memory:")
    m.setup(conn, posts)
    queries = []
    conn.set_trace_callback(lambda sql: queries.append(sql) if sql.lstrip().upper().startswith(("SELECT", "WITH")) else None)
    result = m.feed(conn)
    return result, queries


def test_shape(m):
    """Returns posts with author and comment count, newest first"""
    result, _ = counted(m, 5)
    assert [p["id"] for p in result] == [5, 4, 3, 2, 1], f"Newest first: expected ids [5, 4, 3, 2, 1], got {[p.get('id') for p in result]}"
    assert result[0] == {"id": 5, "title": "Post 5", "author": {"id": 3, "name": "Linus"}, "comments": 1}, f"Got {result[0]}"


def test_zero_comments(m):
    """Posts without comments still appear, with 0"""
    result, _ = counted(m, 8)
    by_id = {p["id"]: p for p in result}
    assert 4 in by_id and 8 in by_id, "Posts 4 and 8 have no comments but must still be listed (use a LEFT JOIN)"
    assert by_id[4]["comments"] == 0 and by_id[8]["comments"] == 0, f"Posts without comments should have 0, got {by_id[4]['comments']}"
    assert by_id[7]["comments"] == 3, f"Post 7 has 3 comments, got {by_id[7]['comments']}"


def test_query_count(m):
    """At most 2 queries for 5 posts"""
    _, queries = counted(m, 5)
    assert len(queries) <= 2, f"feed() ran {len(queries)} queries for 5 posts. Aim for 1 or 2."


def test_constant(m):
    """Still at most 2 queries for 60 posts"""
    result, queries = counted(m, 60)
    assert len(result) == 60, f"Expected 60 posts, got {len(result)}"
    assert len(queries) <= 2, f"feed() ran {len(queries)} queries for 60 posts: that's the N+1 pattern"
```

## Takeaway
ORMs make N+1 easy to write by accident (`post.author.name` inside a loop). Their fixes have names: `select_related`/`prefetch_related` in Django, `joinedload`/`selectinload` in SQLAlchemy, `include` in Prisma. Counting queries per request in development catches it early.
