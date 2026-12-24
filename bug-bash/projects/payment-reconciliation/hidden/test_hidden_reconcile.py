import unittest

from racecheck import races
from reconcile import (Duplicate, Invalid, KeyConflict, Reconciler, clean_invoice, find_invoice, is_named, parse_payment,
                       to_cents)


def invoice(invoice_id, amount="10.00", due="2026-03-01"):
    return {"id": invoice_id, "amount": amount, "due": due}


def service_with(*invoices, tolerance=50):
    service = Reconciler(tolerance)
    service.register(list(invoices))
    return service


def matched(results):
    return [(result["invoice"], result["how"]) for result in results]


class Reading(unittest.TestCase):
    """Reading amounts, lines and invoices"""

    def test_amounts(self):
        """Every amount becomes exactly the right number of cents"""
        for cents in (1999, 1, 110, 2010, 5835, 101499, 113, 435):
            self.assertEqual(to_cents(f"{cents // 100}.{cents % 100:02}"), cents)

    def test_invalid_amounts(self):
        """Other forms of numbers are invalid"""
        for text in ("0", "0.00", "-5", "1e3", "12.345", "12.3", "1,000.00", "nan", "", " 5", "5.", ".50", "٣", None, 12, 1.5):
            with self.assertRaises(Invalid, msg=repr(text)):
                to_cents(text)

    def test_commas_in_the_memo(self):
        """A memo keeps its commas"""
        self.assertEqual(parse_payment(" p1 , 5.00 , rent, March, INV-7 "),
                         {"id": "p1", "amount": 500, "memo": "rent, March, INV-7"})

    def test_broken_lines(self):
        """Lines without three parts or an id are invalid"""
        for line in ("", "p1,5.00", "p1", " ,5.00,memo", "p1,five,memo", None, 7):
            with self.assertRaises(Invalid, msg=repr(line)):
                parse_payment(line)

    def test_dates(self):
        """Only real dates in one form are valid"""
        self.assertEqual(clean_invoice(invoice("A", due="2028-02-29"))["due"], "2028-02-29")
        for due in ("2026-3-1", "20260301", "2026-02-30", "2026-W09-7", "2026-03-01T00:00", "soon", "", None, 20260301):
            with self.assertRaises(Invalid, msg=repr(due)):
                clean_invoice(invoice("A", due=due))

    def test_invoice_ids(self):
        """An id has 1 to 40 letters, digits and dashes"""
        for wrong in ("", "INV 7", "x" * 41, None, 7):
            with self.assertRaises(Invalid, msg=repr(wrong)):
                clean_invoice(invoice(wrong))


class Matching(unittest.TestCase):
    """Finding the invoice"""

    def test_whole_ids(self):
        """An id inside of a longer one doesn't count"""
        self.assertEqual([is_named("INV-1", memo) for memo in ("INV-12", "XINV-1", "INV-1", "(INV-1)", "pays INV-1, INV-12")],
                         [False, False, True, True, True])

    def test_any_case(self):
        """Upper and lower case don't matter"""
        self.assertTrue(is_named("INV-7", "Rechnung inv-7."))
        self.assertTrue(is_named("inv-7", "INV-7"))

    def find(self, amount, memo="", tolerance=50):
        invoices = [{"id": "C", "amount": 1000, "due": "2026-03-09"}, {"id": "B", "amount": 1000, "due": "2026-03-02"},
                    {"id": "A", "amount": 1000, "due": "2026-03-02"}, {"id": "D", "amount": 1030, "due": "2026-01-01"},
                    {"id": "E", "amount": 5000, "due": "2026-05-01"}]
        found, how = find_invoice({"id": "p", "amount": amount, "memo": memo}, invoices, tolerance)
        return found and found["id"], how

    def test_exact_before_close(self):
        """An exact amount wins over an earlier invoice that is close"""
        self.assertEqual(self.find(1000)[1], "exact")
        self.assertEqual(self.find(1030), ("D", "exact"))

    def test_memo_first(self):
        """The memo wins, whatever the amount"""
        self.assertEqual(self.find(1000, "for e"), ("E", "memo"))
        self.assertEqual(self.find(1, "E"), ("E", "memo"))

    def test_ties(self):
        """The earliest due date wins, then the first id"""
        self.assertEqual(self.find(1000), ("A", "exact"))
        self.assertEqual(self.find(1010), ("D", "close"))
        self.assertEqual(self.find(7, "c, b"), ("B", "memo"))

    def test_edge_of_the_tolerance(self):
        """A difference of exactly the tolerance is close enough, up and down"""
        self.assertEqual([self.find(amount)[0] for amount in (5050, 4950, 5051, 4949)], ["E", "E", None, None])
        self.assertEqual(self.find(5001, tolerance=0), (None, None))


