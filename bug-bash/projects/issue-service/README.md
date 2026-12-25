# Issue service

`issues.py` keeps the issues of many projects in memory. `server.py` puts HTTP in front of it.

```python
service = IssueService({"website": {"ada": "editor", "bob": "viewer"}})
issue, created = service.create("ada", "website", {"title": "Broken link"}, key="a1")
```

An issue is a dict: `id`, `project`, `title`, `description`, `status`, `version`, `author`. Ids count 1, 2, 3 across all projects.
A new issue is `open` and has version 1.

## Who may do what

- Somebody who isn't a member of a project gets `NotFound`, exactly like for a project that doesn't exist. This holds for every
  method.
- Viewers can only read: creating and changing issues needs the role `editor`, otherwise `Forbidden`.
- Membership and role are checked before anything else.

## `clean_issue(data)`

Checks the fields of a new issue and returns `{"title", "description"}`, or raises `Invalid`.

- `data` is a dict. A field that doesn't exist raises `Invalid`, so a typo isn't ignored.
- A title is a string, is trimmed, and then has 1 to 120 characters. `description` is a string of up to 5000 characters and
  is `""` when left out.

## `create(user, project, data, key=None)`

Returns `(issue, created)`. With a `key`, a request can safely be sent again:

- The same key with the same data returns the issue as it was first returned, with `created` false, however often it is sent.
  "Same data" means the same after `clean_issue`.
- The same key with different data raises `KeyReused` and creates nothing.
- A key belongs to one user in one project. The same key from somebody else is a new request.
- A request that fails doesn't use up its key.

## `get(user, project, issue_id)`

Returns one issue. An issue id from another project raises `NotFound`.

## `set_status(user, project, issue_id, status, version)`

Moves an issue and returns it.

- `version` must be the current version of the issue, otherwise `VersionConflict` and nothing changes. Every change raises it
  by 1.
- Allowed moves are `open` to `doing`, `doing` to `done` or back to `open`, and `done` to `open`. Anything else raises
  `BadMove`. A status that doesn't exist raises `Invalid`.
- The version is checked before the move: a caller with old data learns that first.

## `list(user, project, limit=20, cursor=None)`

Returns `{"issues": [...], "next": cursor}`, the newest issue first. `next` is an opaque text for the next page.

- Pages stay steady: an issue created while somebody is paging doesn't shift the next page, so none is shown twice or skipped.
- `next` is `None` as soon as nothing follows, also when the last page is full.
- `limit` is a whole number from 1 to 100, and a cursor that the service didn't make raises `Invalid`.

## In general

- Looking up a key, creating the issue and saving the answer is one atomic step, and so is checking a version and changing the
  issue.
- Everything the service returns is a copy, and so is what it stores.
- A call that raises changes nothing.

## HTTP

`POST /projects/<project>/issues` (header `Idempotency-Key`), `GET /projects/<project>/issues/<id>`,
`PATCH /projects/<project>/issues/<id>` with `{"status"}` and the header `If-Match: <version>`, and
`GET /projects/<project>/issues?limit=&cursor=`. The user comes from `X-User`.

## Files

| file | |
| --- | --- |
| `issues.py` | your work goes here |
| `server.py` | the HTTP adapter (locked) |
| `test_issues.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
