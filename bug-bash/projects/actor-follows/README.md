# Follows

`follows.py` knows who follows which actor, and keeps an inbox for each user.

```python
service = FollowService()
service.follow("ada", "Kay Lund")                                                  # True
service.add_movie({"id": "m1", "title": "Night Bus", "actors": ["Kay Lund", "Ola Ray"]})   # True
service.inbox("ada")    # [{"movie": "m1", "title": "Night Bus", "actors": ["Kay Lund"]}]
```

## In general

- Names, ids and titles are strings that aren't blank. Anything else raises `Invalid`. They are stored trimmed.
- Names of actors are compared without regard to case and extra spaces: `Kay Lund`, `KAY LUND` and ` kay  lund ` are the same
  person.
- Every method is atomic. Two imports of the same movie at the same moment send one message.

## `follow(user, actor)`

Returns `True`, or `False` if the user follows the actor already.

- An actor can have many followers.
- Following brings no messages about movies that were added before.

## `unfollow(user, actor)`

Returns `True`, or `False` if the user didn't follow the actor. Messages that were sent stay in the inbox.

- Unfollowing compares names in the same way: `KAY LUND` ends what `Kay Lund` began.

## `add_movie(movie)`

`movie` has `id`, `title` and `actors`, a list that isn't empty. Returns `True` for a new movie, and sends a message to everybody
who follows one of its actors.

- The actors of a movie are compared with the followed names without regard to case and extra spaces.
- Everybody gets one message per movie, however many of its actors they follow. `actors` lists all of these, in the order of the
  movie.
- The same movie again changes nothing and returns `False`. It is the same when id, title and actors are equal, and the order of
  the actors doesn't matter.
- A known id with another title or other actors raises `Conflict`, and nothing changes.
- A movie with a mistake raises `Invalid` and leaves nothing behind, so the corrected one can be added.

## `inbox(user)`

Returns the messages of a user, and an empty list for somebody who has none.

- Messages are in the order in which the movies were added.
- An inbox is a copy, down to the lists in its messages.

## Files

| file | |
| --- | --- |
| `follows.py` | the service, with bugs |
| `server.py` | the HTTP API for the website and the import (locked) |
| `test_follows.py` | the public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
