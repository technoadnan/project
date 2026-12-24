# Reservation service

Sells places in evening classes. This file holds the **product rules**. When the code and this file disagree, this file is right.

## Product rules

### Reserving: `reserve(db, user_id, session_id, now)`

Returns `{"reservation": {...}, "created": bool, "remaining": int}`.

1. A session never has more confirmed reservations than places. Checking for a free place, storing the reservation and
   changing the counter happen in one transaction: all of it, or nothing. A full session raises `Full`.
2. A user has at most one confirmed reservation per session. Reserving again returns the one they have, with `created` false.
3. Only a confirmed reservation counts as one the user already has. After cancelling, reserving creates a new one, and the
   cancelled one stays in the table as history.
4. `remaining` is the number of places left **after** this reservation.
5. From the second a session starts, it can't be reserved or cancelled any more: `TooLate`.

### Cancelling: `cancel(db, user_id, reservation_id, now)`

Returns the cancelled reservation.

6. Cancelling sets the status to `cancelled` as well as `cancelled_at`, and frees the place right away.
7. Cancelling a second time changes nothing and returns the cancelled reservation, so a place is freed only once.
8. People can cancel only their own reservations. Anybody else's id raises `NotFound`, as if it didn't exist.

### Showing

9. Every page works out the free places the same way: capacity minus confirmed reservations. The list, the detail page and
   the answer to a reservation always agree.
10. The dashboard shows a user's confirmed reservations only, for sessions that haven't started, the earliest session first.
11. `sessions.reserved` always equals the number of confirmed reservations. The reporting team reads that column directly, so
    it has to stay, and it has to be right.

## Repairing old rows: `repair(db, now, apply=False)`

The bugs left rows behind that break the rules above. A colleague started `app/repair.py` and never finished it. It returns

```python
{"applied": False,
 "changes": [{"table": "reservations", "id": 7, "field": "status", "before": "confirmed", "after": "cancelled", "reason": "..."}],
 "overbooked": [3]}
```

- Without `apply=True` it only reports, and the database stays exactly as it was.
- A confirmed reservation that has a `cancelled_at` was cancelled: it gets the status `cancelled`.
- When a user has several confirmed reservations for one session, the oldest stays confirmed and the later ones become
  `cancelled`. Nothing is ever deleted: this is somebody's history.
- Counters are recalculated last, from the reservations that are still confirmed by then.
- Every change is written to the `repairs` table, in the same transaction as the change.
- A session with more confirmed reservations than places is listed in `overbooked` and otherwise left alone. Staff decide
  whom to call.
- Running it again right after reports no changes.

`data/production.sql` is a cleaned-up copy of the live data. `python test_client.py` rehearses the repair on it.

## Contracts

`app/db.py` (the schema) and `app/api.py` (the HTTP API) are used by others and are locked.

## Files

| file | |
| --- | --- |
| `app/reservations.py` | reserving and cancelling |
| `app/sessions.py` | the session list and detail page |
| `app/dashboard.py` | what a user has booked |
| `app/repair.py` | the unfinished repair |
| `support/` | support cases and a piece of the log |
| `data/production.sql` | the live data, names changed |
| `test_reservations.py` | the small test suite. Add your regression tests here or in a new `test_*.py` |
| `test_client.py` | a scratch script that rehearses the repair |
