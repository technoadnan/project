import copy
import unittest

from transactions import InvalidTransaction, TransactionList, UnknownFilter, to_item


def transaction(name, kind="debit", **more):
    return {"id": name, "kind": kind, "location": "Blue Door, Oslo", "amount": "€18.50", "date": "2 Mar", **more}


THREE = [transaction("t2"), transaction("t1", "credit"), transaction("t3")]


class Items(unittest.TestCase):
    """Items"""

    def test_texts(self):
        """Texts are copied with every space"""
        strange = transaction(" t1", location="  Café\u00a0Nord ,  Oslo\n", amount="−€ 1.250,00 ", date="")
        self.assertEqual(to_item(strange), strange)

    def test_internal_fields(self):
        """Other fields don't reach the page"""
        self.assertEqual(to_item(transaction("t1", note="blocked?", card="4242")), transaction("t1"))
        history = TransactionList()
        history.load([transaction("t1", note="blocked?")])
        self.assertEqual(history.snapshot()["items"], [transaction("t1")])

    def test_invalid(self):
        """Wrong kinds, types and missing fields are refused"""
        for wrong in (transaction("t1", "Credit"), transaction("t1", ""), transaction("t1", "all"), transaction("t1", amount=18.5),
                      transaction("t1", location=None), transaction(7), {}, None, "t1", [transaction("t1")]):
            with self.assertRaises(InvalidTransaction, msg=repr(wrong)):
                to_item(wrong)


class Base(unittest.TestCase):
    def setUp(self):
        self.history = TransactionList()
        self.history.load(THREE)

    def ids(self):
        return [item["id"] for item in self.history.snapshot()["items"]]

    def active(self):
        return [f["name"] for f in self.history.snapshot()["filters"] if f["active"]]


class Loading(Base):
    """Loading"""

    def test_replaces(self):
        """A new list replaces the old one"""
        self.history.load([transaction("t9")])
        self.assertEqual(self.ids(), ["t9"])
        self.history.load(iter([]))
        self.assertEqual(self.ids(), [])

    def test_same_id(self):
        """Nothing is left out, not even the same transaction twice"""
        self.history.load([transaction("a"), transaction("a"), transaction("b"), transaction("a", "credit")])
        self.assertEqual(self.ids(), ["a", "a", "b", "a"])

    def test_invalid_list(self):
        """A list with a mistake changes nothing"""
        for position in range(3):
            wrong = [transaction("t7"), transaction("t8")]
            wrong.insert(position, transaction("t9", amount=None))
            with self.assertRaises(InvalidTransaction):
                self.history.load(wrong)
            self.assertEqual(self.ids(), ["t2", "t1", "t3"])

    def test_filter_stays(self):
        """The filter stays on when a new list arrives"""
        self.history.show("credit")
        self.history.load([transaction("t4", "credit"), transaction("t5")])
        self.assertEqual((self.ids(), self.active()), (["t4"], ["credit"]))

    def test_later_changes_of_the_input(self):
        """Changing the list afterwards changes nothing"""
        mine = copy.deepcopy(THREE)
        self.history.load(mine)
        mine[0]["location"] = "changed"
        mine.pop()
        self.assertEqual(self.history.snapshot()["items"], THREE)


class Filtering(Base):
    """Filtering"""

    def test_back_and_forth(self):
        """Filters hide, and nothing gets lost"""
        found = []
        for name in ("credit", "debit", "all", "credit", "all"):
            self.history.show(name)
            found.append(self.ids())
        self.assertEqual(found, [["t1"], ["t2", "t3"], ["t2", "t1", "t3"], ["t1"], ["t2", "t1", "t3"]])

    def test_unknown_filter(self):
        """An unknown filter is refused, and the old one stays"""
        self.history.show("debit")
        for name in ("Credit", "", None, "both"):
            with self.assertRaises(UnknownFilter, msg=repr(name)):
                self.history.show(name)
        self.assertEqual((self.ids(), self.active()), (["t2", "t3"], ["debit"]))

    def test_counts(self):
        """The numbers count the whole list"""
        for name in ("all", "credit", "debit"):
            self.history.show(name)
            filters = self.history.snapshot()["filters"]
            self.assertEqual([(f["name"], f["count"]) for f in filters], [("all", 3), ("credit", 1), ("debit", 2)])
            self.assertEqual(self.active(), [name])

    def test_messages(self):
        """The message tells why there is nothing"""
        self.assertIsNone(self.history.snapshot()["message"])
        self.history.load([transaction("t1")])
        self.history.show("credit")
        self.assertEqual(self.history.snapshot()["message"], "No credits.")
        self.history.load([transaction("t1", "credit")])
        self.history.show("debit")
        self.assertEqual(self.history.snapshot()["message"], "No debits.")
        self.history.load([])
        self.assertEqual(self.history.snapshot()["message"], "No transactions yet.")


class Snapshots(Base):
    """Snapshots"""

    def test_changing_a_snapshot(self):
        """Changing a snapshot changes nothing else"""
        first, second = self.history.snapshot(), self.history.snapshot()
        first["items"][0]["amount"] = "changed"
        first["items"].pop()
        first["filters"][0]["active"] = False
        self.assertEqual(second["items"], THREE)
        self.assertEqual(self.history.snapshot(), second)

    def test_old_snapshots(self):
        """An old snapshot doesn't change when the list does"""
        first = self.history.snapshot()
        kept = copy.deepcopy(first)
        self.history.show("credit")
        self.history.load([transaction("t9")])
        self.assertEqual(first, kept)
