# Watchlists

`watchlists.py` keeps private watchlists in one SQLite file. `db.py` has the schema and opens the connections.

```python
service = WatchlistService("watchlists.db")
weekend = service.create("ada", "Weekend", [42, 7])   # {"id": 1, "owner": "ada", "name": "Weekend", "movies": [42, 7]}
service.add("ada", weekend["id"], 99)                 # True
service.add("ada", weekend["id"], 99)                 # False, it's already there
```

Several processes use the same file. Every call opens its own connection, and nothing is kept in memory between two calls.

## Rules for everything

- Only the owner can read or change a list. For everybody else it raises `NotFound`, as if there were no such list.
- What a call has written is committed when it returns, and a call that raises has written nothing.
- Every connection is closed at the end of the call, also after an error. `with` on a SQLite connection commits, but it doesn't
  close.
- A name is a string, is trimmed, and then has 1 to 60 characters. Anything else raises `InvalidInput`.
- A movie id is a whole number of at least 1. SQLite would store `"42"` and `True` without a word.

## Methods

**`create(owner, name, movies=())`** creates a list and returns it.

- A name is unique per owner. Two people can both have a list called `Weekend`.
- A name the owner already uses raises `NameTaken`, also when two requests arrive at the same moment. A list can be renamed to
  the name it has.
- A list and its first movies are created together or not at all: one wrong movie id, and there is no list.

**`get(owner, list_id)`** returns one list, **`all(owner)`** returns all lists of an owner, the oldest first.

- Movies come back in the order in which they were added.

**`rename(owner, list_id, name)`** gives a list another name and returns it.

- A new name is committed before the call returns, so another process sees it at once.

**`delete(owner, list_id)`** deletes a list.

- Deleting a list deletes its movies too. SQLite follows `ON DELETE CASCADE` only on a connection that ran
  `PRAGMA foreign_keys = ON`.

**`add(owner, list_id, movie_id)`** puts a movie on a list.

- Returns `True` when the movie was added and `False` when it was on the list already.

**`remove(owner, list_id, movie_id)`** returns whether the movie was on the list.

- Takes the movie off this list only. Other lists keep it.

## Files

| file | |
| --- | --- |
| `watchlists.py` | the service, with bugs |
| `db.py` | the schema and the connections, with bugs |
| `tickets.md` | what users reported |
| `server.py` | the HTTP API in front of it (locked) |
| `test_watchlists.py` | the public tests (locked) |
| `test_client.py` | a scratch script, change it freely |

There is no data to migrate: the schema can still change.
