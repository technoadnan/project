import unittest

from tariffs import (MAX_TOTAL, BadBatch, BadOrder, Tariffs, Tier, TooLarge, UnknownCountry, UnknownProduct, check_schedule,
                     merge_items, parse_line, tier_cost, whole_number)

LAMP = [Tier("DE", "lamp", 1, 2, "fixed", 1000), Tier("DE", "lamp", 3, 10, "each", 300), Tier("DE", "lamp", 11, None, "each", 200)]
SMALL = "DE lamp 1-* each 300\nDE sofa 1-* each 900\nNO lamp 1-* each 500"


def tiers(*ranges):
    return [Tier("DE", "lamp", first, last, "each", 5) for first, last in ranges]


class Lines(unittest.TestCase):
    """Reading lines"""

    def refused(self, call, *values):
        for value in values:
            with self.assertRaises(BadBatch, msg=repr(value)):
                call(value)

    def test_numbers(self):
        """Numbers have only the digits 0 to 9"""
        self.assertEqual([whole_number(text) for text in ("0", "007", "9" * 18)], [0, 7, 10**18 - 1])
        self.refused(whole_number, "", "-5", "+5", "1_000", "1.5", "٣", "²", "1e3", "9" * 19, "9" * 5000)

    def test_columns(self):
        """A line has five columns"""
        self.assertEqual(parse_line("\tDE lamp\t1-* each   5  "), Tier("DE", "lamp", 1, None, "each", 5))
        self.refused(parse_line, "DE lamp 1-* each", "DE lamp 1-* each 5 6", "DE lamp 1-* each 5 # cheap")

    def test_kinds(self):
        """The kind is each or fixed"""
        self.refused(parse_line, "DE lamp 1-* flat 5", "DE lamp 1-* Each 5", "DE lamp 1-* 5 each")

    def test_ranges(self):
        """A range starts with 1 or more and doesn't run backwards"""
        self.assertEqual(parse_line("DE lamp 7-7 each 5")[2:4], (7, 7))
        self.refused(parse_line, "DE lamp 0-5 each 5", "DE lamp 9-3 each 5", "DE lamp 5 each 5", "DE lamp *-5 each 5", "DE lamp 1- each 5",
                     "DE lamp 1-2-3 each 5")


class Schedules(unittest.TestCase):
    """Schedules"""

    def test_any_order(self):
        """Tiers can come in any order"""
        self.assertEqual(check_schedule([LAMP[2], LAMP[0], LAMP[1]]), LAMP)

    def test_every_quantity(self):
        """There is a price from unit 1 on, without an end"""
        for wrong in (tiers((2, None)), tiers((1, 5)), tiers((1, 5), (6, 10))):
            with self.assertRaises(BadBatch, msg=repr(wrong)):
                check_schedule(wrong)

    def test_gaps(self):
        """A gap is refused"""
        with self.assertRaises(BadBatch):
            check_schedule(tiers((1, 5), (7, None)))

    def test_overlaps(self):
        """An overlap is refused"""
        for wrong in (tiers((1, 5), (5, None)), tiers((1, None), (6, None)), tiers((1, 5), (1, 5), (6, None)), tiers((1, 9), (2, 3), (4, None))):
            with self.assertRaises(BadBatch, msg=repr(wrong)):
                check_schedule(wrong)