class Batches(unittest.TestCase):
    """Batches"""

    def test_invoices_together(self):
        """A wrong invoice stops the whole batch"""
        service = service_with(invoice("OLD"))
        for batch, error in (([invoice("A"), invoice("B", amount="x")], Invalid), ([invoice("A"), invoice("A")], Duplicate),
                             ([invoice("A"), invoice("OLD")], Duplicate)):
            with self.assertRaises(error):
                service.register(batch)
            self.assertEqual(service.open_ids(), ["OLD"])

    def test_settled_ids_stay_taken(self):
        """The id of a settled invoice can't be used again"""
        service = service_with(invoice("A"))
        service.pay(["p,10.00,"], "k")
        with self.assertRaises(Duplicate):
            service.register([invoice("A")])

    def test_one_invoice_two_payments(self):
        """Two payments in one batch settle two invoices"""
        service = service_with(invoice("A"), invoice("B", "10.20"))
        results = service.pay(["p1,10.00,", "p2,10.00,", "p3,10.00,A"], "k")
        self.assertEqual(matched(results), [("A", "exact"), ("B", "close"), (None, None)])
        self.assertEqual([result["payment"] for result in results], ["p1", "p2", "p3"])

    def test_broken_payment(self):
        """A broken line settles nothing and leaves the key free"""
        service = service_with(invoice("A"))
        with self.assertRaises(Invalid):
            service.pay(["p1,10.00,A", "p2,oops,"], "k")
        self.assertEqual(service.open_ids(), ["A"])
        self.assertEqual(matched(service.pay(["p1,10.00,A"], "k")), [("A", "memo")])

    def test_key_is_required(self):
        """A batch needs a key"""
        for key in (None, "", 5):
            with self.assertRaises(Invalid):
                service_with(invoice("A")).pay(["p1,10.00,"], key)


class Repeats(unittest.TestCase):
    """Repeated requests"""

    def test_replay(self):
        """A repeated request gets the first results and settles nothing"""
        service = service_with(invoice("A"), invoice("B"))
        first = service.pay(["p1,10.00,"], "k")
        self.assertEqual(service.pay(["p1,10.00,"], "k"), first)
        self.assertEqual(service.open_ids(), ["B"])
        self.assertEqual(matched(service.pay(["p1,10.00,"], "another")), [("B", "exact")])

    def test_conflict(self):
        """The same key with other lines is refused"""
        service = service_with(invoice("A"), invoice("B"))
        service.pay(["p1,10.00,"], "k")
        for lines in (["p1,10.01,"], ["p1,10.00,", "p2,10.00,"], []):
            with self.assertRaises(KeyConflict):
                service.pay(lines, "k")
        self.assertEqual(service.open_ids(), ["B"])

    def test_results_are_copies(self):
        """Changing the results doesn't change the replay"""
        service = service_with(invoice("A"))
        lines = ["p1,10.00,"]
        for _ in range(3):
            results = service.pay(lines, "k")
            self.assertEqual(results, [{"payment": "p1", "invoice": "A", "how": "exact"}])
            results[0]["invoice"] = "changed"
            results.clear()


class SameMoment(unittest.TestCase):
    """Requests at the same moment"""

    def test_two_batches(self):
        """Two batches can't settle the same invoice"""
        for service, a, b in races(lambda: service_with(invoice("A")), lambda s: s.pay(["p1,10.00,"], "k1"),
                                   lambda s: s.pay(["p2,10.00,"], "k2"), limit=80):
            self.assertEqual(sorted(matched(a) + matched(b), key=str), [("A", "exact"), (None, None)])

    def test_same_key(self):
        """The same request twice at once gets one set of results"""
        send = lambda s: s.pay(["p1,10.00,"], "k")
        for service, a, b in races(lambda: service_with(invoice("A"), invoice("B")), send, send, limit=80):
            self.assertEqual(a, b)
            self.assertEqual(service.open_ids(), ["B"])

    def test_same_invoice(self):
        """Two batches with the same new invoice: one is refused"""
        send = lambda s: s.register([invoice("A")])
        for service, a, b in races(Reconciler, send, send, limit=80):
            self.assertEqual(sum(isinstance(result, Duplicate) for result in (a, b)), 1)
