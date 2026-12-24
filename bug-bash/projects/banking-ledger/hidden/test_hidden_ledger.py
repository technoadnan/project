import unittest

from ledger import (Duplicate, InvalidAmount, InvalidTime, InvalidTransfer, Ledger, NotEnoughMoney, UnknownAccount,
                    UnknownPayment)


class Base(unittest.TestCase):
    def setUp(self):
        self.ledger = self.fresh()

    def fresh(self, **balances):
        ledger = Ledger()
        for name, amount in (balances or {"ada": 500, "bob": 0, "cy": 0}).items():
            ledger.create_account(1, name)
            if amount:
                ledger.deposit(1, name, amount)
        return ledger

    def balance(self, name, now=1000, at=None):
        return self.ledger.balance_at(now, name, now if at is None else at)


class Input(Base):
    """Amounts and times"""

    def test_amounts(self):
        """Amounts are whole numbers of at least 1"""
        for amount in (0, -1, True, 1.5, 2.0, "5", None):
            for call in (lambda: self.ledger.deposit(2, "ada", amount), lambda: self.ledger.transfer(2, [("ada", "bob", amount)]),
                         lambda: self.ledger.schedule(2, "ada", amount, 5)):
                with self.assertRaises(InvalidAmount, msg=repr(amount)):
                    call()

    def test_time_goes_forward(self):
        """An earlier time than before is refused and changes nothing"""
        self.ledger.deposit(10, "ada", 5)
        for call in (lambda: self.ledger.deposit(9, "ada", 5), lambda: self.ledger.top_spenders(9, 1),
                     lambda: self.ledger.balance_at(9, "ada", 5), lambda: self.ledger.create_account(9, "dee")):
            with self.assertRaises(InvalidTime):
                call()
        self.assertEqual(self.ledger.deposit(10, "ada", 5), 510)

    def test_accounts(self):
        """Unknown accounts, used names and transfers to the same account"""
        for call in (lambda: self.ledger.transfer(2, [("ada", "nobody", 5)]), lambda: self.ledger.schedule(2, "nobody", 5, 5),
                     lambda: self.ledger.merge(2, "ada", "nobody"), lambda: self.balance("nobody")):
            with self.assertRaises(UnknownAccount):
                call()
        for call in (lambda: self.ledger.transfer(1000, [("ada", "ada", 5)]), lambda: self.ledger.merge(1000, "ada", "ada")):
            with self.assertRaises(InvalidTransfer):
                call()


class Scheduled(Base):
    """Scheduled payments"""

    def test_exact_time(self):
        """A payment due now is carried out before the call"""
        payment = self.ledger.schedule(5, "ada", 200, delay=10)
        self.assertEqual(self.ledger.deposit(15, "ada", 1), 301)
        with self.assertRaises(UnknownPayment):
            self.ledger.cancel(15, payment)

    def test_questions_catch_up(self):
        """Questions carry out payments too"""
        self.ledger.schedule(5, "ada", 200, delay=10)
        self.ledger.schedule(5, "ada", 100, delay=20)
        self.assertEqual(self.ledger.top_spenders(16, 1), [("ada", 200)])
        self.assertEqual(self.ledger.balance_at(26, "ada", 26), 200)

    def test_order(self):
        """The payment that is due first gets the money"""
        self.ledger.schedule(2, "ada", 400, delay=50)
        self.ledger.schedule(3, "ada", 300, delay=10)
        self.assertEqual(self.balance("ada"), 200)

    def test_same_due_time(self):
        """At the same time, the one scheduled first gets the money"""
        self.ledger.schedule(2, "ada", 300, delay=8)
        self.ledger.schedule(4, "ada", 400, delay=6)
        self.assertEqual(self.balance("ada"), 200)

    def test_counts_at_its_due_time(self):
        """A payment shows up in the past at its due time"""
        self.ledger.schedule(5, "ada", 200, delay=10)
        self.assertEqual([self.ledger.balance_at(500, "ada", at) for at in (14, 15, 100, 500)], [500, 300, 300, 300])

    def test_skipped_for_good(self):
        """A payment without enough money isn't tried again"""
        payment = self.ledger.schedule(5, "ada", 501, delay=10)
        self.ledger.schedule(5, "ada", 500, delay=11)
        self.assertEqual(self.ledger.deposit(20, "ada", 900), 900)
        self.assertEqual(self.balance("ada", 30), 900)
        with self.assertRaises(UnknownPayment):
            self.ledger.cancel(40, payment)

    def test_failed_calls_catch_up(self):
        """A call that fails has still carried out what was due"""
        self.ledger.schedule(5, "ada", 200, delay=10)
        with self.assertRaises(NotEnoughMoney):
            self.ledger.transfer(15, [("ada", "bob", 301)])
        self.assertEqual(self.balance("ada", 16), 300)


