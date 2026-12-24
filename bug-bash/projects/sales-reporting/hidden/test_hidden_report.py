import os
import sqlite3
import tempfile
import unittest

from report import Invalid, clean_date, clean_request, sales_report
from sample import fill, open_database

MARCH = {"from": "2027-03-01", "to": "2027-03-31"}


class Request(unittest.TestCase):
    """The request"""

    def refused(self, **fields):
        for name, values in fields.items():
            for value in values:
                with self.assertRaises(Invalid, msg=f"{name} = {value!r}"):
                    clean_request({**MARCH, name: value})

    def test_form_of_a_day(self):
        """A day has only one form"""
        self.assertEqual(clean_date("2028-02-29"), "2028-02-29")
        for text in ("20270304", "2027-W09-4", "2027W094", "2027-3-4", "2027-02-29", "2027-03-04 10:00", " 2027-03-04", "", None, 20270304):
            with self.assertRaises(Invalid, msg=repr(text)):
                clean_date(text)

    def test_all_fields(self):
        """Missing fields get their defaults"""
        self.assertEqual(clean_request(MARCH), {**MARCH, "top": 10, "status": None, "region": None, "item": None})
        full = {**MARCH, "top": 100, "status": "paid", "region": "north", "item": "lamp"}
        self.assertEqual(clean_request(full), full)

    def test_unknown_field(self):
        """A typo in a field is noticed"""
        self.refused(regoin=["north"], limit=[5], From=["2027-03-01"])

    def test_range(self):
        """A range doesn't run backwards"""
        clean_request({"from": "2027-03-01", "to": "2027-03-01"})
        with self.assertRaises(Invalid):
            clean_request({"from": "2027-03-02", "to": "2027-03-01"})

    def test_top(self):
        """top goes from 1 to 100"""
        self.assertEqual(clean_request({**MARCH, "top": 1})["top"], 1)
        self.refused(top=[0, -1, 101, True, "5", 2.0, None])

    def test_status(self):
        """Only four statuses exist"""
        self.refused(status=["Paid", "", "returned", 1, ["paid"]])

    def test_empty_filters(self):
        """An empty filter is a mistake"""
        self.assertIsNone(clean_request({**MARCH, "region": None})["region"])
        self.refused(region=["", "  ", 5], item=["", 0, ["lamp"]])


class Base(unittest.TestCase):
    path = ":memory:"

    def setUp(self):
        self.db = open_database(self.path)
        self.addCleanup(self.db.close)
        for n, name in enumerate(("lamp", "rug", "cup"), 1):
            self.db.execute("INSERT INTO items VALUES (?, ?)", (n, name))
        self.db.commit()

    def customers(self, *names, region="north"):
        for name in names:
            self.db.execute("INSERT INTO customers (name, region) VALUES (?, ?)", (name, region))
        self.db.commit()

    def sell(self, customer, quantity=1, item=1, cents=100, status="paid", at="2027-03-10 12:00:00"):
        self.db.execute("INSERT INTO sales (customer_id, item_id, quantity, unit_cents, status, sold_at) VALUES (?, ?, ?, ?, ?, ?)",
                        (customer, item, quantity, cents, status, at))
        self.db.commit()

    def report(self, **fields):
        return sales_report(self.db, {**MARCH, **fields})


class Sales(Base):
    """Which sales count"""

    def test_first_and_last_day(self):
        """The first and the last day belong to the range"""
        self.customers("Ada")
        for quantity, at in ((1, "2027-02-28 23:59:59"), (2, "2027-03-01 00:00:00"), (4, "2027-03-31 08:00:00"),
                             (8, "2027-03-31 23:59:59"), (16, "2027-04-01 00:00:00")):
            self.sell(1, quantity, at=at)
        self.assertEqual(self.report()["totals"]["quantity"], 14)
        self.assertEqual(self.report(**{"from": "2027-03-31"})["totals"]["quantity"], 12)

    def test_last_day_of_all(self):
        """The last day that Python knows works too"""
        self.assertEqual(self.report(to="9999-12-31")["totals"]["quantity"], 0)

    def test_values_are_not_sql(self):
        """A value never becomes SQL"""
        self.customers("Ada")
        self.customers("Bob", region="o'north")
        self.db.execute("INSERT INTO items VALUES (4, 'Jack''s lamp')")
        self.sell(1)
        self.sell(2, 2, item=4)
        self.assertEqual(self.report(item="Jack's lamp")["totals"]["quantity"], 2)
        self.assertEqual(self.report(region="o'north")["items_by_quantity"], [{"id": 4, "name": "Jack's lamp", "quantity": 2}])
        for value in ("' OR 1=1 --", "x' OR '1'='1", "north' --", "%", "?"):
            self.assertEqual(self.report(region=value)["totals"]["customers"], 0, value)
            self.assertEqual(self.report(item=value)["customers_by_spend"], [], value)

    def test_all_filters_at_once(self):
        """All filters have to match"""
        self.customers("Ada")
        self.customers("Bob", region="south")
        for customer, quantity, item, status in ((1, 1, 1, "paid"), (1, 2, 1, "open"), (1, 4, 2, "paid"), (2, 8, 1, "paid")):
            self.sell(customer, quantity, item, status=status)
        report = self.report(region="north", item="lamp", status="paid")
        self.assertEqual(report["totals"], {"customers": 1, "quantity": 1, "cents": 100})
        self.assertEqual(report["customers_by_quantity"], [{"id": 1, "name": "Ada", "quantity": 1}])


