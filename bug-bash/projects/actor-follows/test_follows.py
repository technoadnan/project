import unittest

from follows import FollowService, Invalid


def movie(movie_id="m1", *actors, title="Night Bus"):
    return {"id": movie_id, "title": title, "actors": list(actors or ["Kay Lund"])}


class FollowTests(unittest.TestCase):
    def setUp(self):
        self.service = FollowService()

    def test_follow_and_message(self):
        self.assertTrue(self.service.follow("ada", "Kay Lund"))
        self.assertFalse(self.service.follow("ada", "Kay Lund"))
        self.assertTrue(self.service.add_movie(movie("m1", "Kay Lund", "Ola Ray")))
        self.assertEqual(self.service.inbox("ada"), [{"movie": "m1", "title": "Night Bus", "actors": ["Kay Lund"]}])
        self.assertEqual(self.service.inbox("bob"), [])

    def test_unfollow(self):
        self.service.follow("ada", "Kay Lund")
        self.assertTrue(self.service.unfollow("ada", "Kay Lund"))
        self.assertFalse(self.service.unfollow("ada", "Kay Lund"))
        self.service.add_movie(movie())
        self.assertEqual(self.service.inbox("ada"), [])

    def test_import_twice(self):
        self.service.follow("ada", "Kay Lund")
        self.assertEqual([self.service.add_movie(movie()) for _ in range(2)], [True, False])
        self.assertEqual(len(self.service.inbox("ada")), 1)

    def test_later_followers(self):
        self.service.add_movie(movie())
        self.service.follow("ada", "Kay Lund")
        self.assertEqual(self.service.inbox("ada"), [])

    def test_invalid(self):
        for wrong in (None, {}, movie(""), {**movie(), "title": None}, {**movie(), "actors": []}, {**movie(), "actors": "Kay Lund"}):
            with self.assertRaises(Invalid):
                self.service.add_movie(wrong)


if __name__ == "__main__":
    unittest.main()
