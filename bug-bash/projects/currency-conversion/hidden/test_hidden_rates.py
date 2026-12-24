import unittest

from rates import InvalidRate, NoRoute, RateBook, UnknownCurrency, parse_rate


class Base(unittest.TestCase):
    def setUp(self):
        self.book = RateBook()

    def paths(self, *pair):
        return ["-".join(route["path"]) for route in self.book.short_routes(*pair)]

    def best(self, *pair):
        return "-".join(self.book.best(*pair)["path"])


class Lines(Base):
    """Reading lines"""

    def test_numbers(self):
        """A rate is a plain number above 0"""
        self.assertEqual([parse_rate(f"EUR/USD {n}")[2] for n in ("1", "0.92", "151.30", "007.5")], [1.0, 0.92, 151.3, 7.5])
        for number in ("nan", "inf", "-1", "+1", "1e3", "1_000", "0", "0.00", ".5", "5.", "1.2.3", " 1", "1 ", "1\n", "0x10", "٣"):
            with self.assertRaises(InvalidRate, msg=repr(number)):
                parse_rate(f"EUR/USD {number}")

    def test_currencies(self):
        """A pair has two different currencies of three capital letters"""
        for pair in ("EUR/EUR", "eur/USD", "EU/USD", "EURO/USD", "EUR/US1", "EUR/USD/JPY", "EURUSD", "ÄÖÜ/USD", " EUR/USD", "/"):
            with self.assertRaises(InvalidRate, msg=pair):
                parse_rate(f"{pair} 1.5")


class Batches(Base):
    """Batches"""

    def test_all_or_nothing(self):
        """An invalid line leaves all rates as they were"""
        self.book.load(["EUR/USD 1.5"])
        with self.assertRaises(InvalidRate):
            self.book.load(["EUR/USD 2", "USD/JPY 100", "USD/GBP"])
        self.assertEqual(self.book.direct("EUR", "USD"), 1.5)
        with self.assertRaises(UnknownCurrency):
            self.book.direct("USD", "JPY")

    def test_same_pair_twice(self):
        """A pair can't be in a batch twice, but both directions can"""
        with self.assertRaises(InvalidRate):
            self.book.load(["EUR/USD 1.5", "EUR/USD 1.5"])
        self.assertEqual(self.book.load(iter(["EUR/USD 1.5", "USD/EUR 0.6"])), 2)
        self.assertEqual(self.book.load([]), 0)

    def test_new_rates_count_at_once(self):
        """A new rate changes all answers"""
        self.book.load(["EUR/USD 2", "USD/JPY 100"])
        self.assertEqual(self.book.short_routes("EUR", "JPY")[0]["rate"], 200.0)
        self.book.load(["USD/JPY 110"])
        self.assertEqual(self.book.short_routes("EUR", "JPY")[0]["rate"], 220.0)
        self.assertEqual(self.book.best("EUR", "JPY")["rate"], 220.0)


class Direct(Base):
    """Direct rates and errors"""

    def test_one_direction(self):
        """A rate doesn't work backwards"""
        self.book.load(["EUR/USD 2"])
        for call in (self.book.direct, self.book.short_routes, self.book.best):
            with self.assertRaises(NoRoute):
                call("USD", "EUR")

    def test_errors(self):
        """Unknown currencies come before missing routes, and the source first"""
        self.book.load(["EUR/USD 2", "GBP/JPY 3"])
        for call in (self.book.direct, self.book.short_routes, self.book.best):
            for pair, error, name in ((("XXX", "YYY"), UnknownCurrency, "XXX"), (("EUR", "YYY"), UnknownCurrency, "YYY"),
                                      (("USD", "JPY"), NoRoute, ""), (("EUR", "JPY"), NoRoute, "")):
                with self.assertRaises(error) as caught:
                    call(*pair)
                self.assertIn(name, str(caught.exception))


