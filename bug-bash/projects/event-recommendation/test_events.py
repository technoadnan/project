import unittest
from datetime import datetime

from recommender import recommend
from rules import all_of, in_category, near_customer, this_weekend, under

WEDNESDAY = datetime(2027, 3, 3, 12)


def event(event_id="e1", starts="2027-03-06T20:00", city="Oslo", category="concert", tickets=((4000, 5),)):
    return {"id": event_id, "title": event_id, "city": city, "category": category, "starts": datetime.fromisoformat(starts),
            "tickets": [{"price_cents": price, "left": left} for price, left in tickets]}


def customer(customer_id="ada", home="Oslo", shared=None):
    return {"id": customer_id, "home_city": home, "shared_city": shared}


class EventTests(unittest.TestCase):
    def test_near(self):
        self.assertTrue(near_customer()(event(), customer(), WEDNESDAY))
        self.assertFalse(near_customer()(event(city="Rome"), customer(), WEDNESDAY))

    def test_shared_location(self):
        self.assertTrue(near_customer()(event(city="Rome"), customer(shared="Rome"), WEDNESDAY))

    def test_weekend(self):
        found = [this_weekend()(event(starts=start), customer(), WEDNESDAY)
                 for start in ("2027-03-05T20:00", "2027-03-06T20:00", "2027-03-07T15:00", "2027-03-08T20:00")]
        self.assertEqual(found, [False, True, True, False])

    def test_under(self):
        self.assertTrue(under(5000)(event(), customer(), WEDNESDAY))
        self.assertFalse(under(3000)(event(), customer(), WEDNESDAY))

    def test_recommend(self):
        events = [event("e1", category="sport"), event("e2"), event("e3", city="Rome")]
        campaign = {"tiers": [all_of(near_customer(), in_category("concert"))], "limit": 2, "fallback": None}
        self.assertEqual([found["id"] for found in recommend(campaign, customer(), events, WEDNESDAY)], ["e2"])


if __name__ == "__main__":
    unittest.main()
