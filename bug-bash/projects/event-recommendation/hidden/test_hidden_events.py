import copy
import unittest
from datetime import datetime

from campaigns import CAMPAIGNS, load
from recommender import recommend
from rules import all_of, any_of, city_of, in_category, near_customer, this_weekend, under

WEDNESDAY = datetime(2027, 3, 3, 12)


def event(event_id="e1", starts="2027-03-06T20:00", city="Oslo", category="concert", tickets=((4000, 5),)):
    return {"id": event_id, "title": event_id, "city": city, "category": category, "starts": datetime.fromisoformat(starts),
            "tickets": [{"price_cents": price, "left": left} for price, left in tickets]}


def person(customer_id="ada", home="Oslo", shared=None):
    return {"id": customer_id, "home_city": home, "shared_city": shared}


def always(event, customer, now):
    return True


def never(event, customer, now):
    return False


class Near(unittest.TestCase):
    """Near the customer"""

    def test_shared_location(self):
        """A shared location beats the home city"""
        self.assertEqual([city_of(person(shared=shared)) for shared in (None, "", "Rome")], ["Oslo", "Oslo", "Rome"])
        rule = near_customer()
        self.assertFalse(rule(event(city="Oslo"), person(shared="Rome"), WEDNESDAY))

    def test_many_customers(self):
        """One rule serves many customers"""
        rule = near_customer()
        found = [rule(event(city="Oslo"), person(name, home), WEDNESDAY) for name, home in (("ada", "Rome"), ("bob", "Oslo"), ("cy", "OSLO"))]
        self.assertEqual(found, [False, True, True])

    def test_new_location(self):
        """A new location counts at once"""
        rule, answers = near_customer(), []
        for shared in ("Rome", "Oslo", None, "Rome"):
            answers.append(rule(event(city="Rome"), person(shared=shared), WEDNESDAY))
        self.assertEqual(answers, [True, False, False, True])


class Weekend(unittest.TestCase):
    """This weekend"""

    def weekend(self, now, *starts):
        rule = this_weekend()
        return [rule(event(starts=start), person(), datetime.fromisoformat(now)) for start in starts]

    def test_window(self):
        """Saturday and Sunday count from midnight to midnight"""
        edges = ("2027-03-05T23:59", "2027-03-06T00:00", "2027-03-07T00:00", "2027-03-07T23:59")
        for now in ("2027-03-01T00:00", "2027-03-03T12:00", "2027-03-05T23:00"):
            self.assertEqual(self.weekend(now, *edges), [False, True, True, True], now)

    def test_monday_midnight(self):
        """Monday at 00:00 is over the edge"""
        self.assertEqual(self.weekend("2027-03-03T12:00", "2027-03-07T23:59:59", "2027-03-08T00:00"), [True, False])

    def test_on_the_weekend(self):
        """On Saturday and Sunday it is the weekend that is running"""
        for now in ("2027-03-06T10:00", "2027-03-07T10:00", "2027-03-07T23:30"):
            self.assertEqual(self.weekend(now, "2027-03-06T21:00", "2027-03-13T21:00"), [True, False], now)

    def test_end_of_the_year(self):
        """The weekend can lie in another month or year"""
        self.assertEqual(self.weekend("2027-12-29T12:00", "2028-01-01T20:00", "2028-01-08T20:00"), [True, False])


class Tickets(unittest.TestCase):
    """Prices and categories"""

    def test_sold_out(self):
        """Sold-out tickets don't count"""
        rule = under(5000)
        self.assertFalse(rule(event(tickets=[(1000, 0), (8000, 5)]), person(), WEDNESDAY))
        self.assertTrue(rule(event(tickets=[(8000, 5), (4000, 0), (4900, 1)]), person(), WEDNESDAY))
        self.assertFalse(rule(event(tickets=[]), person(), WEDNESDAY))

    def test_exact_price(self):
        """$50 isn't under $50"""
        self.assertEqual([under(5000)(event(tickets=[(price, 2)]), person(), WEDNESDAY) for price in (5000, 4999, 5001)], [False, True, False])

    def test_categories(self):
        """Every name of a category rule counts"""
        rule = in_category("theatre", "concert", "exhibition")
        kinds = ("theatre", "concert", "exhibition", "sport")
        self.assertEqual([rule(event(category=kind), person(), WEDNESDAY) for kind in kinds], [True, True, True, False])


class Combining(unittest.TestCase):
    """Combining rules"""

    def test_again_and_again(self):
        """Combined rules keep their answer"""
        rules = [(all_of(always, never), False), (any_of(never, always), True), (all_of(None, always), True), (any_of(None, never), False),
                 (all_of(any_of(never, always), all_of(always)), True)]
        for rule, expected in rules:
            self.assertEqual([rule(event(), person(), WEDNESDAY) for _ in range(4)], [expected] * 4)


class Recommending(unittest.TestCase):
    """Recommending"""

    def ids(self, events, *tiers, limit=9, fallback=None, now=WEDNESDAY):
        found = recommend({"tiers": list(tiers), "limit": limit, "fallback": fallback}, person(), events, now)
        return [item["id"] for item in found]

    def test_started_events(self):
        """What has started isn't recommended, not even by the fallback"""
        events = [event("a", "2027-03-03T11:59"), event("b", "2027-03-03T12:00"), event("c", "2027-03-03T12:01")]
        self.assertEqual(self.ids(events, always), ["c"])
        self.assertEqual(self.ids(events, never, fallback=always), ["c"])

    def test_tiers(self):
        """Tiers come in their order, and in a tier the earliest event is first"""
        events = [event("a", "2027-03-04T10:00", category="sport"), event("d", "2027-03-09T10:00"), event("c", "2027-03-08T10:00"),
                  event("b", "2027-03-08T10:00"), event("e", "2027-03-05T10:00", category="film")]
        self.assertEqual(self.ids(events, in_category("concert"), in_category("sport")), ["b", "c", "d", "a"])

    def test_once(self):
        """An event of two tiers is listed in the first"""
        events = [event("a", "2027-03-04T10:00"), event("b", "2027-03-05T10:00", category="film")]
        self.assertEqual(self.ids(events, in_category("film"), always), ["b", "a"])

    def test_limit(self):
        """The limit counts for all tiers together"""
        events = [event(f"e{n}", f"2027-03-0{n}T20:00", category="film" if n % 2 else "concert") for n in range(4, 9)]
        self.assertEqual(self.ids(events, in_category("film"), in_category("concert"), limit=3), ["e5", "e7", "e4"])
        self.assertEqual(self.ids(events, never, fallback=always, limit=2), ["e4", "e5"])

    def test_fallback(self):
        """The fallback helps only when no tier matches"""
        events = [event("a", category="film"), event("b")]
        self.assertEqual(self.ids(events, never, never, fallback=in_category("concert")), ["b"])
        self.assertEqual(self.ids(events, never, in_category("film"), fallback=always), ["a"])
        self.assertEqual(self.ids(events, never), [])

    def test_input_stays(self):
        """Events and customers aren't changed"""
        events = [event("b", "2027-03-09T10:00"), event("a", "2027-03-08T10:00")]
        before = copy.deepcopy(events)
        self.ids(events, always)
        self.assertEqual(events, before)

    def test_campaign_of_this_month(self):
        """The weekend campaign for four customers, one after the other"""
        found = {c["id"]: [e["id"] for e in recommend(CAMPAIGNS["weekend"], c, load("events"), WEDNESDAY)] for c in load("customers")}
        self.assertEqual(found, {"ada": ["e02", "e01"], "bob": ["e04", "e05"], "cy": ["e08", "e07", "e10"], "dee": []})
