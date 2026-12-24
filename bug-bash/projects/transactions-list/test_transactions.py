import unittest

from transactions import InvalidTransaction, TransactionList, to_item


def transaction(name, kind="debit", **more):
    return {"id": name, "kind": kind, "location": "Blue Door, Oslo", "amount": "€18.50", "date": "2 Mar", **more}


class TransactionTests(unittest.TestCase):
    def setUp(self):
        self.history = TransactionList()

    def ids(self):
        return [item["id"] for item in self.history.snapshot()["items"]]

    def test_to_item(self):
        self.assertEqual(to_item(transaction("t1")), transaction("t1"))
        with self.assertRaises(InvalidTransaction):
            to_item({"id": "t1"})

    def test_empty(self):
        self.assertEqual(self.history.snapshot(), {
            "items": [], "message": "No transactions yet.",
            "filters": [{"name": "all", "count": 0, "active": True}, {"name": "credit", "count": 0, "active": False},
                        {"name": "debit", "count": 0, "active": False}]})

    def test_load(self):
        self.history.load([transaction("t2"), transaction("t1", "credit"), transaction("t3")])
        self.assertEqual(self.ids(), ["t2", "t1", "t3"])
        self.assertEqual([f["count"] for f in self.history.snapshot()["filters"]], [3, 1, 2])

    def test_filter(self):
        self.history.load([transaction("t2"), transaction("t1", "credit"), transaction("t3")])
        self.history.show("debit")
        self.assertEqual(self.ids(), ["t2", "t3"])
        self.assertEqual([f["name"] for f in self.history.snapshot()["filters"] if f["active"]], ["debit"])


if __name__ == "__main__":
    unittest.main()
