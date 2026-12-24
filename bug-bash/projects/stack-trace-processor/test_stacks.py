import json
import unittest

from stacks import InvalidSample, TraceProcessor, check_sample, events, runs


def sample(time, *stack):
    return {"time": time, "stack": list(stack)}


def short(found):
    return [f"{event['time']} {event['kind']} {event['name']} {event['depth']}" for event in found]


class StackTests(unittest.TestCase):
    def test_check_sample(self):
        self.assertEqual(check_sample(sample(2, "main"), 1), (2, ["main"]))
        with self.assertRaises(InvalidSample):
            check_sample(sample(1, "main"), 2)

    def test_starts(self):
        processor = TraceProcessor()
        self.assertEqual(processor.feed(sample(1, "main")), [{"time": 1, "kind": "start", "name": "main", "depth": 1}])
        self.assertEqual(short(processor.feed(sample(2, "main", "load", "parse"))), ["2 start load 2", "2 start parse 3"])
        self.assertEqual(processor.feed(sample(3, "main", "load", "parse")), [])

    def test_ends(self):
        processor = TraceProcessor()
        processor.feed(sample(1, "main", "load"))
        self.assertEqual(short(processor.feed(sample(2, "main"))), ["2 end load 2"])
        self.assertEqual(short(processor.finish()), ["2 end main 1"])

    def test_runs(self):
        found = list(runs([sample(1, "a"), sample(2, "a"), sample(3, "b"), sample(4, "b"), sample(5)]))
        self.assertEqual(found[:2], [{"from": 1, "to": 2, "stack": ["a"], "samples": 2},
                                     {"from": 3, "to": 4, "stack": ["b"], "samples": 2}])

    def test_snapshot(self):
        processor = TraceProcessor()
        processor.feed(sample(1, "main", "load"))
        copy = TraceProcessor.restore(json.loads(json.dumps(processor.snapshot())))
        self.assertEqual(short(copy.feed(sample(2, "main"))), ["2 end load 2"])

    def test_events(self):
        self.assertEqual(short(events([sample(1, "main"), sample(2)])), ["1 start main 1", "2 end main 1"])


if __name__ == "__main__":
    unittest.main()
