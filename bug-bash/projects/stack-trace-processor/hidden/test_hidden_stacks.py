import itertools
import json
import random
import unittest

from stacks import InvalidSample, TraceProcessor, check_sample, events, runs

NAN, INF = float("nan"), float("inf")


def sample(time, *stack):
    return {"time": time, "stack": list(stack)}


def recording(*stacks):
    return [sample(time, *stack.split()) for time, stack in enumerate(stacks, 1)]


def short(found):
    return [f"{event['time']}{'+' if event['kind'] == 'start' else '-'}{event['name']}{event['depth']}" for event in found]


def trace(*stacks, confirm=1):
    return " ".join(short(events(recording(*stacks), confirm)))


class Samples(unittest.TestCase):
    """Checking samples"""

    def test_times(self):
        """Times are finite numbers that go up"""
        self.assertEqual(check_sample(sample(0.5), None), (0.5, []))
        self.assertEqual(check_sample(sample(-1), -2)[0], -1)
        for time in (1, 0.5, NAN, INF, True, "2", None):
            with self.assertRaises(InvalidSample, msg=repr(time)):
                check_sample(sample(time), 1)

    def test_stacks(self):
        """A stack is a list of names that aren't empty"""
        for stack in ("main", None, ["main", ""], ["main", None], [1], {"main": 1}, ("main",)):
            with self.assertRaises(InvalidSample, msg=repr(stack)):
                check_sample({"time": 1, "stack": stack}, None)
        for wrong in ({}, {"time": 1}, None, [1, ["main"]]):
            with self.assertRaises(InvalidSample, msg=repr(wrong)):
                check_sample(wrong, None)

    def test_reused_list(self):
        """A profiler that reuses its list doesn't confuse the runs"""
        def profiler():
            stack = []
            for time, names in enumerate(("a", "a", "a b", "a"), 1):
                stack[:] = names.split()
                yield {"time": time, "stack": stack}

        self.assertEqual([(run["stack"], run["samples"]) for run in runs(profiler())], [(["a"], 2), (["a", "b"], 1), (["a"], 1)])


class Runs(unittest.TestCase):
    """Runs"""

    def test_neighbours(self):
        """A stack that comes back later is a new run"""
        found = list(runs(recording("a", "a", "b", "a", "a", "")))
        self.assertEqual([(run["from"], run["to"], run["samples"]) for run in found], [(1, 2, 2), (3, 3, 1), (4, 5, 2), (6, 6, 1)])

    def test_last_run(self):
        """The last run isn't forgotten"""
        self.assertEqual(list(runs(recording("a"))), [{"from": 1, "to": 1, "stack": ["a"], "samples": 1}])
        self.assertEqual([run["stack"] for run in runs(recording("a", "b", "b"))], [["a"], ["b"]])
        self.assertEqual(list(runs([])), [])

    def test_runs_are_lazy(self):
        """A run is yielded as soon as the stack changes"""
        read = []

        def profiler():
            for time in range(200):
                read.append(time)
                yield sample(time, "a" if time % 4 < 2 else "b")

        found = runs(profiler())
        self.assertEqual([next(iter(found))["samples"], len(read)], [2, 3])

    def test_runs_check_samples(self):
        """Invalid samples stop the runs"""
        with self.assertRaises(InvalidSample):
            list(runs([sample(2, "a"), sample(1, "a"), sample(3, "b")]))


class Events(unittest.TestCase):
    """Starts and ends"""

    def test_same_name_other_parent(self):
        """The same function below another caller is a new frame"""
        self.assertEqual(trace("main load parse", "main save parse"),
                         "1+main1 1+load2 1+parse3 2-parse3 2-load2 2+save2 2+parse3 2-parse3 2-save2 2-main1")

    def test_recursion(self):
        """Recursive calls are separate frames"""
        self.assertEqual(trace("f f f", "f f", "f f f"), "1+f1 1+f2 1+f3 2-f3 3+f3 3-f3 3-f2 3-f1")

    def test_order(self):
        """Ends come first, from the inside out, then starts from the outside in"""
        self.assertEqual(trace("a b c", "x y"), "1+a1 1+b2 1+c3 2-c3 2-b2 2-a1 2+x1 2+y2 2-y2 2-x1")

    def test_idle(self):
        """An empty stack ends everything"""
        self.assertEqual(trace("a b", "", "a"), "1+a1 1+b2 2-b2 2-a1 3+a1 3-a1")

    def test_finish(self):
        """Finishing ends what is open once"""
        processor = TraceProcessor()
        self.assertEqual(processor.finish(), [])
        processor.feed(sample(1.5, "a", "b"))
        self.assertEqual(short(processor.finish()), ["1.5-b2", "1.5-a1"])
        self.assertEqual(processor.finish(), [])