class Batches(unittest.TestCase):
    """Batches"""

    def setUp(self):
        self.tariffs = Tariffs()
        self.tariffs.load(SMALL)

    def total(self, country, product, quantity=1):
        return self.tariffs.quote(country, [(product, quantity)])["total"]

    def failed(self, text):
        with self.assertRaises(BadBatch) as caught:
            self.tariffs.load(text)
        return caught.exception

    def test_line_numbers(self):
        """An error has the number of the line in the file"""
        self.assertEqual(self.failed("# March\n\nDE lamp 1-* each 5\n   # more\nDE sofa 1-* each x\nDE bed").line, 5)
        self.assertIn("line 1", str(self.failed("DE")))
        self.assertIsNone(self.failed("DE lamp 1-5 each 5").line)

    def test_lines_before_schedules(self):
        """Lines are checked before schedules"""
        self.assertEqual(self.failed("DE lamp 2-* each 5\nDE sofa 1-* each -1x").line, 2)

    def test_nothing_after_a_mistake(self):
        """A batch with a mistake changes nothing"""
        for text in ("DE lamp 1-* each 1\nDE sofa 1-5 each 1", "FR lamp 1-* each 1\nDE lamp"):
            self.failed(text)
            self.assertEqual([self.total("DE", "lamp"), self.total("DE", "sofa"), self.total("NO", "lamp")], [300, 900, 500])
            with self.assertRaises(UnknownCountry):
                self.total("FR", "lamp")

    def test_other_schedules_stay(self):
        """Only the schedules in the batch are replaced"""
        self.tariffs.load("DE lamp 1-1 each 10\nDE lamp 2-* each 1")
        self.assertEqual([self.total("DE", "lamp", 3), self.total("DE", "sofa"), self.total("NO", "lamp")], [12, 900, 500])
        self.tariffs.load("# nothing new\n")
        self.assertEqual(self.total("DE", "lamp", 3), 12)


class Costs(unittest.TestCase):
    """Costs"""

    def test_tiers(self):
        """Every unit costs what its own tier says"""
        plain = [Tier("DE", "lamp", 1, 10, "each", 300), Tier("DE", "lamp", 11, 20, "each", 200), Tier("DE", "lamp", 21, None, "each", 0)]
        self.assertEqual([tier_cost(plain, n) for n in (1, 10, 11, 20, 1000)], [300, 3000, 3200, 5000, 5000])

    def test_fixed(self):
        """A fixed tier costs its cents once"""
        fees = [Tier("DE", "lamp", 1, 5, "fixed", 1000), Tier("DE", "lamp", 6, None, "fixed", 700)]
        self.assertEqual([tier_cost(fees[:1], n) for n in (1, 5)], [1000, 1000])
        self.assertEqual([tier_cost(LAMP, n) for n in (1, 2, 3, 12)], [1000, 1000, 1300, 3800])
        self.assertEqual([tier_cost(fees, n) for n in (5, 6, 60)], [1000, 1700, 1700])

    def test_same_product_twice(self):
        """The same product twice counts once"""
        self.assertEqual(merge_items([("lamp", 6), ("sofa", 1), ("lamp", 5)]), [("lamp", 11), ("sofa", 1)])
        tariffs = Tariffs()
        tariffs.load("DE lamp 1-1 fixed 1000\nDE lamp 2-* each 10")
        self.assertEqual(tariffs.quote("DE", [("lamp", 1), ("lamp", 1)]), {"lines": [{"product": "lamp", "quantity": 2, "cents": 1010}], "total": 1010})

    def test_quantities(self):
        """A quantity is a whole number from 1"""
        self.assertEqual(merge_items([]), [])
        for quantity in (0, -1, True, 2.0, "2", None):
            with self.assertRaises(BadOrder, msg=repr(quantity)):
                merge_items([("lamp", 1), ("sofa", quantity)])


class Quotes(unittest.TestCase):
    """Orders"""

    def test_which_error(self):
        """The order of the errors is fixed"""
        tariffs = Tariffs()
        tariffs.load(SMALL + "\nDE gold 1-1 each 1\nDE gold 2-* each 999999999999999999")
        for country, items, error in (("XX", [("lamp", 1), ("bed", 0)], BadOrder), ("XX", [("bed", 1)], UnknownCountry),
                                      ("DE", [("bed", 1), ("lamp", 0)], BadOrder), ("DE", [("gold", 99), ("bed", 1)], UnknownProduct)):
            with self.assertRaises(error, msg=repr((country, items))):
                tariffs.quote(country, items)

    def test_largest_total(self):
        """A total can have exactly 64 bits"""
        tariffs = Tariffs()
        tariffs.load("DE gold 1-1 fixed 223372036854775816\nDE gold 2-* each 999999999999999999\nDE pin 1-* each 1\nDE air 1-* each 0")
        self.assertEqual(tariffs.quote("DE", [("gold", 10), ("air", 3)])["total"], MAX_TOTAL)
        for items in ([("gold", 10), ("pin", 1)], [("pin", MAX_TOTAL), ("gold", 1)], [("gold", 11)]):
            with self.assertRaises(TooLarge, msg=repr(items)):
                tariffs.quote("DE", items)
