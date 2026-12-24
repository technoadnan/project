# Comments & Replies

`comments.py` keeps the discussion under every post in memory. There are exactly two levels: a **post** has comments,
and a **comment** has replies. A reply can't be replied to.

## `clean(value, field, limit)`

Returns `value` ready to store, or raises `ValueError` with a message that names the `field`.

- A value that is not a string is rejected, never converted.
- Spaces and line breaks around the text are removed first. What is left must not be empty, and must not be longer than
  `limit` characters. Exactly `limit` characters is fine.

## `CommentService(clock)`

`clock()` returns the current time in seconds and is only used to fill `created_at`.

### `add_comment(post_id, author, text)`

Stores a comment and returns it:

```python
{"id": 1, "post_id": "p1", "author": "ada", "text": "Nice", "created_at": 12.0, "replies": []}
```

- `author` may have up to 50 characters and `text` up to 500.
- Comment ids count 1, 2, 3 and so on **across all posts**, so an id belongs to one comment only.

### `add_reply(comment_id, author, text)`

Stores a reply under a comment and returns it:

```python
{"id": 1, "comment_id": 1, "author": "bob", "text": "Agreed", "created_at": 13.0}
```

- Replies have their own ids, 1, 2, 3, counted separately from comments.
- Replying to an unknown comment raises `NotFound` and uses up no reply id.

### `get_thread(post_id)`

Returns the comments of one post as a list, each with its `replies`. A post nobody commented on gives `[]`.

- Comments and replies come back in the **order they were created**, whatever their timestamps say. Clocks repeat and
  sometimes jump back.

### For every call

- Everything a call returns is a copy, nested replies included. Changing it changes nothing in the service, and later
  comments don't appear in a thread that was returned earlier.
- Requests run at the same time. Taking an id and storing the entry is one atomic step.
- A call that raises changes nothing.

## Files

| file | |
| --- | --- |
| `comments.py` | your work goes here |
| `server.py` | the HTTP API in front of it (locked) |
| `test_comments.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |

Try it by hand: `curl -X POST localhost:8000/posts/p1/comments -d '{"author": "ada", "text": "Nice"}'`.
