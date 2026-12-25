# Password reset

A user asks for a reset, gets a mail with a link, and chooses a new password.

```python
service = ResetService(store)                              # reads AUTH_URL from the environment
link = service.request_reset("ada@example.com")            # https://auth.example.com/reset?code=4kQ...
service.reset_password("ada@example.com", code, "a new password")
```

## Settings: `config.py`

`load_settings(env=None)` reads from `env`, or from the environment of the process.

- `AUTH_URL` is required. When it is missing or blank, `load_settings` raises `ConfigError`.
- The address is used as it is configured: scheme, port and path stay. Only slashes at the end are dropped. The test system runs
  on `http://localhost:8080/Accounts/`.
- Without `settings`, the service reads the environment once, when it is created. A later change doesn't reach it.

## Codes: `reset.py`

- Codes come from the `secrets` module. Nobody can guess one, and no two are the same.
- A code works for 30 seconds. At exactly 30 seconds it has expired.
- An old code stays expired, also after days.
- A stored time can have any offset, such as `+02:00`. Rows from the old system have none, and mean UTC.

## `reset_password(email, code, password)`

Everything that is wrong with a code raises `InvalidCode`.

- A code works only for the user it was made for, and only the newest one counts.
- A code works once. After that it is deleted.
- A failed try changes nothing. The right code still works afterwards, otherwise a stranger could block every reset.
- A password has at least 8 characters, otherwise `WeakPassword`.
- An unknown user raises `UnknownUser`, here and in `request_reset`.

## The store

`store.py` is the boundary to the database.

- `store.load` returns a copy. A change counts only after `store.save`.
- A user is a dict: `email`, `password` (a hash) and `reset`, which is `None` or
  `{"code": "...", "created_at": "2026-03-01T12:00:00+00:00"}`.

## Files

| file | |
| --- | --- |
| `reset.py` | the service, with bugs |
| `config.py` | the settings, with bugs |
| `store.py` | the boundary to the database (locked) |
| `server.py` | the HTTP API in front of it (locked) |
| `test_reset.py` | the public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
