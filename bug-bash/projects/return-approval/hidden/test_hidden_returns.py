import json
import unittest

from flatjson import ParseError, parse
from policy import evaluate


def line(**changes):
    fields = {"order_id": "A-1", "customer_id": "c7", "days": 3, "price_cents": 4999, "returns": 0, "opened": False}
    return json.dumps({**fields, **changes})


def result(**changes):
    return evaluate([line(**changes)])[0]


class Base(unittest.TestCase):
    def refused(self, *texts):
        for text in texts:
            with self.assertRaises(ParseError, msg=text[:60]):
                parse(text)


class Objects(Base):
    """Reading objects"""

    def test_each_line_alone(self):
        """A line contains only its own fields"""
        self.assertEqual(parse('{"a": 1}'), {"a": 1})
        self.assertEqual(parse('{"b": 2}'), {"b": 2})
        self.assertEqual(parse("{ }"), {})

    def test_commas(self):
        """A comma stands between two pairs"""
        self.refused('{"a": 1,}', '{"a": 1, }', '{,"a": 1}', '{"a": 1,, "b": 2}', "{,}")

    def test_duplicates(self):
        """A key can't appear twice"""
        self.refused('{"a": 1, "b": 2, "a": 3}', '{"a": 1, "a": 1}')

    def test_duplicates_with_escapes(self):
        """Two ways to write a key don't make two keys"""
        self.refused(r'{"id": 1, "\u0069d": 2}', r'{"a/b": 1, "a\/b": 2}')

    def test_rest_of_the_line(self):
        """Only spaces and tabs follow the object"""
        self.refused('{"a": 1} x', '{"a": 1}{"a": 1}', '{"a": 1}}', '{"a": 1},', '{"a": 1}\u00a0')
        self.assertEqual(parse('\t{"a": 1} \t '), {"a": 1})

    def test_unfinished(self):
        """A line that ends too early is a ParseError, wherever it ends"""
        whole = r'{"a": "x\u0041\n", "b": -12, "c": true}'
        self.refused(*(whole[:length] for length in range(len(whole))))


class Strings(Base):
    """Reading strings"""

    def test_escapes(self):
        """All escapes of JSON work"""
        self.assertEqual(parse(r'{"a": "\"\\\/\b\f\n\r\t\u00E9"}'), {"a": '"\\/\b\f\n\r\té'})

    def test_unknown_escapes(self):
        """Other escapes are errors"""
        self.refused(*(f'{{"a": "\\{char}"}}' for char in "xaNU0'v "))

    def test_hex_digits(self):
        """An escape has four real hex digits"""
        self.refused(*(f'{{"a": "\\u{digits}"}}' for digits in ("12", "+12f", "-12f", " 12f", "12f ", "1_2f", "0x1f", "12g4", "١٢٣٤")))

    def test_surrogate_pairs(self):
        """Two halves are one character"""
        self.assertEqual(parse(r'{"a": "\ud83d\ude00!\uD83D\uDE00"}'), {"a": "\U0001F600!\U0001F600"})
        self.assertEqual(parse('{"a": "\U0001F600"}'), {"a": "\U0001F600"})

    def test_half_surrogates(self):
        """One half is an error"""
        self.refused(r'{"a": "\ud83d"}', r'{"a": "\ude00"}', r'{"a": "\ud83d x"}', r'{"a": "\ud83d\n"}', r'{"a": "\ud83d\ud83d\ude00"}',
                     r'{"a": "\ude00\ud83d"}')

    def test_control_characters(self):
        """Control characters must be escaped"""
        self.refused('{"a": "x\ty"}', '{"a": "\x00"}', '{"a\x1f": 1}')
        self.assertEqual(parse('{"a": "\x7f\u2028"}'), {"a": "\x7f\u2028"})


class Numbers(Base):
    """Reading numbers"""

    def test_format(self):
        """A number has digits from 0 to 9 and no leading zero"""
        self.assertEqual(parse('{"a": 0, "b": -0, "c": 10, "d": -305}'), {"a": 0, "b": 0, "c": 10, "d": -305})
        self.refused(*(f'{{"a": {number}}}' for number in ("007", "-01", "00", "+1", "1.0", "1e3", "0x1f", "1_000", "-", "٣", "1٣")))

    def test_limits(self):
        """64 bits, and both limits are included"""
        self.assertEqual(parse('{"a": 9223372036854775807, "b": -9223372036854775808}'), {"a": 2**63 - 1, "b": -2**63})
        self.refused('{"a": 9223372036854775808}', '{"a": -9223372036854775809}')

    def test_thousands_of_digits(self):
        """A number with thousands of digits is an ordinary mistake"""
        self.refused('{"a": ' + "9" * 5000 + "}", '{"a": -' + "1" * 30 + "}")


class Policy(Base):
    """Requests and rules"""

    def test_types(self):
        """`true` isn't a number, and a number isn't `true`"""
        for wrong in ({"days": True}, {"price_cents": False}, {"returns": True}, {"opened": 1}, {"opened": "true"}, {"order_id": 5},
                      {"customer_id": ""}, {"days": -1}, {"days": "3"}):
            self.assertIn("error", result(**wrong), wrong)

    def test_score(self):
        """Points start exactly at the threshold"""
        for price, points in ((19_999, 0), (20_000, 15), (49_999, 15), (50_000, 40)):
            self.assertEqual(result(price_cents=price)["score"], points, price)
        for returns, points in ((3, 0), (4, 15), (7, 15), (8, 35)):
            self.assertEqual(result(returns=returns)["score"], points, returns)
        self.assertEqual(result(price_cents=60_000, returns=9, opened=True)["score"], 100)

    def test_last_days(self):
        """The last day is in time"""
        for days, opened, reason in ((30, False, None), (31, False, "too_late"), (14, True, None), (15, True, "opened")):
            self.assertEqual(result(days=days, opened=opened).get("reason"), reason, days)

    def test_first_reason(self):
        """The first rule that applies gives the reason"""
        everything = {"days": 40, "opened": True, "returns": 11, "price_cents": 60_000}
        self.assertEqual(result(**everything)["reason"], "too_late")
        self.assertEqual(result(**{**everything, "days": 20})["reason"], "opened")
        self.assertEqual(result(**{**everything, "days": 1})["reason"], "too_many_returns")
        self.assertEqual(result(**{**everything, "days": 1, "returns": 10})["reason"], "too_risky")


class Batches(Base):
    """Whole batches"""

    def test_line_numbers(self):
        """Blank lines are counted"""
        self.assertEqual([r["line"] for r in evaluate(["", line(), "  ", "\n", "broken", line()])], [2, 5, 6])

    def test_lines_do_not_influence_each_other(self):
        """Every line gets the same result alone and in a batch"""
        lines = [line(), '{"order_id": "A-2", "days": 2}', line(order_id="A-3", days=31), '{"order_id": "A-4", "da', line(opened=True) + "\r\n",
                 '{"customer_id": "c9"}', line(order_id="A-7")]
        together = evaluate(iter(lines))
        self.assertEqual(together, [{**evaluate([text])[0], "line": number} for number, text in enumerate(lines, 1)])
        self.assertEqual(["error" in r for r in together], [False, True, False, True, False, True, False])
