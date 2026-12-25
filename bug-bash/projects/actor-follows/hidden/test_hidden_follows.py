import unittest

from follows import Conflict, FollowService, Invalid
from racecheck import races


def movie(movie_id="m1", *actors, title="Night Bus"):
    return {"id": movie_id, "title": title, "actors": list(actors or ["Kay Lund"])}


class Base(unittest.TestCase):
    def setUp(self):
        self.service = FollowService()

    def follow(self, user, *actors):
        for actor in actors:
            self.service.follow(user, actor)

    def got(self, user):
        return [message["movie"] for message in self.service.inbox(user)]


class Following(Base):
    """Following"""

    def test_many_followers(self):
        """Every follower of an actor hears about a movie"""
        for user in ("ada", "bob", "cy"):
            self.assertTrue(self.service.follow(user, "Kay Lund"))
        self.service.add_movie(movie())
        self.assertEqual([self.got(user) for user in ("ada", "bob", "cy", "dee")], [["m1"], ["m1"], ["m1"], []])

    def test_unfollow(self):
        """Unfollowing works for one user and any way of writing the name"""
        self.follow("ada", "Kay Lund", "Ola Ray")
        self.follow("bob", "Kay Lund")
        self.assertTrue(self.service.unfollow("ada", "  kay   LUND "))
        self.assertFalse(self.service.unfollow("ada", "Kay Lund"))
        self.service.add_movie(movie("m1", "Kay Lund"))
        self.service.add_movie(movie("m2", "Ola Ray"))
        self.assertEqual([self.got("ada"), self.got("bob")], [["m2"], ["m1"]])

    def test_messages_stay(self):
        """Unfollowing keeps the messages that were sent"""
        self.follow("ada", "Kay Lund")
        self.service.add_movie(movie())
        self.service.unfollow("ada", "Kay Lund")
        self.assertEqual(self.got("ada"), ["m1"])

    def test_names_in_movies(self):
        """Case and extra spaces in a movie don't matter"""
        self.follow("ada", "kay lund", "STRASSE")
        self.service.add_movie(movie("m1", " Kay \t LUND"))
        self.service.add_movie(movie("m2", "Straße"))
        self.assertEqual(self.got("ada"), ["m1", "m2"])
        self.assertFalse(self.service.follow("ada", " KAY  LUND "))

    def test_invalid_names(self):
        """Blank names and other types are refused"""
        for wrong in ("", "  ", None, 5, ["Kay Lund"]):
            for call in (lambda: self.service.follow("ada", wrong), lambda: self.service.follow(wrong, "Kay Lund"),
                         lambda: self.service.unfollow("ada", wrong)):
                with self.assertRaises(Invalid, msg=repr(wrong)):
                    call()


class Messages(Base):
    """Messages"""

    def test_one_per_movie(self):
        """Somebody who follows three actors gets one message with all of them"""
        self.follow("ada", "Bo Hart", "Kay Lund", "Ola Ray")
        self.follow("bob", "Ola Ray")
        self.service.add_movie(movie("m1", "Ola Ray", "Someone Else", "Kay Lund", "Bo Hart"))
        self.assertEqual(self.service.inbox("ada"), [{"movie": "m1", "title": "Night Bus", "actors": ["Ola Ray", "Kay Lund", "Bo Hart"]}])
        self.assertEqual(self.service.inbox("bob")[0]["actors"], ["Ola Ray"])

    def test_order(self):
        """Messages are in the order of the imports"""
        self.follow("ada", "Kay Lund")
        for movie_id in ("m9", "m10", "m1", "x"):
            self.service.add_movie(movie(movie_id))
        self.assertEqual(self.got("ada"), ["m9", "m10", "m1", "x"])

    def test_copies(self):
        """Changing an inbox changes nothing"""
        self.follow("ada", "Kay Lund")
        self.service.add_movie(movie())
        inbox = self.service.inbox("ada")
        inbox[0]["title"] = "changed"
        inbox[0]["actors"].append("changed")
        inbox.append("changed")
        self.assertEqual(self.service.inbox("ada"), [{"movie": "m1", "title": "Night Bus", "actors": ["Kay Lund"]}])

    def test_input_is_copied(self):
        """Changing the movie after the import changes nothing"""
        self.follow("ada", "Kay Lund")
        mine = movie()
        self.service.add_movie(mine)
        mine["actors"].append("Ola Ray")
        self.assertFalse(self.service.add_movie(movie()))