class Short(Base):
    """Short routes"""

    def test_direct_belongs_to_it(self):
        """The direct route is one of them"""
        self.book.load(["EUR/JPY 160", "EUR/USD 1.5", "USD/JPY 100"])
        self.assertEqual(sorted(self.paths("EUR", "JPY")), ["EUR-JPY", "EUR-USD-JPY"])
        self.assertEqual(self.paths("EUR", "USD"), ["EUR-USD"])

    def test_order(self):
        """Lowest rate first, then the alphabet"""
        self.book.load(["EUR/USD 2", "USD/JPY 100", "EUR/GBP 1", "GBP/JPY 100", "EUR/CHF 4", "CHF/JPY 25", "EUR/AUD 1", "AUD/JPY 100"])
        self.assertEqual(self.paths("EUR", "JPY"), ["EUR-AUD-JPY", "EUR-CHF-JPY", "EUR-GBP-JPY", "EUR-USD-JPY"])

    def test_not_longer(self):
        """Routes over two other currencies don't count"""
        self.book.load(["AAA/BBB 2", "BBB/CCC 2", "CCC/DDD 2", "BBB/AAA 5"])
        with self.assertRaises(NoRoute):
            self.book.short_routes("AAA", "DDD")

    def test_results_belong_to_the_caller(self):
        """Changing a result changes nothing else"""
        self.book.load(["EUR/USD 2", "USD/JPY 100"])
        routes = self.book.short_routes("EUR", "JPY")
        routes[0]["path"].append("XXX")
        routes.append("more")
        self.assertEqual(self.book.short_routes("EUR", "JPY"), [{"path": ["EUR", "USD", "JPY"], "rate": 200.0}])


class Best(Base):
    """The best route"""

    def test_long_route(self):
        """A long detour can be the best"""
        self.book.load(["AAA/DDD 5", "AAA/BBB 2", "BBB/CCC 2", "CCC/DDD 2"])
        self.assertEqual(self.book.best("AAA", "DDD"), {"path": ["AAA", "BBB", "CCC", "DDD"], "rate": 8.0})

    def test_greedy_is_not_enough(self):
        """The best first step can lead to a bad route"""
        self.book.load(["AAA/BBB 10", "BBB/DDD 1", "AAA/CCC 1", "CCC/EEE 5", "EEE/DDD 4"])
        self.assertEqual(self.best("AAA", "DDD"), "AAA-CCC-EEE-DDD")

    def test_circles(self):
        """A circle with a gain isn't walked twice"""
        self.book.load(["AAA/BBB 2", "BBB/AAA 2", "BBB/CCC 1", "CCC/AAA 3", "CCC/DDD 1"])
        self.assertEqual(self.book.best("AAA", "DDD"), {"path": ["AAA", "BBB", "CCC", "DDD"], "rate": 2.0})

    def test_noise(self):
        """The last digit of a float doesn't decide"""
        self.book.load(["AAA/CCC 1.21", "AAA/BBB 1.1", "BBB/CCC 1.1"])
        self.assertEqual(self.best("AAA", "CCC"), "AAA-CCC")
        self.book.load(["AAA/CCC 1.2099999"])
        self.assertEqual(self.best("AAA", "CCC"), "AAA-BBB-CCC")

    def test_small_rates(self):
        """The tolerance is relative to the rate"""
        self.book.load(["AAA/CCC 0.0000000001", "AAA/BBB 0.00000000012", "BBB/CCC 1"])
        self.assertEqual(self.best("AAA", "CCC"), "AAA-BBB-CCC")

    def test_alphabet(self):
        """Equal routes of the same length: the alphabet decides"""
        self.book.load(["AAA/ZZZ 2", "ZZZ/DDD 3", "AAA/BBB 3", "BBB/DDD 2", "AAA/CCC 6", "CCC/DDD 1"])
        self.assertEqual(self.best("AAA", "DDD"), "AAA-BBB-DDD")

    def test_all_currencies(self):
        """Ten currencies with a rate for every pair"""
        names = [letter * 3 for letter in "ABCDEFG"]
        self.book.load([f"{a}/{b} {1 + (i * j) % 3 / 10}" for i, a in enumerate(names) for j, b in enumerate(names) if a != b])
        found = self.book.best("AAA", "GGG")
        self.assertEqual((found["path"][0], found["path"][-1], len(set(found["path"]))), ("AAA", "GGG", len(found["path"])))
        self.assertGreater(found["rate"], 1.2)
