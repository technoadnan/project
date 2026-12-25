import unittest

from form import PaymentForm, UnknownField, valid_cvv, valid_month, valid_name, valid_number, valid_year

GOOD = {"number": "4242 4242 4242 4242", "name": "Ada Stone", "month": "04", "year": "2030", "cvv": "123"}


class FormTests(unittest.TestCase):
    def setUp(self):
        self.form = PaymentForm(current_year=2027)

    def test_checks(self):
        self.assertTrue(valid_number(GOOD["number"]) and valid_number("4242424242424242"))
        self.assertTrue(valid_name("Ada Stone") and valid_month("12") and valid_year("2027", 2027) and valid_cvv("123", GOOD["number"]))
        self.assertFalse(valid_number("4242") or valid_name("4") or valid_month("13") or valid_year("2026", 2027) or valid_cvv("12", ""))

    def test_new_form(self):
        snapshot = self.form.snapshot()
        self.assertEqual(list(snapshot["fields"]), ["number", "name", "month", "year", "cvv"])
        self.assertFalse(snapshot["can_submit"] or any(field["valid"] or field["touched"] for field in snapshot["fields"].values()))

    def test_fill_in(self):
        for field, value in GOOD.items():
            self.form.change(field, value)
            self.form.blur(field)
        snapshot = self.form.snapshot()
        self.assertTrue(snapshot["can_submit"])
        self.assertEqual(snapshot["fields"]["year"], {"value": "2030", "valid": True, "touched": True, "error": None})

    def test_message(self):
        self.form.change("month", "13")
        self.form.blur("month")
        self.assertEqual(self.form.snapshot()["fields"]["month"]["error"], "Enter the month with two digits, like 04.")

    def test_unknown_field(self):
        with self.assertRaises(UnknownField):
            self.form.change("colour", "red")


if __name__ == "__main__":
    unittest.main()