class Imports(Base):
    """Imports"""

    def test_same_movie(self):
        """The same movie again sends nothing, whatever the order of its actors"""
        self.follow("ada", "Kay Lund")
        self.service.add_movie(movie("m1", "Kay Lund", "Ola Ray"))
        for again in (movie("m1", "Kay Lund", "Ola Ray"), movie("m1", "Ola Ray", "Kay Lund"), movie(" m1 ", "ola ray", "KAY LUND")):
            self.assertIs(self.service.add_movie(again), False)
        self.assertEqual(self.got("ada"), ["m1"])

    def test_no_message_for_new_followers(self):
        """A repeated import doesn't tell people who followed later"""
        self.service.add_movie(movie())
        self.follow("ada", "Kay Lund")
        self.service.add_movie(movie())
        self.assertEqual(self.got("ada"), [])

    def test_conflict(self):
        """A known id with other data changes nothing"""
        self.follow("ada", "Kay Lund", "Ola Ray", "Bo Hart")
        self.service.add_movie(movie("m1", "Kay Lund", "Ola Ray"))
        before = self.service.inbox("ada")
        for other in (movie("m1", "Kay Lund", "Ola Ray", title="Day Bus"), movie("m1", "Kay Lund"),
                      movie("m1", "Kay Lund", "Ola Ray", "Bo Hart")):
            with self.assertRaises(Conflict):
                self.service.add_movie(other)
        self.assertEqual(self.service.inbox("ada"), before)
        self.assertFalse(self.service.add_movie(movie("m1", "Kay Lund", "Ola Ray")))

    def test_mistakes_leave_nothing(self):
        """A movie with a mistake can be corrected and sent again"""
        self.follow("ada", "Kay Lund")
        for wrong in (movie("m1", "Kay Lund", "  "), movie("m1", "Kay Lund", None), {**movie(), "title": " "}):
            with self.assertRaises(Invalid):
                self.service.add_movie(wrong)
        self.assertEqual(self.got("ada"), [])
        self.assertTrue(self.service.add_movie(movie("m1", "Kay Lund", "Ola Ray")))
        self.assertEqual(self.got("ada"), ["m1"])


class SameMoment(Base):
    """Requests at the same moment"""

    def with_follower(self):
        service = FollowService()
        service.follow("ada", "Kay Lund")
        return service

    def test_same_movie(self):
        """Two imports of one movie send one message"""
        for service, a, b in races(self.with_follower, lambda s: s.add_movie(movie()), lambda s: s.add_movie(movie())):
            self.assertEqual({a, b}, {True, False})
            self.assertEqual(len(service.inbox("ada")), 1)

    def test_conflicting_movies(self):
        """Two movies with one id: one is stored, the other is a conflict"""
        for service, a, b in races(self.with_follower, lambda s: s.add_movie(movie()), lambda s: s.add_movie(movie(title="Day Bus"))):
            self.assertEqual(sorted(type(result).__name__ for result in (a, b)), ["Conflict", "bool"])
            self.assertEqual(len(service.inbox("ada")), 1)

    def test_two_followers(self):
        """Two people who follow at the same moment both count"""
        for service, a, b in races(FollowService, lambda s: s.follow("ada", "Kay Lund"), lambda s: s.follow("bob", "Kay Lund")):
            service.add_movie(movie())
            self.assertEqual((a, b, len(service.inbox("ada")), len(service.inbox("bob"))), (True, True, 1, 1))
