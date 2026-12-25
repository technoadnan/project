import unittest

from tariffs import BadBatch, BadOrder, Tariffs, Tier, UnknownCountry, UnknownProduct, parse_line

BATCH = """
DE lamp 1-10 each 300
DE lamp 11-* each 200
DE sofa 1-*  each 8900
"""


class TariffTests(unittest.TestCase):
    def setUp(self):
        self.tariffs = Tariffs()
        self.tariffs.load(BATCH)

    def test_parse_line(self):
        self.assertEqual(parse_line("DE  lamp  1-10  each  300"), Tier("DE", "lamp", 1, 10, "each", 300))
        self.assertEqual(parse_line("DE lamp 11-* fixed 0"), Tier("DE", "lamp", 11, None, "fixed", 0))

    def test_quote(self):
        self.assertEqual(self.tariffs.quote("DE", [("lamp", 4), ("sofa", 1)]), {
            "lines": [{"product": "lamp", "quantity": 4, "cents": 1200}, {"product": "sofa", "quantity": 1, "cents": 8900}],
            "total": 10100})

    def test_mistakes_in_a_batch(self):
        for text in ("DE lamp", "DE lamp 1-x each 5", "DE lamp 1-4 each 5\nDE lamp 6-* each 5"):
            with self.assertRaises(BadBatch, msg=text):
                self.tariffs.load(text)

    def test_mistakes_in_an_order(self):
        for country, item, error in (("DE", ("lamp", 0), BadOrder), ("FR", ("lamp", 1), UnknownCountry), ("DE", ("bed", 1), UnknownProduct)):
            with self.assertRaises(error):
                self.tariffs.quote(country, [item])


if __name__ == "__main__":
    unittest.main()
