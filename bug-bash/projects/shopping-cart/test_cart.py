import unittest

from cart import Cart, Invalid, NotFound
from catalogue import CATALOGUE


class CartTests(unittest.TestCase):
    def setUp(self):
        self.cart = Cart(CATALOGUE)

    def lines(self):
        return [(line["product"], line["size"], line["quantity"]) for line in self.cart.snapshot()["lines"]]

    def test_empty_cart(self):
        snapshot = self.cart.snapshot()
        self.assertEqual([product["id"] for product in snapshot["products"]], ["tee", "jeans", "scarf", "coat"])
        self.assertEqual((snapshot["lines"], snapshot["pieces"], snapshot["total_cents"]), ([], 0, 0))

    def test_add(self):
        self.cart.add("scarf", "one size")
        self.cart.add("tee", "M", 3)
        self.assertEqual(self.lines(), [("scarf", "one size", 1), ("tee", "M", 3)])
        snapshot = self.cart.snapshot()
        self.assertEqual(snapshot["lines"][1], {"product": "tee", "name": "T-shirt", "size": "M", "quantity": 3, "total_cents": 5997})
        self.assertEqual((snapshot["pieces"], snapshot["total_cents"]), (4, 8397))

    def test_update(self):
        self.cart.add("jeans", "32")
        self.cart.update("jeans", "32", 5)
        self.assertEqual(self.lines(), [("jeans", "32", 5)])

    def test_mistakes(self):
        with self.assertRaises(NotFound):
            self.cart.add("hat", "M")
        for quantity in (0, 100, -1):
            with self.assertRaises(Invalid):
                self.cart.add("tee", "M", quantity)


if __name__ == "__main__":
    unittest.main()
