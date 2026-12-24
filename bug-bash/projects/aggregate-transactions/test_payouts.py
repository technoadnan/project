import unittest

from models import Contract, Receivable, Row, Transaction
from payouts import aggregate, divide, payout_rows, requested

DAY = "2027-03-05"


def paid(amount, merchant="m1", card="visa", date=DAY):
    return Transaction("t", "c", merchant, card, date, amount)


def contract(name, kind, value, merchant="m1", card="visa", date=DAY):
    return Contract(name, merchant, card, date, kind, value)


class PayoutTests(unittest.TestCase):
    def test_aggregate(self):
        self.assertEqual(aggregate([paid(1500), paid(250, "m2"), paid(3499)]), [Receivable("m1", "visa", DAY, 4999), Receivable("m2", "visa", DAY, 250)])

    def test_requested(self):
        self.assertEqual(requested(contract("k1", "fixed", 700), 4000), 700)
        self.assertEqual(requested(contract("k2", "percent", 1250), 4000), 500)

    def test_divide(self):
        self.assertEqual(divide(Receivable("m1", "visa", DAY, 5000), [contract("k1", "percent", 1000), contract("k2", "fixed", 1200)]),
                         [Row("k1", "m1", "visa", DAY, 500), Row("k2", "m1", "visa", DAY, 1200), Row("m1", "m1", "visa", DAY, 3300)])

    def test_payout_rows(self):
        self.assertEqual(payout_rows([paid(1000), paid(300, "m2")], [contract("k1", "fixed", 100, "m2")]),
                         [Row("m1", "m1", "visa", DAY, 1000), Row("k1", "m2", "visa", DAY, 100), Row("m2", "m2", "visa", DAY, 200)])


if __name__ == "__main__":
    unittest.main()
