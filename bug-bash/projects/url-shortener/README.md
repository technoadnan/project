# URL Shortener Service

`shortener.py` stores links in SQLite. `api.py` puts an HTTP API in front of it. The table is created for you, and
`Shortener.info` is written as an example of how to talk to the database.

## Errors

`shortener.py` defines one exception per failure, and `api.py` already turns each into its status:

| exception | status | when |
| --- | --- | --- |
| `Invalid` | 400 | the input is wrong |
| `Forbidden` | 403 | somebody else's link |
| `NotFound` | 404 | there has never been such a code, or it was deleted |
| `Taken` | 409 | the custom code is in use |
| `Expired` | 410 | the link existed, but its time is over |

## `validate_url(url)`

Raises `Invalid` unless `url` is an absolute `http` or `https` URL with a host. `ftp://example.com`, `javascript:alert(1)`,
`https://` and `example.com` are all rejected, and so is anything that isn't a string.

## `Shortener(path, clock, codes)`

`path` is the database file, `clock()` returns the current time in seconds, and `codes()` returns a new random code.

### `create(owner, url, code=None, ttl=None)`

Stores a link and returns the same dict as `info`.

- A custom `code` has 4 to 20 characters: letters, digits, `-` and `_`. `links` and `stats` are reserved, because the API
  uses those paths.
- Without a `code`, one is drawn from `codes()`. When a generated code is already taken, another one is drawn.
- `ttl` is the lifetime in seconds: a whole number, at least 1, or `None` for a link that never expires. Zero is invalid,
  and `True` is not a number.
- A custom code that is in use raises `Taken`. When two requests want the same code at the same moment, exactly one
  succeeds and the other raises `Taken`: let the database decide.

### `resolve(code)`

Returns the long URL and counts one hit.

- A link has expired as soon as the clock reaches `expires_at`. It then raises `Expired`, and the visit isn't counted.
  A code that never existed raises `NotFound`.
- Every visit counts exactly one hit, also when many arrive at once.

### `info(code)`

Returns `{"code", "url", "owner", "hits", "created_at", "expires_at"}` without counting a hit. It works for expired links too.

### `delete(code, owner)`

Removes a link. Only the owner may do that; anyone else gets `Forbidden`. A code that doesn't exist raises `NotFound`,
also when the same link is deleted a second time.

### `stats()`

Returns `{"links": n, "hits": n}`. `links` counts only links that have not expired. `hits` adds up every hit, those of expired
links included. Without any links both numbers are 0.

## HTTP API

| request | answer |
| --- | --- |
| `POST /links` with `{"url", "code", "ttl"}` | 201 and the link |
| `GET /<code>` | 302 with a `Location` header and no body |
| `GET /links/<code>` | 200 and the link |
| `DELETE /links/<code>` | 204 |
| `GET /stats` | 200 and the totals |

`POST` and `DELETE` need an `X-User` header. The redirect must be a **302**: browsers remember a 301 and would never come
back to be counted.

## Files

| file | |
| --- | --- |
| `shortener.py` | the service: most of your work |
| `api.py` | the HTTP layer: write `follow_link` |
| `server.py` | starts the API (locked) |
| `test_shortener.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |

Try it by hand: `curl -X POST localhost:8000/links -H "X-User: ada" -d '{"url": "https://example.com", "code": "demo"}'`,
then `curl -i localhost:8000/demo`.