class Confirming(unittest.TestCase):
    """Confirming frames"""

    def test_starts_late(self):
        """A frame starts with the N-th sample in a row"""
        self.assertEqual(trace("a", "a b", "a b", "a b", confirm=3), "3+a1 4+b2 4-b2 4-a1")

    def test_noise(self):
        """A frame that never started never ends"""
        self.assertEqual(trace("a", "a", "a x", "a", "y", "", confirm=2), "2+a1 5-a1")

    def test_gaps(self):
        """A gap starts the count again"""
        self.assertEqual(trace("a", "a", "", "a", "a", "", "a", "a", "a", confirm=3), "9+a1 9-a1")
        self.assertEqual(trace("a b", "a b", "a", "a b", "a b", confirm=2), "2+a1 2+b2 3-b2 5+b2 5-b2 5-a1")

    def test_new_parent_counts_again(self):
        """Below another caller the count starts again"""
        self.assertEqual(trace("a f", "a f", "b f", "b f", confirm=2), "2+a1 2+f2 3-f2 3-a1 4+b1 4+f2 4-f2 4-b1")

    def test_wrong_settings(self):
        """`confirm` is a whole number of at least 1"""
        for confirm in (0, -1, True, 1.5, "2"):
            with self.assertRaises(ValueError):
                TraceProcessor(confirm)


class State(unittest.TestCase):
    """State"""

    def test_invalid_samples(self):
        """An invalid sample leaves no trace"""
        processor = TraceProcessor()
        processor.feed(sample(1, "a"))
        for wrong in (sample(5, "a", ""), {"time": 9}, sample(1, "b"), {"time": 7, "stack": "b"}):
            with self.assertRaises(InvalidSample):
                processor.feed(wrong)
        self.assertEqual(short(processor.feed(sample(2, "a", "b"))), ["2+b2"])

    def continued(self, stacks, confirm, cut):
        """The events of a recording that was saved and restored after `cut` samples."""
        samples, processor, found = recording(*stacks), TraceProcessor(confirm), []
        for item in samples[:cut]:
            found += processor.feed(item)
        processor = TraceProcessor.restore(json.loads(json.dumps(processor.snapshot())))
        for item in samples[cut:]:
            found += processor.feed(item)
        return " ".join(short(found + processor.finish()))

    def test_unconfirmed_frames_are_saved(self):
        """Frames that were seen but haven't started continue after a restart"""
        stacks = ["a", "a b", "a b c", "a b c", "a b c"]
        for cut in range(1, 5):
            self.assertEqual(self.continued(stacks, 3, cut), "3+a1 4+b2 5+c3 5-c3 5-b2 5-a1")

    def test_restored_in_the_middle(self):
        """A recording can be continued from any point with the same events"""
        dice = random.Random(5)
        stacks = [dice.choice(["", "f", "f g", "f g", "f g f", "f f"]) for _ in range(40)]
        for confirm in (1, 2, 3):
            whole = trace(*stacks, confirm=confirm)
            for cut in range(1, 40, 3):
                self.assertEqual(self.continued(stacks, confirm, cut), whole)

    def test_snapshot_stays_the_same(self):
        """A snapshot doesn't change when the processor goes on"""
        processor = TraceProcessor(2)
        processor.feed(sample(1, "a"))
        snapshot = processor.snapshot()
        before = json.dumps(snapshot)
        processor.feed(sample(2, "a", "b"))
        self.assertEqual(json.dumps(snapshot), before)

    def test_lazy(self):
        """Events come out before the next sample is read"""
        read = []

        def profiler():
            for time in range(1, 200):
                read.append(time)
                yield sample(time, *"ab"[:time % 3])

        found = iter(events(profiler()))
        self.assertEqual([next(found)["time"], len(read)], [1, 1])
        self.assertEqual(short(itertools.islice(found, 3)), ["2+b2", "3-b2", "3-a1"])
        self.assertEqual(len(read), 3)
