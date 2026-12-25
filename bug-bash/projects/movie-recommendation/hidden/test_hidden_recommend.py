import copy
import random
import unittest

from recommend import InvalidInput, candidates, genre_weights, ratings_of, recommend, score


def movie(movie_id, *genres, popularity=10, available=True):
    return {"id": movie_id, "title": f"Movie {movie_id}", "genres": list(genres), "popularity": popularity,
            "available": available}


def user(ratings=None, watched=()):
    return {"id": 1, "watched": list(watched), "ratings": {str(key): stars for key, stars in (ratings or {}).items()}}


def ids(movies):
    return [m["id"] for m in movies]


class Input(unittest.TestCase):
    """Input"""

    def test_limits(self):
        """Only whole numbers from 1 to 50 are valid limits"""
        movies = [movie(n, "drama") for n in range(1, 61)]
        self.assertEqual([len(recommend(movies, user({61: 3}), n)) for n in (1, 50)], [1, 50])
        for limit in (0, -1, 51, True, 2.0, "5", None):
            with self.assertRaises(InvalidInput, msg=repr(limit)):
                recommend(movies, user(), limit)

    def test_ratings(self):
        """Ratings are whole numbers from 1 to 5"""
        for stars in (0, 6, True, 4.5, "4", None):
            with self.assertRaises(InvalidInput, msg=repr(stars)):
                recommend([movie(1)], user({1: stars}))

    def test_ids_from_json(self):
        """The ids of the ratings match the ids of the catalog"""
        self.assertEqual(ratings_of(user({7: 5, 12: 1})), {7: 5, 12: 1})


class Candidates(unittest.TestCase):
    """What can be recommended"""

    def test_rated_and_watched(self):
        """Neither watched nor rated movies come back"""
        movies = [movie(n, "drama") for n in range(1, 6)]
        self.assertEqual(ids(candidates(movies, user({2: 5, 3: 1}, watched=[3, 4]))), [1, 5])

    def test_unavailable(self):
        """An unavailable movie isn't recommended, but its rating counts"""
        movies = [movie(1, "drama", available=False), movie(2, "comedy", popularity=90), movie(3, "drama"),
                  movie(4, "drama", available=False, popularity=99)]
        self.assertEqual(ids(recommend(movies, user({1: 5}))), [3, 2])

    def test_nothing_left(self):
        """Somebody who has seen everything gets an empty list"""
        self.assertEqual(recommend([movie(1), movie(2)], user({1: 4}, watched=[2])), [])
        self.assertEqual(recommend([], user()), [])


class Weights(unittest.TestCase):
    """Taste"""

    def test_dislikes(self):
        """A bad rating speaks against a genre"""
        movies = [movie(1, "horror"), movie(2, "horror", popularity=99), movie(3, "western"), movie(4, "drama"), movie(5, "drama")]
        self.assertEqual(ids(recommend(movies, user({1: 1, 4: 5}))), [5, 3, 2])

    def test_average_per_genre(self):
        """A genre's weight is the average of its own ratings"""
        movies = [movie(1, "drama"), movie(2, "drama", "crime"), movie(3, "comedy"), movie(4, "crime")]
        self.assertEqual(genre_weights(movies, user({1: 5, 2: 4, 3: 1})), {"drama": 1.5, "crime": 1, "comedy": -2})

    def test_movies_that_left_the_catalog(self):
        """Ratings of unknown movies are ignored"""
        self.assertEqual(genre_weights([movie(1, "drama")], user({1: 4, 77: 1})), {"drama": 1})

    def test_score(self):
        """The score is the average weight, and unknown genres count 0"""
        weights = {"drama": 2, "crime": -1}
        self.assertEqual([score(movie(1, *genres), weights) for genres in (["drama"], ["drama", "crime"], ["drama", "war"], ["war"])],
                         [2, 0.5, 1, 0])

    def test_no_genres(self):
        """A movie without genres scores 0"""
        movies = [movie(1, "drama"), movie(2), movie(3, "drama")]
        self.assertEqual(score(movies[1], {"drama": 2}), 0)
        self.assertEqual(ids(recommend(movies, user({1: 2}))), [2, 3])


class Ranking(unittest.TestCase):
    """Ranking"""

    def test_new_users(self):
        """Somebody without ratings gets the most popular movies"""
        movies = [movie(1, popularity=3), movie(2, "drama", popularity=70), movie(3, popularity=9)]
        self.assertEqual(ids(recommend(movies, user(watched=[3]), 2)), [2, 1])

    def test_ties(self):
        """Equal scores go by popularity, then by the lowest id, whatever the order of the catalog"""
        movies = [movie(5, popularity=20), movie(9, popularity=20), movie(2, popularity=10), movie(7, popularity=30), movie(1, popularity=20)]
        dice = random.Random(3)
        for _ in range(5):
            dice.shuffle(movies)
            self.assertEqual(ids(recommend(movies, user({50: 3}))), [7, 1, 5, 9, 2])

    def test_exact_scores_decide(self):
        """Two scores that only look the same after rounding are ranked by the exact value"""
        movies = [movie(1, "a"), movie(2, *"abcdef", popularity=99), movie(3, *"abcde")]
        result = recommend(movies, user({1: 4}))
        self.assertEqual([(m["id"], m["score"]) for m in result], [(3, 0.2), (2, 0.2)])

    def test_limit_comes_last(self):
        """The best movie is found wherever it stands in the catalog"""
        movies = [movie(n, "comedy", popularity=90) for n in range(1, 30)] + [movie(30, "drama"), movie(31, "drama")]
        self.assertEqual(ids(recommend(movies, user({30: 5}), 2)), [31, 1])


class Isolation(unittest.TestCase):
    """The caller's data"""

    def test_inputs_stay_the_same(self):
        """The catalog and the user aren't changed"""
        movies, me = [movie(2, "drama"), movie(1, "drama", popularity=50), movie(3, "crime")], user({3: 5}, watched=[2])
        before = copy.deepcopy((movies, me))
        recommend(movies, me)
        self.assertEqual((movies, me), before)

    def test_result_is_detached(self):
        """Changing the result doesn't reach the catalog"""
        movies = [movie(1, "drama")]
        result = recommend(movies, user())
        result[0]["title"] = "changed"
        result[0]["genres"].append("changed")
        self.assertEqual(movies, [movie(1, "drama")])
        self.assertEqual(recommend(movies, user())[0]["genres"], ["drama"])
