import unittest

from ledger import Duplicate, InvalidAmount, Ledger, NotEnoughMoney, UnknownAccount, UnknownPayment


class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.ledger = Ledger()
        self.ledger.create_account(1, "ada")
        self.ledger.create_account(1, "bob")
        self.ledger.deposit(2, "ada", 500)

    def test_money(self):
        self.ledger.transfer(3, [("ada", "bob", 200)])
        self.assertEqual(self.ledger.deposit(4, "bob", 50), 250)
        self.assertEqual(self.ledger.deposit(4, "ada", 1), 301)

    def test_schedule(self):
        self.assertEqual(self.ledger.schedule(5, "ada", 200, delay=10), "p1")
        self.assertEqual(self.ledger.deposit(14, "ada", 1), 501)
        self.assertEqual(self.ledger.deposit(16, "ada", 1), 302)

    def test_cancel(self):
        payment = self.ledger.schedule(5, "ada", 200, delay=10)
        self.ledger.cancel(6, payment)
        self.assertEqual(self.ledger.deposit(20, "ada", 1), 501)
        with self.assertRaises(UnknownPayment):
            self.ledger.cancel(21, payment)

    def test_top_spenders_and_merge(self):
        self.ledger.transfer(3, [("ada", "bob", 200)])
        self.ledger.transfer(4, [("bob", "ada", 50)])
        self.assertEqual(self.ledger.top_spenders(5, 2), [("ada", 200), ("bob", 50)])
        self.ledger.merge(6, "ada", "bob")
        self.assertEqual(self.ledger.deposit(7, "ada", 1), 501)

    def test_balance_at(self):
        self.ledger.deposit(10, "ada", 100)
        self.assertEqual([self.ledger.balance_at(20, "ada", at) for at in (5, 15)], [500, 600])

    def test_errors(self):
        with self.assertRaises(UnknownAccount):
            self.ledger.deposit(3, "nobody", 5)
        with self.assertRaises(InvalidAmount):
            self.ledger.deposit(3, "ada", 0)
        with self.assertRaises(NotEnoughMoney):
            self.ledger.transfer(3, [("ada", "bob", 501)])
        with self.assertRaises(Duplicate):
            self.ledger.create_account(3, "ada")


if __name__ == "__main__":
    unittest.main()
