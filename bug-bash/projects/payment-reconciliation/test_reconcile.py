import unittest

from reconcile import Duplicate, Invalid, Reconciler, clean_invoice, find_invoice, is_named, parse_payment, to_cents


class ReconcileTests(unittest.TestCase):
    def test_to_cents(self):
        self.assertEqual([to_cents(text) for text in ("120", "120.00", "0.50")], [12000, 12000, 50])
        with self.assertRaises(Invalid):
            to_cents("abc")

    def test_parsing(self):
        self.assertEqual(parse_payment("p1, 120.00, invoice INV-7"), {"id": "p1", "amount": 12000, "memo": "invoice INV-7"})
        self.assertEqual(clean_invoice({"id": "INV-7", "amount": "80.00", "due": "2026-03-01"}),
                         {"id": "INV-7", "amount": 8000, "due": "2026-03-01"})
        self.assertTrue(is_named("INV-7", "invoice INV-7"))

    def test_find_invoice(self):
        invoices = [{"id": "A", "amount": 500, "due": "2026-03-01"}, {"id": "B", "amount": 900, "due": "2026-03-02"}]
        found = [find_invoice({"id": "p", "amount": amount, "memo": memo}, invoices, 10)
                 for amount, memo in ((500, "for B"), (900, ""), (495, ""), (600, ""))]
        self.assertEqual([(invoice and invoice["id"], how) for invoice, how in found],
                         [("B", "memo"), ("B", "exact"), ("A", "close"), (None, None)])

    def test_register_and_pay(self):
        service = Reconciler()
        self.assertEqual(service.register([{"id": "INV-1", "amount": "10.00", "due": "2026-03-01"},
                                           {"id": "INV-2", "amount": "20.00", "due": "2026-03-01"}]), 2)
        self.assertEqual(service.pay(["p1,20.00,"], key="k"), [{"payment": "p1", "invoice": "INV-2", "how": "exact"}])
        self.assertEqual(service.open_ids(), ["INV-1"])
        with self.assertRaises(Duplicate):
            service.register([{"id": "INV-2", "amount": "20.00", "due": "2026-03-01"}])


if __name__ == "__main__":
    unittest.main()
