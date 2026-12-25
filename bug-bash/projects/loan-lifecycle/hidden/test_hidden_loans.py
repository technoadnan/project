import random
import unittest

from loans import (InsufficientFunds, InvalidAmount, LoanError, LoanService, NotAllowed, UnknownUser, WrongState)
from racecheck import races

START = {"ada": 500, "bob": 1000, "cy": 1000}


def total(service):
    return sum(service.balance(user) for user in START)


class Base(unittest.TestCase):
    def setUp(self):
        self.service = LoanService(START)

    def active(self, amount=300):
        loan = self.service.create_loan("ada", amount)
        return self.service.fund(loan["id"], "bob")["id"]


class Asking(Base):
    """Creating and reading loans"""

    def test_amounts(self):
        """Amounts are whole numbers of cents, at least 1"""
        loan_id = self.active()
        for amount in (0, -5, True, 10.0, 10.5, "10", None):
            with self.assertRaises(InvalidAmount, msg=repr(amount)):
                self.service.create_loan("ada", amount)
            with self.assertRaises(InvalidAmount, msg=repr(amount)):
                self.service.repay(loan_id, amount)

    def test_unknown_borrower(self):
        """Only a user with an account can borrow, and a refused request uses no id"""
        with self.assertRaises(UnknownUser):
            self.service.create_loan("nobody", 10)
        self.assertEqual(self.service.create_loan("ada", 10)["id"], 1)

    def test_returned_loans_are_copies(self):
        """Changing a returned loan changes nothing, payments included"""
        loan_id = self.active(100)
        seen = [self.service.repay(loan_id, 10), self.service.get_loan(loan_id), self.service.loans_of("ada")[0]]
        for loan in seen:
            loan["status"] = "repaid"
            loan["payments"].append(90)
        fresh = self.service.get_loan(loan_id)
        self.assertEqual((fresh["status"], fresh["payments"], fresh["repaid"]), ("active", [10], 10))

    def test_older_copy_stays_the_same(self):
        """A loan returned earlier doesn't change later"""
        before = self.service.create_loan("ada", 100)
        self.service.fund(before["id"], "bob")
        self.assertEqual((before["status"], before["lender"]), ("pending", None))

    def test_loans_of(self):
        """Lists borrowed and funded loans, oldest first"""
        first = self.active(10)
        second = self.service.create_loan("bob", 20)["id"]
        self.service.create_loan("cy", 30)
        self.assertEqual([loan["id"] for loan in self.service.loans_of("bob")], [first, second])
        self.assertEqual([loan["id"] for loan in self.service.loans_of("ada")], [first])

    def test_services_are_separate(self):
        """Two services share nothing"""
        other = LoanService(START)
        mine = self.service.create_loan("ada", 100)
        theirs = other.create_loan("bob", 200)
        self.assertEqual(self.service.get_loan(mine["id"])["amount"], 100)
        self.assertEqual((theirs["id"], other.loans_of("ada")), (1, []))


class Funding(Base):
    """Funding"""

    def test_own_loan(self):
        """Nobody can fund their own loan"""
        loan = self.service.create_loan("ada", 100)
        with self.assertRaises(NotAllowed):
            self.service.fund(loan["id"], "ada")
        self.assertEqual(self.service.get_loan(loan["id"]), loan)

    def test_only_pending(self):
        """An active or repaid loan can't be funded"""
        loan_id = self.active(100)
        with self.assertRaises(WrongState):
            self.service.fund(loan_id, "cy")
        self.assertEqual((self.service.get_loan(loan_id)["lender"], self.service.balance("cy")), ("bob", 1000))
        self.service.repay(loan_id, 100)
        with self.assertRaises(WrongState):
            self.service.fund(loan_id, "cy")

    def test_last_cent(self):
        """A lender can lend everything and a borrower can repay with everything"""
        loan_id = self.active(1000)
        self.assertEqual(self.service.balance("bob"), 0)
        self.service.fund(self.service.create_loan("cy", 500)["id"], "ada")
        self.assertEqual(self.service.repay(loan_id, 1000)["status"], "repaid")
        self.assertEqual(self.service.balance("ada"), 0)

    def test_too_little_money(self):
        """A lender who can't pay leaves the loan as it was"""
        loan = self.service.create_loan("ada", 1001)
        with self.assertRaises(InsufficientFunds):
            self.service.fund(loan["id"], "bob")
        self.assertEqual(self.service.get_loan(loan["id"]), loan)
        self.assertEqual(self.service.loans_of("bob"), [])


