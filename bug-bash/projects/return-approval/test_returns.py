import json
import unittest

from flatjson import ParseError, parse
from policy import evaluate


def line(**changes):
    fields = {"order_id": "A-1", "customer_id": "c7", "days": 3, "price_cents": 4999, "returns": 0, "opened": False}
    return json.dumps({**fields, **changes})


class ReturnTests(unittest.TestCase):
    def test_parse(self):
        self.assertEqual(parse(r' { "a" : "x\n\u00e9" ,	"b":-12, "c": true } '), {"a": "x\né", "b": -12, "c": True})

    def test_mistakes(self):
        for text in ("[]", '{"a": [1]}', '{"a": null}', '{"a": 1.5}', "{'a': 1}", '{"a" 1}', '{"a": 1 "b": 2}'):
            with self.assertRaises(ParseError, msg=text):
                parse(text)

    def test_decisions(self):
        self.assertEqual(evaluate([line()]), [{"line": 1, "order_id": "A-1", "decision": "approved", "score": 0}])
        self.assertEqual(evaluate([line(days=31)]),
                         [{"line": 1, "order_id": "A-1", "decision": "rejected", "score": 0, "reason": "too_late"}])
        self.assertEqual(evaluate([line(price_cents=60_000, returns=9)])[0]["reason"], "too_risky")

    def test_last_day(self):
        self.assertEqual([result["decision"] for result in evaluate([line(days=30), line(days=31)])], ["approved", "rejected"])

    def test_broken_line_in_the_middle(self):
        results = evaluate([line(), '{"order_id": "A-2"', line(order_id="A-3")])
        self.assertEqual([result.get("order_id") for result in results], ["A-1", None, "A-3"])
        self.assertIn("error", results[1])

    def test_missing_fields(self):
        results = evaluate([line(), '{"order_id": "A-2"}'])
        self.assertEqual(["error" in result for result in results], [False, True])


if __name__ == "__main__":
    unittest.main()
