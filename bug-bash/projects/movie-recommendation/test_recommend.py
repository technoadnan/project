import unittest

from recommend import InvalidInput, candidates, recommend


def movie(movie_id, *genres, popularity=10, available=True):
    return {"id": movie_id, "title": f"Movie {movie_id}", "genres": list(genres), "popularity": popularity,
            "available": available}


class RecommendTests(unittest.TestCase):
    def test_liked_genre_comes_first(self):
        movies = [movie(1, "drama"), movie(2, "comedy", popularity=20), movie(3, "drama")]
        user = {"id": 1, "watched": [1], "ratings": {"1": 5}}
        self.assertEqual([m["id"] for m in recommend(movies, user)], [3, 2])

    def test_new_user(self):
        movies = [movie(1, "drama", popularity=30), movie(2, "comedy", popularity=20)]
        result = recommend(movies, {"id": 1, "watched": [], "ratings": {}})
        self.assertEqual([(m["id"], m["score"]) for m in result], [(1, 0), (2, 0)])

    def test_watched_movies_are_left_out(self):
        movies = [movie(1), movie(2), movie(3)]
        self.assertEqual([m["id"] for m in candidates(movies, {"id": 1, "watched": [2], "ratings": {}})], [1, 3])

    def test_limit(self):
        movies = [movie(n, "drama", popularity=100 - n) for n in range(1, 9)]
        user = {"id": 1, "watched": [], "ratings": {"99": 4}}
        self.assertEqual([m["id"] for m in recommend(movies, user, limit=3)], [1, 2, 3])

    def test_invalid_input(self):
        for ratings, limit in (({"1": 6}, 5), ({"1": "4"}, 5), ({}, 51)):
            with self.assertRaises(InvalidInput):
                recommend([movie(1)], {"id": 1, "watched": [], "ratings": ratings}, limit)


if __name__ == "__main__":
    unittest.main()
