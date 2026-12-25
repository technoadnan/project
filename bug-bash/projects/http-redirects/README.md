# HTTP client

A small HTTP client library. A session prepares a call, sends it through a transport, and follows redirects.

```python
session = Session(transport, max_redirects=5)
with open("report.pdf", "rb") as file:
    response = session.request("PUT", "https://files.example/report.pdf", headers={"Authorization": "Bearer …"}, body=file)
response.status, response.url, [r.status for r in response.history]
```

A body is `bytes`, a text, an open file or another stream, an iterator of `bytes`, or `None`.

## Preparing: `client/prepare.py`

**`body_length(body)`** returns the number of bytes, or `None` if nobody can know it.

- The length of a stream is what is left of it, from the position where the caller handed it over. Measuring doesn't move it.

**`prepare(method, url, headers, body)`** returns a `Prepared` with everything that is sent. It adds `Content-Length`, or
`Transfer-Encoding: chunked` if the length is unknown.

- A text body is encoded as UTF-8 before anything is counted, because `Content-Length` counts bytes and not characters.
- The dict of the caller is never changed. People use the same headers for many calls.

## The rules for redirects: `client/redirects.py`

**`is_redirect(response)`**

- Only 301, 302, 303, 307 and 308 with a `Location` are followed. Every other answer goes back to the caller as it is, also 304, and
  also a 302 without `Location`.

**`next_url(current, location)`**

- `Location` can be relative, like `part-2`, `?page=2` or `//cdn.example/x`. It is resolved like a link on the page that sent it.

**`next_method(status, method)`**

- After a 303 the next request is a GET, whatever it was before. Only HEAD stays HEAD.
- After a 301 or 302, POST becomes GET, and every other method stays. After 307 and 308 every method stays.

**`keeps_credentials(old, new)`** says whether `Authorization` and `Cookie` may go from the old address to the new one.

- The token and the cookies follow only if scheme, host and port stay the same. A host with a similar name is another host.
- One exception: from `http` to `https` on the same host, both on their standard ports, they follow.

**`drop_headers(headers, *names)`** returns the headers without these.

- The names of headers can be written in any case. `authorization` is the same header as `Authorization`.

**`rewind(prepared)`** makes a body ready to be sent once more.

- Before a body is sent again, its stream goes back to where the caller had left it, which isn't always the beginning.
- A body that can't go back, like a generator, raises `BodyNotRepeatable`, and nothing more is sent. An empty upload would delete the
  file.

## The session: `client/session.py`

**`Session._next(first, current, response)`** returns the request that follows a redirect. If the method stays, the body is sent again.

- If the method becomes GET, there is no body, and nothing that describes one: `Content-Length`, `Content-Type` and
  `Transfer-Encoding` go too.
- What was removed once stays away for the rest of the chain, also when a later redirect stays on the same host.

**`Session.request(method, url, headers, body)`** returns the last answer. `history` has the ones before it.

- Up to `max_redirects` redirects are followed. One more raises `TooManyRedirects`, and nothing more is sent.

## Files

| file | |
| --- | --- |
| `client/prepare.py`, `client/redirects.py`, `client/session.py` | the library |
| `client/models.py` | answers and errors (locked) |
| `network.py` | a network in memory for tests (locked) |
| `support/reports.md` | what users have reported |
| `server.py` | shows a chain of redirects step by step (locked) |
| `test_session.py` | a few public tests (locked) |
| `test_client.py` | reproduces the first report, change it freely |