class Numbers(Base):
    """Totals and rankings"""

    def test_a_customer_counts_once(self):
        """A customer with several sales counts once"""
        self.customers("Ada", "Bob", "Cy")
        for customer in (1, 1, 2, 1):
            self.sell(customer, 2, cents=250)
        self.assertEqual(self.report()["totals"], {"customers": 2, "quantity": 8, "cents": 2000})

    def test_no_sales(self):
        """Without sales everything is 0"""
        self.customers("Ada")
        report = self.report()
        self.assertEqual(report, {"totals": {"customers": 0, "quantity": 0, "cents": 0}, "customers_by_quantity": [],
                                  "customers_by_spend": [], "items_by_quantity": []})
        self.assertEqual({type(value) for value in report["totals"].values()}, {int})

    def test_same_name(self):
        """Two customers with the same name are two entries"""
        self.customers("Ada", "Ada", "Bob")
        for customer, quantity in ((1, 3), (2, 2), (3, 4)):
            self.sell(customer, quantity)
        self.assertEqual([(entry["id"], entry["quantity"]) for entry in self.report()["customers_by_quantity"]], [(3, 4), (1, 3), (2, 2)])

    def test_equal_values(self):
        """Equal values are sorted by name, then by id"""
        self.customers("Mia", "Cy", "Zoe", "Cy", "Ada")
        for customer in (3, 4, 1, 2, 5):
            self.sell(customer, 2, item=1 + customer % 3)
        report = self.report(top=4)
        self.assertEqual([entry["id"] for entry in report["customers_by_quantity"]], [5, 2, 4, 1])
        self.assertEqual([entry["id"] for entry in report["customers_by_spend"]], [5, 2, 4, 1])
        self.assertEqual([entry["name"] for entry in report["items_by_quantity"]], ["cup", "rug", "lamp"])

    def test_quantity_and_spend(self):
        """The two rankings of customers can differ"""
        self.customers("Ada", "Bob")
        self.sell(1, 9, cents=10)
        self.sell(2, 1, cents=10**15 + 1)
        report = self.report(top=1)
        self.assertEqual(report["customers_by_quantity"], [{"id": 1, "name": "Ada", "quantity": 9}])
        self.assertEqual(report["customers_by_spend"], [{"id": 2, "name": "Bob", "cents": 10**15 + 1}])


class Work(Base):
    """What the database does"""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = os.path.join(folder.name, "sales.db")
        super().setUp()

    def test_rows(self):
        """A report fetches at most 3 * top + 1 rows"""
        fetched = []

        class Cursor(sqlite3.Cursor):
            def __next__(self):
                fetched.append(super().__next__())
                return fetched[-1]

            def fetchone(self):
                fetched.append(super().fetchone())
                return fetched[-1]

            def fetchall(self):
                rows = super().fetchall()
                fetched.extend(rows)
                return rows

            def fetchmany(self, *args):
                rows = super().fetchmany(*args)
                fetched.extend(rows)
                return rows

        class Connection(sqlite3.Connection):
            def cursor(self, factory=Cursor):
                return super().cursor(factory)

            def execute(self, *args):
                return self.cursor().execute(*args)

        self.db.executescript("DELETE FROM items")
        fill(self.db, 300)
        db = sqlite3.connect(self.path, factory=Connection)
        self.addCleanup(db.close)
        report = sales_report(db, {"from": "2027-02-01", "to": "2027-05-31", "top": 3})
        self.assertEqual([len(report[name]) for name in ("customers_by_quantity", "customers_by_spend", "items_by_quantity")], [3, 3, 3])
        self.assertLessEqual(len(fetched), 10)

    def test_a_sale_in_the_middle(self):
        """A sale that arrives in the middle is in all numbers or in none"""
        self.customers("Ada")
        self.sell(1, 5)
        other = sqlite3.connect(self.path, timeout=0)
        self.addCleanup(other.close)
        queries = []

        def watch(sql):
            if not sql.lstrip().upper().startswith(("SELECT", "WITH")):
                return
            queries.append(sql)
            if len(queries) == 2:
                try:
                    other.execute("INSERT INTO sales (customer_id, item_id, quantity, unit_cents, status, sold_at) "
                                  "VALUES (1, 1, 100, 100, 'paid', '2027-03-10 12:00:00')")
                    other.commit()
                except sqlite3.OperationalError:
                    other.rollback()

        self.db.set_trace_callback(watch)
        report = self.report()
        self.db.set_trace_callback(None)
        self.assertEqual(report["totals"]["quantity"], report["customers_by_quantity"][0]["quantity"])
        self.assertEqual(report["totals"]["quantity"], report["items_by_quantity"][0]["quantity"])

    def test_nothing_stays_open(self):
        """Afterwards no transaction is open"""
        self.assertEqual(self.report(), self.report())
        self.assertFalse(self.db.in_transaction)
        with self.assertRaises(Invalid):
            self.report(to="soon")
        self.assertFalse(self.db.in_transaction)
