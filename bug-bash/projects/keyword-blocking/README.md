# Post gate

`gate.py` decides whether a post may go online.

```python
gate = Gate(["Spam", "buy now"], max_strikes=3)
gate.check("ada", "Hello")          # {"allowed": True, "reason": None, "keywords": [], "strikes": 0}
gate.check("ada", "SPAM, buy now")  # {"allowed": False, "reason": "keyword", "keywords": ["buy now", "spam"], "strikes": 1}
```

## `clean_keywords(keywords)`

Returns a `set` of clean keywords, or raises `InvalidSettings`. `keywords` can be any iterable, also a generator that can be read
only once.

- A single string is refused with `InvalidSettings`. Python would read `"spam"` as four keywords of one letter.
- Every keyword is a string, is trimmed and compared without regard to case. One that is blank raises `InvalidSettings`.
- Any run of spaces and line breaks counts as one space, in texts and in keywords, so `buy   now` contains `buy now`.

## `Gate(keywords=(), max_strikes=3)`

Two gates share nothing.

### `configure(keywords=None, max_strikes=None)`

Changes the settings that are given and leaves the others alone. `Gate(...)` checks its settings in the same way.

- `max_strikes` is a whole number of at least 1. `True` and `"3"` are invalid.
- A call changes all of its settings or none: when one is invalid, both stay as they were.
- A lower limit doesn't block anybody by itself. It counts from a user's next strike on.

### `check(user, text)`

Returns a dict with `allowed`, `reason` (`None`, `"keyword"` or `"blocked"`), `keywords` and `strikes`. A text that isn't a string
raises `InvalidPost` and costs nothing.

- A keyword matches anywhere in the text, also inside a word, and upper or lower case doesn't matter. `Straße` and `STRASSE` are
  the same.
- A post is one strike at most, however many keywords it contains. The answer lists them all, sorted.
- The post that reaches the limit is still answered with `keyword`. The user is blocked from the next one on.
- A blocked user gets the answer `blocked` before anything else is looked at, and no further strikes. `keywords` is empty then.

### `block(user)`, `unblock(user)`

Moderators can block anybody by hand, also people who never posted.

- Unblocking sets the strikes back to 0. Otherwise the next small mistake would block the user again.

### `status(user)`

Returns `{"blocked": bool, "strikes": int}`. Somebody the gate has never seen isn't blocked and has 0 strikes.

- Every answer is new. Changing one doesn't change the gate.

## Many requests at once

- Two posts at the same moment are two strikes, and a post is checked with one version of the settings from start to end.

## Files

| file | |
| --- | --- |
| `gate.py` | your work goes here |
| `server.py` | the HTTP API for the forum and its moderators (locked) |
| `test_gate.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
