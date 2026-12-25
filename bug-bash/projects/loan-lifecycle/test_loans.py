import unittest

from loans import InsufficientFunds, InvalidAmount, LoanNotFound, LoanService, UnknownUser, WrongState


class LoanTests(unittest.TestCase):
    def setUp(self):
        self.service = LoanService({"ada": 500, "bob": 1000, "cy": 1000})

    def total(self):
        return sum(self.service.balance(user) for user in ("ada", "bob", "cy"))

    def test_create(self):
        loan = self.service.create_loan("ada", 300)
        self.assertEqual(loan, {"id": loan["id"], "borrower": "ada", "lender": None, "amount": 300, "repaid": 0,
                                "status": "pending", "payments": []})
        self.assertEqual(self.service.balance("ada"), 500)
        with self.assertRaises(InvalidAmount):
            self.service.create_loan("ada", 0)

    def test_fund_and_repay(self):
        loan = self.service.create_loan("ada", 300)
        self.assertEqual(self.service.fund(loan["id"], "bob")["status"], "active")
        self.assertEqual((self.service.balance("ada"), self.service.balance("bob")), (800, 700))
        self.assertEqual(self.service.repay(loan["id"], 300)["status"], "repaid")
        self.assertEqual((self.service.balance("ada"), self.service.balance("bob")), (500, 1000))

    def test_repay_in_two_parts(self):
        loan = self.service.create_loan("ada", 300)
        self.service.fund(loan["id"], "bob")
        self.service.repay(loan["id"], 100)
        self.assertEqual(self.service.repay(loan["id"], 200)["status"], "repaid")

    def test_total_stays_the_same(self):
        loan = self.service.create_loan("ada", 300)
        self.service.fund(loan["id"], "bob")
        with self.assertRaises(InvalidAmount):
            self.service.repay(loan["id"], 350)
        self.assertEqual(self.total(), 2500)

    def test_errors(self):
        loan = self.service.create_loan("ada", 5000)
        with self.assertRaises(InsufficientFunds):
            self.service.fund(loan["id"], "bob")
        with self.assertRaises(UnknownUser):
            self.service.fund(loan["id"], "nobody")
        with self.assertRaises(LoanNotFound):
            self.service.get_loan(99)
        with self.assertRaises(WrongState):
            self.service.repay(self.service.create_loan("ada", 10)["id"], 10)


if __name__ == "__main__":
    unittest.main()
