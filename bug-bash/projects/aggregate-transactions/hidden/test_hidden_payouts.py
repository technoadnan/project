import unittest

from csv_files import read_contracts, read_transactions
from models import Contract, Receivable, Transaction
from payouts import aggregate, divide, payout_rows, requested

DAY = "2027-03-05"


def paid(amount, merchant="m1", card="visa", date=DAY):
    return Transaction("t", "c", merchant, card, date, amount)


def contract(name, kind, value, merchant="m1", card="visa", date=DAY):
    return Contract(name, merchant, card, date, kind, value)


def short(rows):
    return [(row.to, row.amount) for row in rows]


class Aggregating(unittest.TestCase):
    """Receivables"""

    def test_three_things(self):
        """Merchant, card type and date make a receivable"""
        found = aggregate([paid(1), paid(2, "m2"), paid(4, card="amex"), paid(8, date="2027-03-06"), paid(16), paid(32, card="amex")])
        self.assertEqual({(r.merchant, r.card, r.date): r.amount for r in found},
                         {("m1", "visa", DAY): 17, ("m2", "visa", DAY): 2, ("m1", "amex", DAY): 36, ("m1", "visa", "2027-03-06"): 8})
        self.assertEqual(len(found), 4)

    def test_order(self):
        """Receivables come in the order of their first transaction"""
        found = aggregate([paid(1, "m9"), paid(2, "m1"), paid(4, "m5"), paid(8, "m1"), paid(16, "m9", date="2027-01-01")])
        self.assertEqual([(r.merchant, r.amount) for r in found], [("m9", 1), ("m1", 10), ("m5", 4), ("m9", 16)])

    def test_refunds(self):
        """A receivable can add up to 0, or less"""
        found = aggregate([paid(500), paid(-500), paid(300, "m2"), paid(-400, "m2")])
        self.assertEqual([r.amount for r in found], [0, -100])

    def test_nothing(self):
        """Without transactions there is nothing"""
        self.assertEqual(aggregate(iter([])), [])
        self.assertEqual(payout_rows([], [contract("k1", "fixed", 5)]), [])


class Percentages(unittest.TestCase):
    """Percentages"""

    def test_rounded_down(self):
        """Fractions of a cent are cut off"""
        self.assertEqual([requested(contract("k", "percent", 1250), n) for n in (4999, 4, 7, 8)], [624, 0, 0, 1])
        self.assertEqual([requested(contract("k", "percent", 1), n) for n in (9_999, 10_000)], [0, 1])
        self.assertEqual(requested(contract("k", "percent", 10_000), 4999), 4999)

    def test_large_amounts(self):
        """Large amounts are exact to the cent"""
        self.assertEqual(requested(contract("k", "percent", 10_000), 10**17 + 1), 10**17 + 1)
        self.assertEqual(requested(contract("k", "percent", 5_000), 2 * 10**17 + 2), 10**17 + 1)
        self.assertIs(type(requested(contract("k", "percent", 5_000), 100)), int)


class Dividing(unittest.TestCase):
    """Dividing a receivable"""

    def rows(self, amount, *contracts):
        rows = divide(Receivable("m1", "visa", DAY, amount), contracts)
        self.assertEqual({(row.merchant, row.card, row.date) for row in rows}, {("m1", "visa", DAY)})
        return short(rows)

    def test_original_amount(self):
        """Percentages mean the original amount"""
        found = self.rows(1000, contract("k1", "fixed", 400), contract("k2", "percent", 5000), contract("k3", "percent", 1000))
        self.assertEqual(found, [("k1", 400), ("k2", 500), ("k3", 100), ("m1", 0)])

    def test_not_enough(self):
        """Nobody gets more than what is left"""
        found = self.rows(1000, contract("k1", "percent", 7000), contract("k2", "fixed", 500))
        self.assertEqual(found, [("k1", 700), ("k2", 300), ("m1", 0)])
        self.assertEqual(self.rows(100, contract("k1", "fixed", 101)), [("k1", 100), ("m1", 0)])

    def test_contracts_without_money(self):
        """A contract that gets nothing has no row"""
        found = self.rows(100, contract("k1", "fixed", 0), contract("k2", "percent", 50), contract("k3", "fixed", 60))
        self.assertEqual(found, [("k3", 60), ("m1", 40)])

    def test_row_of_the_merchant(self):
        """The merchant always has the last row"""
        self.assertEqual(self.rows(500, contract("k1", "percent", 10_000)), [("k1", 500), ("m1", 0)])
        self.assertEqual(self.rows(0), [("m1", 0)])

    def test_below_zero(self):
        """Below 0 no contract gets anything"""
        self.assertEqual(self.rows(-500, contract("k1", "fixed", 100), contract("k2", "percent", 5000)), [("m1", -500)])

    def test_same_contract_twice(self):
        """Every contract counts, also when two look the same"""
        self.assertEqual(self.rows(100, contract("k1", "fixed", 30), contract("k1", "fixed", 30)), [("k1", 30), ("k1", 30), ("m1", 40)])


class Everything(unittest.TestCase):
    """Everything together"""

    def test_matching(self):
        """A contract is for exactly one receivable"""
        contracts = [contract("k1", "fixed", 1, card="amex"), contract("k2", "fixed", 2), contract("k3", "fixed", 4, date="2027-03-06"),
                     contract("k4", "fixed", 8, merchant="m2")]
        self.assertEqual(short(payout_rows([paid(100), paid(50, card="amex")], contracts)), [("k2", 2), ("m1", 98), ("k1", 1), ("m1", 49)])

    def test_iterators(self):
        """Input can come from an iterator"""
        transactions = [paid(100, f"m{n}") for n in range(5)]
        contracts = [contract(f"k{n}", "fixed", 10 + n, f"m{n}") for n in range(5)]
        found = payout_rows(iter(transactions), iter(contracts))
        self.assertEqual([row.amount for row in found if row.to.startswith("k")], [10, 11, 12, 13, 14])

    def test_many(self):
        """Many contracts are read once, not once per receivable"""
        reads = []

        class Watched(Contract):
            def __getattribute__(self, name):
                if name in ("merchant", "card", "date"):
                    reads.append(name)
                return super().__getattribute__(name)

        contracts = [Watched(f"k{n}", f"m{n}", "visa", DAY, "fixed", 1) for n in range(200)]
        self.assertEqual(len(payout_rows([paid(5, f"m{n}") for n in range(200)], contracts)), 400)
        self.assertLessEqual(len(reads), 4000)

    def test_files(self):
        """The examples in data/ add up"""
        with open("data/transactions.csv", encoding="utf-8") as one, open("data/contracts.csv", encoding="utf-8") as two:
            rows = payout_rows(read_transactions(one), read_contracts(two))
        self.assertEqual(sum(row.amount for row in rows), 7899)
        self.assertEqual(short(rows), [("m2", 2000), ("k1", 1000), ("k2", 624), ("m1", 3375), ("k3", 900), ("m1", 0), ("m1", 0)])