class Batches(Base):
    """Batches of transfers"""

    def test_money_can_travel(self):
        """Money that arrives can be sent on in the same batch"""
        self.ledger.transfer(5, [("ada", "bob", 500), ("bob", "cy", 300), ("cy", "ada", 100)])
        self.assertEqual([self.balance(name) for name in ("ada", "bob", "cy")], [100, 200, 200])

    def test_rolls_back(self):
        """One failing transfer undoes the batch, whatever the reason"""
        for last, error in ((("cy", "bob", 999), NotEnoughMoney), (("ada", "nobody", 1), UnknownAccount),
                            (("ada", "bob", 0), InvalidAmount), (("bob", "bob", 1), InvalidTransfer)):
            with self.assertRaises(error):
                self.ledger.transfer(5, [("ada", "bob", 100), ("bob", "cy", 50), last])
        self.assertEqual([self.balance(name, 6) for name in ("ada", "bob", "cy")], [500, 0, 0])
        self.assertEqual(self.ledger.top_spenders(6, 3), [("ada", 0), ("bob", 0), ("cy", 0)])
        self.assertEqual(self.balance("ada", 7, at=5), 500)


class Spending(Base):
    """Spending"""

    def test_what_counts(self):
        """Transfers and carried-out payments count, deposits and skipped payments don't"""
        self.ledger.transfer(2, [("ada", "bob", 100)])
        self.ledger.schedule(3, "ada", 50, delay=1)
        self.ledger.schedule(3, "ada", 9999, delay=1)
        self.ledger.schedule(3, "ada", 25, delay=100)
        self.assertEqual(self.ledger.top_spenders(10, 1), [("ada", 150)])

    def test_ties(self):
        """The same spending is sorted by name"""
        self.ledger = self.fresh(zoe=50, bob=50, ada=50, max=50)
        self.ledger.transfer(2, [("zoe", "max", 20), ("bob", "max", 20), ("ada", "max", 5)])
        self.assertEqual(self.ledger.top_spenders(3, 3), [("bob", 20), ("zoe", 20), ("ada", 5)])
        self.assertEqual(len(self.ledger.top_spenders(3, 99)), 4)


class Merging(Base):
    """Merging accounts"""

    def test_everything_moves_along(self):
        """Spending and scheduled payments move along with the balance"""
        self.ledger.transfer(2, [("ada", "bob", 300), ("bob", "cy", 40)])
        payment = self.ledger.schedule(3, "bob", 60, delay=100)
        self.ledger.schedule(3, "bob", 10, delay=50)
        self.ledger.merge(4, "ada", "bob")
        self.assertEqual(self.ledger.top_spenders(5, 5), [("ada", 340), ("cy", 0)])
        self.assertEqual(self.ledger.deposit(60, "ada", 1), 200 + 260 - 10 + 1)
        self.ledger.cancel(61, payment)

    def test_pasts_stay_apart(self):
        """Before the merge both accounts have their own past, afterwards one is gone"""
        self.ledger.deposit(5, "bob", 70)
        self.ledger.merge(10, "ada", "bob")
        self.assertEqual([self.ledger.balance_at(20, "bob", at) for at in (4, 5, 9)], [0, 70, 70])
        self.assertEqual([self.ledger.balance_at(20, "ada", at) for at in (9, 10)], [500, 570])
        for call in (lambda: self.ledger.balance_at(20, "bob", 10), lambda: self.ledger.deposit(20, "bob", 1)):
            with self.assertRaises(UnknownAccount):
                call()
        with self.assertRaises(Duplicate):
            self.ledger.create_account(21, "bob")


class Past(Base):
    """Questions about the past"""

    def test_includes_the_moment(self):
        """The answer includes everything that happened at that time"""
        self.ledger.deposit(10, "ada", 1)
        self.ledger.deposit(10, "ada", 2)
        self.assertEqual([self.ledger.balance_at(20, "ada", at) for at in (9, 10, 11)], [500, 503, 503])

    def test_before_the_account(self):
        """An account that wasn't open yet is unknown"""
        self.ledger.create_account(10, "dee")
        with self.assertRaises(UnknownAccount):
            self.ledger.balance_at(20, "dee", 9)
        self.assertEqual(self.ledger.balance_at(20, "dee", 10), 0)

    def test_the_future(self):
        """Nobody can ask for the future"""
        with self.assertRaises(InvalidTime):
            self.ledger.balance_at(20, "ada", 21)
