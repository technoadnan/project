import unittest

from report import Invalid, clean_date, sales_report
from sample import open_database

MARCH = {"from": "2027-03-01", "to": "2027-03-31"}


class ReportTests(unittest.TestCase):
    def setUp(self):
        self.db = open_database(":memory:")
        self.addCleanup(self.db.close)
        self.db.executescript("""
            INSERT INTO customers VALUES (1, 'Ada', 'north'), (2, 'Bob', 'south'), (3, 'Cy', 'north');
            INSERT INTO items VALUES (1, 'lamp'), (2, 'rug');
            INSERT INTO sales (customer_id, item_id, quantity, unit_cents, status, sold_at) VALUES
                (1, 1, 5, 100, 'paid', '2027-03-04 10:00:00'), (2, 2, 2, 900, 'open', '2027-03-05 11:30:00'),
                (3, 1, 1, 100, 'paid', '2027-03-06 09:15:00'), (3, 1, 9, 100, 'paid', '2027-04-02 09:15:00');
        """)

    def test_report(self):
        report = sales_report(self.db, {**MARCH, "top": 2})
        self.assertEqual(report["totals"], {"customers": 3, "quantity": 8, "cents": 2400})
        self.assertEqual(report["customers_by_quantity"], [{"id": 1, "name": "Ada", "quantity": 5}, {"id": 2, "name": "Bob", "quantity": 2}])
        self.assertEqual(report["customers_by_spend"], [{"id": 2, "name": "Bob", "cents": 1800}, {"id": 1, "name": "Ada", "cents": 500}])
        self.assertEqual(report["items_by_quantity"], [{"id": 1, "name": "lamp", "quantity": 6}, {"id": 2, "name": "rug", "quantity": 2}])

    def test_filters(self):
        for name, value, customers in (("status", "paid", 2), ("region", "south", 1), ("item", "lamp", 2)):
            self.assertEqual(sales_report(self.db, {**MARCH, name: value})["totals"]["customers"], customers, name)

    def test_dates(self):
        self.assertEqual(clean_date("2027-03-04"), "2027-03-04")
        for request in ({"from": "2027-03-01"}, {**MARCH, "to": "2027-02-30"}):
            with self.assertRaises(Invalid):
                sales_report(self.db, request)


if __name__ == "__main__":
    unittest.main()
