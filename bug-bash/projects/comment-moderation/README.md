# Product reviews

`reviews.py` publishes product reviews. A content checker looks at every text first.

## `clean_text(text)`

Returns the text ready to store, or raises `InvalidText`. A text is a string, is trimmed, and then has 1 to 1000 characters.

## `ReviewService(checker)`

`checker(text)` returns `True` when a text is fine and `False` when it breaks the rules. It is a separate service: it can be
slow, and it can fail.

| method | |
| --- | --- |
| `create(user, product, text)` | publishes a review and returns it |
| `edit(user, review_id, text)` | replaces the text and returns the review |
| `get(review_id)` | returns one review |
| `strikes(user)` | the number of rejected texts |

A review is a dict: `id`, `user`, `product`, `text` and `history`, a list of the earlier texts, oldest first.

### Order of the checks

1. An invalid text is refused before the checker is asked, so it can't cost a strike.
2. A blocked user can't create: `Blocked`. A blocked user can't edit either.
3. When editing: an unknown review raises `NotFound`. Only the author can edit a review: `NotAllowed`, before the checker is
   asked.
4. The checker decides last. The checker gets the whole text, exactly as it will be stored. An edit is moderated on the new
   text.

### Strikes

- A text the checker doesn't accept raises `Rejected` and gives the user a strike, whether the text is new or an edit.
- The third rejection blocks the user: the next call raises `Blocked`.
- Strikes never go away: an accepted review doesn't reset them.

### When something fails

- When the checker raises or answers anything but `True` or `False`, the call raises `CheckerDown`: nothing is published and
  nobody gets a strike.
- Only a review that is stored uses an id, so the ids have no gaps: 1, 2, 3.
- A call that raises leaves every review as it was.

### In general

- Creating and editing are atomic: two rejections at the same moment are two strikes, and every id is given out once.
- Every review the service returns is a copy, the `history` list included.

## Files

| file | |
| --- | --- |
| `reviews.py` | the service, with bugs |
| `server.py` | the HTTP API with a tiny checker (locked) |
| `test_reviews.py` | the public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
