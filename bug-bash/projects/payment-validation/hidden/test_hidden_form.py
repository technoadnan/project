import copy
import unittest

from form import (FIELDS, MESSAGES, PaymentForm, UnknownField, is_digits, valid_cvv, valid_month, valid_name, valid_number,
                  valid_year)

GOOD = {"number": "4242 4242 4242 4242", "name": "Ada Stone", "month": "04", "year": "2030", "cvv": "123"}


class Checks(unittest.TestCase):
    """Checking fields"""

    def all(self, check, *texts):
        self.assertEqual([text for text in texts if not check(text)], [])

    def none(self, check, *texts):
        self.assertEqual([text for text in texts if check(text)], [])

    def test_digits(self):
        """Only 0 to 9 are digits"""
        self.all(lambda text: is_digits(text, 3), "012", "999")
        self.none(lambda text: is_digits(text, 3), "", "12", "1234", "12a", "1 2", "12²", "١٢٣", "４２４", "-12", "+12", "1.2", "12\n")

    def test_spaces_in_numbers(self):
        """Single spaces between digits are fine"""
        self.all(valid_number, "4242 4242 4242 4242", "4242424242424242", "424242 4242424242")
        self.none(valid_number, " 4242 4242 4242 4242", "4242 4242 4242 4242 ", "4242  4242 4242 4242", "4242-4242-4242-4242", "4242\t424242424242", "")

    def test_length_of_numbers(self):
        """16 digits, or 15 for cards with 34 and 37"""
        self.all(valid_number, "5555 5555 5555 4444", "3782 822463 10005", "3400 0000 0000 009")
        self.none(valid_number, "4222222222222", "378282246310005 0", "4242 4242 4242 4242 426", "3782822463100055", "555555555555553")

    def test_check_digit(self):
        """A typo in one digit is noticed"""
        number = "4111111111111111"
        self.all(valid_number, number, "4000056655665556")
        self.none(valid_number, *(number[:place] + "7" + number[place + 1:] for place in range(16)))

    def test_names(self):
        """Names from all over the world are fine"""
        self.all(valid_name, "José O'Neil", "Anne-Marie Müller", "Dr. Li", "Мария", "山田 太郎", "Bo", "D’Arc")
        self.none(valid_name, "", "  ", "A", "J. ", "--", "Ada 2", "ada@example.com", "Ada_Stone")

    def test_months(self):
        """Two digits from 01 to 12"""
        self.all(valid_month, *(f"{month:02}" for month in range(1, 13)))
        self.none(valid_month, "", "0", "00", "4", "13", "004", " 4", "4 ", "-4", "1.")

    def test_years(self):
        """The current year and ten more"""
        self.all(lambda text: valid_year(text, 2027), "2027", "2030", "2037")
        self.none(lambda text: valid_year(text, 2027), "2026", "2038", "9999", "27", "02027", "")
        self.assertTrue(valid_year("2038", 2028))

    def test_security_codes(self):
        """Three digits, or four for cards with 34 and 37"""
        amex = "3782 822463 10005"
        found = [valid_cvv(code, number) for number in (GOOD["number"], amex, "", "3 7") for code in ("123", "1234")]
        self.assertEqual(found, [True, False, False, True, True, False, False, True])
        self.none(lambda text: valid_cvv(text, amex), "", "12", "12345", "12a4")


class Base(unittest.TestCase):
    def setUp(self):
        self.form = PaymentForm(current_year=2027)

    def fill(self, touch=FIELDS, **changes):
        for field, value in {**GOOD, **changes}.items():
            self.form.change(field, value)
            if field in touch:
                self.form.blur(field)

    def field(self, name):
        return self.form.snapshot()["fields"][name]


class Typing(Base):
    """Typing and leaving"""

    def test_stored_as_typed(self):
        """Spaces around a value are kept"""
        self.form.change("name", "  Ada ")
        self.assertEqual(self.field("name")["value"], "  Ada ")
        self.form.change("month", "04 ")
        self.assertEqual((self.field("month")["value"], self.field("month")["valid"]), ("04 ", False))

    def test_typing_does_not_touch(self):
        """Only leaving a field marks it as touched"""
        self.form.change("month", "1")
        self.assertFalse(self.field("month")["touched"])
        self.form.blur("year")
        self.assertEqual([self.field(name)["touched"] for name in FIELDS], [False, False, False, True, False])

    def test_code_follows_the_number(self):
        """A new card number changes whether the code is valid"""
        self.fill()
        self.form.change("number", "3782 822463 10005")
        self.assertFalse(self.field("cvv")["valid"])
        self.form.change("cvv", "1234")
        self.assertTrue(self.form.can_submit())
        self.form.change("number", GOOD["number"])
        self.assertFalse(self.form.can_submit())

    def test_valid_and_invalid_again(self):
        """Each change counts at once"""
        self.fill()
        for value, valid in (("4", False), ("12", True), ("123", False), ("", False)):
            self.form.change("month", value)
            self.assertEqual(self.field("month")["valid"], valid, value)

    def test_unknown_fields(self):
        """Unknown fields are refused and leave nothing behind"""
        for call in (lambda: self.form.change("colour", "red"), lambda: self.form.blur("colour")):
            with self.assertRaises(UnknownField):
                call()
        self.assertEqual(tuple(self.form.snapshot()["fields"]), FIELDS)


class Messages(Base):
    """Messages and sending"""

    def test_no_message_while_typing(self):
        """A message waits until the field is left"""
        self.form.change("number", "42")
        self.assertIsNone(self.field("number")["error"])
        self.form.blur("number")
        self.assertEqual(self.field("number")["error"], MESSAGES["number"])
        self.form.change("number", GOOD["number"])
        self.assertIsNone(self.field("number")["error"])

    def test_empty_field(self):
        """An empty field that was left has a message"""
        self.form.blur("name")
        self.assertEqual([self.field(name)["error"] for name in FIELDS], [None, MESSAGES["name"], None, None, None])

    def test_sending(self):
        """All five fields have to be valid and touched"""
        self.fill(touch=("number", "name", "month", "year"))
        self.assertFalse(self.form.can_submit())
        self.form.blur("cvv")
        self.assertTrue(self.form.can_submit())
        self.assertTrue(self.form.snapshot()["can_submit"])

    def test_reset(self):
        """After a reset the form is like new"""
        self.fill()
        self.form.reset()
        self.assertEqual(self.form.snapshot(), PaymentForm(2027).snapshot())
        self.assertFalse(self.form.can_submit())
        self.fill()
        self.assertTrue(self.form.can_submit())

    def test_snapshots(self):
        """Snapshots don't change, and changing them changes nothing"""
        self.fill()
        first = self.form.snapshot()
        kept = copy.deepcopy(first)
        self.form.change("name", "Bob")
        self.assertEqual(first, kept)
        second = self.form.snapshot()
        second["fields"]["month"]["value"] = "99"
        second["fields"].clear()
        self.assertEqual(self.field("month")["value"], "04")