class Repaying(Base):
    """Repaying"""

    def test_parts(self):
        """Payments add up, and the loan is repaid with the last one"""
        loan_id = self.active(300)
        states = [self.service.repay(loan_id, amount) for amount in (100, 150, 50)]
        self.assertEqual([(s["repaid"], s["status"]) for s in states], [(100, "active"), (250, "active"), (300, "repaid")])
        self.assertEqual(states[-1]["payments"], [100, 150, 50])
        with self.assertRaises(WrongState):
            self.service.repay(loan_id, 1)

    def test_too_much(self):
        """A payment over the rest is refused and moves nothing"""
        loan_id = self.active(300)
        self.service.repay(loan_id, 200)
        with self.assertRaises(InvalidAmount):
            self.service.repay(loan_id, 101)
        self.assertEqual((self.service.balance("ada"), self.service.balance("bob")), (600, 900))
        self.assertEqual(self.service.get_loan(loan_id)["payments"], [200])

    def test_borrower_is_broke(self):
        """A borrower who can't pay leaves everything as it was"""
        loan_id = self.active(300)
        self.service.fund(self.service.create_loan("cy", 700)["id"], "ada")
        before = self.service.get_loan(loan_id)
        with self.assertRaises(InsufficientFunds):
            self.service.repay(loan_id, 200)
        self.assertEqual((self.service.get_loan(loan_id), total(self.service)), (before, 2500))


class Money(Base):
    """Money is never lost or made"""

    def test_random_operations(self):
        """The total stays the same through 400 random calls"""
        dice = random.Random(7)
        users = list(START)
        for _ in range(400):
            loan_id = dice.randint(1, 60)
            action = dice.choice([lambda: self.service.create_loan(dice.choice(users), dice.randint(1, 400)),
                                  lambda: self.service.fund(loan_id, dice.choice(users)),
                                  lambda: self.service.repay(loan_id, dice.randint(1, 300))])
            try:
                action()
            except LoanError:
                pass
            self.assertEqual(total(self.service), 2500)
            self.assertGreaterEqual(min(self.service.balance(u) for u in users), 0)

    def pending(self):
        service = LoanService(START)
        service.create_loan("ada", 700)
        service.create_loan("ada", 700)
        return service

    def test_two_lenders(self):
        """Two lenders at the same moment: one pays"""
        for service, a, b in races(self.pending, lambda s: s.fund(1, "bob"), lambda s: s.fund(1, "cy")):
            self.assertEqual((total(service), service.balance("ada")), (2500, 1200))
            self.assertEqual(sum(isinstance(r, WrongState) for r in (a, b)), 1)

    def test_one_lender_two_loans(self):
        """One lender can't spend the same money twice"""
        for service, a, b in races(self.pending, lambda s: s.fund(1, "bob"), lambda s: s.fund(2, "bob")):
            self.assertEqual((service.balance("bob"), service.balance("ada")), (300, 1200))
            self.assertEqual(sum(isinstance(r, InsufficientFunds) for r in (a, b)), 1)

    def test_two_payments(self):
        """Two payments at the same moment never exceed the loan"""
        def setup():
            service = self.pending()
            service.fund(1, "bob")
            return service

        for service, a, b in races(setup, lambda s: s.repay(1, 400), lambda s: s.repay(1, 400)):
            loan = service.get_loan(1)
            self.assertEqual((loan["repaid"], loan["payments"], total(service)), (400, [400], 2500))
            self.assertEqual(sum(isinstance(r, InvalidAmount) for r in (a, b)), 1)
