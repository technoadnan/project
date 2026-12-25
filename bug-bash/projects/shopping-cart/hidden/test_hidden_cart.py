import copy
import unittest

from cart import Cart, Invalid, NotFound, check_quantity
from catalogue import CATALOGUE


class Base(unittest.TestCase):
    def setUp(self):
        self.cart = Cart(CATALOGUE)

    def lines(self, cart=None):
        return [f"{line['product']} {line['size']} {line['quantity']}" for line in (cart or self.cart).snapshot()["lines"]]

    def refused(self, error, *calls):
        """Each call raises this error and changes nothing."""
        for call in calls:
            before = self.cart.snapshot()
            with self.assertRaises(error):
                call()
            self.assertEqual(self.cart.snapshot(), before)


class Quantities(Base):
    """Quantities"""

    def test_whole_numbers(self):
        """Only whole numbers from the lowest to 99 count"""
        self.assertEqual([check_quantity(n, 0) for n in (0, 1, 99)], [0, 1, 99])
        for quantity, lowest in ((0, 1), (-1, 0), (100, 0), (1.5, 0), (2.0, 0), (True, 0)):
            with self.assertRaises(Invalid, msg=quantity):
                check_quantity(quantity, lowest)

    def test_limit_of_a_line(self):
        """A line never holds more than 99 pieces"""
        self.cart.add("tee", "M", 98)
        self.refused(Invalid, lambda: self.cart.add("tee", "M", 2), lambda: self.cart.update("tee", "M", 100))
        self.cart.add("tee", "M", 1)
        self.refused(Invalid, lambda: self.cart.add("tee", "M"))
        self.cart.add("tee", "S", 99)
        self.assertEqual(self.lines(), ["tee M 99", "tee S 99"])


class Lines(Base):
    """Lines"""

    def test_sizes(self):
        """Each size has its own line"""
        self.cart.add("tee", "M")
        self.cart.add("tee", "S", 2)
        self.cart.update("tee", "S", 5)
        self.assertEqual(self.lines(), ["tee M 1", "tee S 5"])

    def test_add_again(self):
        """Adding again raises the quantity, and the line keeps its place"""
        self.cart.add("tee", "M")
        self.cart.add("coat", "L")
        self.cart.add("tee", "M", 3)
        self.assertEqual(self.lines(), ["tee M 4", "coat L 1"])

    def test_update_keeps_the_place(self):
        """A new quantity doesn't move a line"""
        for product, size in (("tee", "M"), ("coat", "L"), ("scarf", "one size")):
            self.cart.add(product, size)
        self.cart.update("tee", "M", 7)
        self.cart.update("coat", "L", 1)
        self.assertEqual(self.lines(), ["tee M 7", "coat L 1", "scarf one size 1"])

    def test_zero(self):
        """Zero removes a line, and it comes back at the end"""
        self.cart.add("tee", "M", 2)
        self.cart.add("coat", "L")
        self.cart.update("tee", "M", 0)
        self.assertEqual(self.lines(), ["coat L 1"])
        self.cart.add("tee", "M")
        self.assertEqual(self.lines(), ["coat L 1", "tee M 1"])

    def test_update_needs_a_line(self):
        """`update` doesn't create lines"""
        self.cart.add("tee", "M")
        self.refused(NotFound, lambda: self.cart.update("coat", "L", 2), lambda: self.cart.update("coat", "L", 0),
                     lambda: self.cart.update("hat", "L", 1))

    def test_unknown_size(self):
        """A size that doesn't exist is refused"""
        self.refused(NotFound, lambda: self.cart.add("tee", "XL"), lambda: self.cart.add("jeans", "M"), lambda: self.cart.add("tee", None),
                     lambda: self.cart.add("hat", "M"))


class Snapshots(Base):
    """Snapshots"""

    def test_in_cart(self):
        """`in_cart` counts all sizes of a product"""
        self.cart.add("tee", "M", 2)
        self.cart.add("coat", "L")
        self.cart.add("tee", "S", 3)
        self.assertEqual([(p["id"], p["in_cart"]) for p in self.cart.snapshot()["products"]], [("tee", 5), ("jeans", 0), ("scarf", 0), ("coat", 1)])

    def test_exact_totals(self):
        """Totals are exact beyond 32 and 53 bits"""
        gown = {"id": "gown", "name": "Gown", "price_cents": 9_007_199_254_740_993, "sizes": ["M"]}
        ring = {"id": "ring", "name": "Ring", "price_cents": 2**31 - 1, "sizes": ["M"]}
        cart = Cart([gown, ring])
        cart.add("gown", "M", 99)
        cart.add("ring", "M", 99)
        snapshot = cart.snapshot()
        self.assertEqual([line["total_cents"] for line in snapshot["lines"]], [891_712_726_219_358_307, 212_600_881_053])
        self.assertEqual(snapshot["total_cents"], 891_712_938_820_239_360)

    def test_small_totals(self):
        """No cent is lost with ordinary prices"""
        for price in (1, 29, 57, 115, 1999, 4035):
            cart = Cart([{"id": "x", "name": "X", "price_cents": price, "sizes": ["M"]}])
            cart.add("x", "M", 99)
            total = cart.snapshot()["total_cents"]
            self.assertEqual((total, type(total)), (price * 99, int))

    def test_snapshots_are_independent(self):
        """Changing a snapshot changes nothing"""
        self.cart.add("tee", "M", 2)
        first = self.cart.snapshot()
        kept = copy.deepcopy(first)
        first["products"][0]["sizes"].append("XXL")
        first["products"].reverse()
        first["lines"][0]["quantity"] = 50
        first["lines"].clear()
        self.assertEqual(self.cart.snapshot(), kept)
        self.assertEqual(CATALOGUE[0]["sizes"], ["S", "M", "L"])

    def test_snapshots_stay(self):
        """A snapshot stays as it is when the cart changes"""
        self.cart.add("tee", "M", 2)
        first = self.cart.snapshot()
        kept = copy.deepcopy(first)
        self.cart.add("tee", "M")
        self.cart.add("coat", "L")
        self.assertEqual(first, kept)

    def test_two_carts(self):
        """Two carts have nothing in common"""
        other = Cart(CATALOGUE)
        self.cart.add("tee", "M")
        self.assertEqual((self.lines(), self.lines(other)), (["tee M 1"], []))
