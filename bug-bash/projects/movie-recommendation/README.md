# Movie recommendations

`recommend.py` ranks movies for one user. The website sends the catalog and the user as they come from JSON.

```python
movie = {"id": 7, "title": "Night Bus", "genres": ["drama", "crime"], "popularity": 64, "available": True}
user = {"id": 1, "watched": [3, 9], "ratings": {"7": 5, "12": 2}}
```

The pipeline has these steps, in this order.

## 1. `check_input(user, limit)`

- `limit` is a whole number from 1 to 50. Anything else raises `InvalidInput`, also 0 and `True`.
- Ratings are whole numbers from 1 to 5. Anything else raises `InvalidInput`.

## 2. `ratings_of(user)`

- The ratings come from JSON, where keys are always text: `"7"` is the rating of movie 7.

## 3. `candidates(movies, user)`

- A movie the user has watched or rated is not recommended again. Many people rate movies they saw elsewhere.
- A movie that isn't available is never recommended, but a rating for it still says something about the user's taste.

## 4. `genre_weights(movies, user)`

How much the user likes each genre, from -2 to 2.

- A rating counts as its stars minus 3, so 5 stars add 2 and 1 star takes away 2.
- The weight of a genre is the average over the rated movies of that genre. Other ratings don't matter for it.
- A rating for a movie that left the catalog is ignored.

## 5. `score(movie, weights)`

The average weight of the movie's genres. A genre the user never rated counts 0. A movie without genres scores 0.

## 6. `recommend(movies, user, limit=10)`

Returns the best movies as dicts with an extra field `score`.

- The highest score comes first. Equal scores are ordered by popularity, the highest first, and then by id, the lowest first.
- A user without ratings gets the most popular movies.
- `score` is rounded to one decimal only in the result. The ranking uses the exact score.
- `limit` is applied at the very end, after all movies were ranked.
- The catalog and the user stay as they were, and the result shares nothing with them, the `genres` list included.

## Files

| file | |
| --- | --- |
| `recommend.py` | the pipeline, with bugs |
| `data/catalog.json`, `data/users.json` | sample data (locked) |
| `server.py` | the HTTP API of the website (locked) |
| `test_recommend.py` | the public tests (locked) |
| `test_client.py` | prints recommendations for the sample users |
