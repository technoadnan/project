import unittest

from rates import InvalidRate, NoRoute, RateBook, parse_rate


class RateTests(unittest.TestCase):
    def setUp(self):
        self.book = RateBook()

    def test_parse(self):
        self.assertEqual(parse_rate("EUR/USD 1.25"), ("EUR", "USD", 1.25))
        for line in ("", "EUR 1.25", "EUR/USD", "EUR/USD x"):
            with self.assertRaises(InvalidRate):
                parse_rate(line)

    def test_direct(self):
        self.assertEqual(self.book.load(["EUR/USD 1.25", "USD/JPY 150"]), 2)
        self.assertEqual(self.book.direct("EUR", "USD"), 1.25)
        with self.assertRaises(NoRoute):
            self.book.direct("EUR", "JPY")
        self.book.load(["EUR/USD 1.5"])
        self.assertEqual(self.book.direct("EUR", "USD"), 1.5)

    def test_short_routes(self):
        self.book.load(["EUR/USD 2", "USD/JPY 100", "EUR/GBP 1", "GBP/JPY 250"])
        self.assertEqual(self.book.short_routes("EUR", "JPY"), [{"path": ["EUR", "USD", "JPY"], "rate": 200.0},
                                                                {"path": ["EUR", "GBP", "JPY"], "rate": 250.0}])

    def test_best(self):
        self.book.load(["EUR/USD 2", "USD/JPY 100", "EUR/GBP 1", "GBP/JPY 250"])
        self.assertEqual(self.book.best("EUR", "JPY"), {"path": ["EUR", "GBP", "JPY"], "rate": 250.0})


if __name__ == "__main__":
    unittest.main()
