import concurrent.futures
import time
import unittest
from unittest import mock

import pipeline as module
from pipeline import Image, Pipeline, Result
from steps import check_header, invert, shrink


def slow(data):
    time.sleep(0.001)
    return data


class Watch:
    """Runs a pipeline and writes down what is read, handed to the pool, running and received."""

    def __init__(self, sizes, workers, budget=10**9, steps=(slow,)):
        self.sizes, self.workers, self.budget, self.steps = sizes, workers, budget, steps
        self.read, self.handed, self.started, self.received = [], 0, [], []
        self.unread_gap = 0
        self.flights = []    # ids in flight each time an image is handed over
        self.running = self.peak = 0

    def feed(self):
        for i, size in enumerate(self.sizes):
            self.unread_gap = max(self.unread_gap, len(self.read) - self.handed)
            self.read.append(i)
            yield Image(i, b"x" * size)

    def step(self, data):
        self.running += 1
        self.peak = max(self.peak, self.running)
        self.started.append(len(data))
        for step in self.steps:
            data = step(data)
        self.running -= 1
        return data

    def __enter__(self):
        watch, base = self, concurrent.futures.ThreadPoolExecutor

        class Pool(base):
            def submit(self, fn, /, *args, **kwargs):
                watch.handed += 1
                watch.flights.append([i for i in range(watch.handed) if i not in watch.received])
                return super().submit(fn, *args, **kwargs)

        self.patches = [mock.patch.object(concurrent.futures, "ThreadPoolExecutor", Pool)]
        if hasattr(module, "ThreadPoolExecutor"):
            self.patches.append(mock.patch.object(module, "ThreadPoolExecutor", Pool))
        for patch in self.patches:
            patch.start()
        self.results = Pipeline([self.step], workers=self.workers, memory_budget=self.budget).run(self.feed())
        return self

    def __exit__(self, *exc):
        for patch in self.patches:
            patch.stop()

    def __iter__(self):
        for result in self.results:
            self.received.append(result.id)
            yield result

    def bytes(self):
        """The most bytes in flight, not counting an image that was alone."""
        return max((sum(self.sizes[i] for i in flight) for flight in self.flights if len(flight) > 1), default=0)


class OneImage(unittest.TestCase):
    """One image"""

    def test_failing_step(self):
        """A failing step ends the image and names the step"""
        seen = []
        result = Pipeline([check_header, seen.append]).process(Image("x", b"\x00\x01"))
        self.assertEqual(result, Result("x", False, None, "check_header", "ValueError: bad header"))
        self.assertEqual(seen, [])

    def test_steps_that_change_data_in_place(self):
        """In-place steps work and leave the caller's image alone"""
        original = bytearray(b"\x01\x02\x03\x04")
        result = Pipeline([invert, shrink]).process(Image("x", original))
        self.assertEqual((result.data, type(result.data)), (b"\xfe\xfc", bytes))
        self.assertEqual(original, bytearray(b"\x01\x02\x03\x04"))
        self.assertEqual(Pipeline([invert]).process(Image("x", b"\x01")).data, b"\xfe")


class Batches(unittest.TestCase):
    """Whole batches"""

    def test_one_broken_image(self):
        """One broken image doesn't stop the others"""
        images = [Image(i, bytes([i, 1])) for i in range(3)]
        results = list(Pipeline([check_header, shrink]).run(images))
        self.assertEqual([(r.id, r.ok) for r in results], [(0, False), (1, True), (2, True)])

    def test_order(self):
        """A slow first image still comes first"""
        def step(data):
            if data[:1] == b"\x01":
                time.sleep(0.01)
            return data

        results = Pipeline([step], workers=3).run(Image(i, bytes([i + 1])) for i in range(6))
        self.assertEqual([r.id for r in results], [0, 1, 2, 3, 4, 5])

    def test_uses_the_workers(self):
        """Images run at the same time, never more than `workers`"""
        with Watch([1] * 12, workers=3) as watch:
            list(watch)
            self.assertEqual(watch.peak, 3)

    def test_runs_again(self):
        """A pipeline can run a second batch"""
        pipeline = Pipeline([shrink], workers=2)
        for _ in range(2):
            self.assertEqual([r.data for r in pipeline.run(iter([Image("a", b"abcd")]))], [b"ac"])


class Admission(unittest.TestCase):
    """Reading and admitting images"""

    def test_lazy(self):
        """Never reads more than one image ahead of the pool"""
        with Watch([10] * 30, workers=2) as watch:
            next(iter(watch))
            self.assertLessEqual(watch.unread_gap, 0)
            list(watch)
            self.assertEqual((watch.unread_gap, len(watch.received)), (0, 30))

    def test_budget(self):
        """The images in flight fit the budget"""
        sizes = [40, 50, 30, 20, 60, 10, 90, 40, 40]
        with Watch(sizes, workers=8, budget=100, steps=()) as watch:
            self.assertEqual(len(list(watch)), len(sizes))
            self.assertLessEqual(watch.bytes(), 100)

    def test_budget_is_used(self):
        """Images that fit are in flight together"""
        with Watch([25] * 8, workers=4, budget=100) as watch:
            list(watch)
            self.assertEqual(watch.bytes(), 100)

    def test_waiting_results_count(self):
        """Finished results that wait still count against the budget"""
        with Watch([40] * 6, workers=4, budget=100) as watch:
            list(watch)
            self.assertLessEqual(watch.bytes(), 100)

    def test_oversized(self):
        """An image larger than the budget runs alone"""
        with Watch([10, 500, 10, 100, 101], workers=4, budget=100) as watch:
            self.assertEqual([r.ok for r in watch], [True] * 5)
            self.assertIn([1], watch.flights)
            self.assertIn([4], watch.flights)
            self.assertFalse([f for f in watch.flights if len(f) > 1 and sum(watch.sizes[i] for i in f) > 100])

    def test_queue_limit(self):
        """At most 2 * workers images are in flight"""
        with Watch([1] * 40, workers=3) as watch:
            list(watch)
            self.assertLessEqual(max(map(len, watch.flights)), 6)

    def test_no_overtaking(self):
        """A small image doesn't pass a large one that waits"""
        with Watch([60, 61, 10, 20], workers=4, budget=100) as watch:
            list(watch)
            self.assertEqual(watch.started, [60, 61, 10, 20])

    def test_caller_stops(self):
        """Stopping early cancels the images that haven't started"""
        with Watch([1] * 40, workers=3, steps=()) as watch:
            next(iter(watch))
            before = len(watch.started)
            watch.results.close()
            self.assertLessEqual(len(watch.started) - before, 3)
