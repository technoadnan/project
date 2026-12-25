import unittest

from pipeline import Image, Pipeline, Result


def add_a(data):
    return data + b"a"


def add_b(data):
    return data + b"b"


class PipelineTests(unittest.TestCase):
    def test_steps_run_in_order(self):
        result = Pipeline([add_a, add_b, add_a]).process(Image("x", b"-"))
        self.assertEqual(result, Result("x", True, b"-aba", None, None))

    def test_one_result_per_image(self):
        images = [Image(str(i), bytes([i])) for i in range(10)]
        results = list(Pipeline([add_a], workers=3).run(images))
        self.assertEqual([(r.id, r.data) for r in results], [(str(i), bytes([i]) + b"a") for i in range(10)])

    def test_empty_input(self):
        self.assertEqual(list(Pipeline([add_a]).run([])), [])

    def test_small_budget(self):
        images = [Image(str(i), b"x" * 40) for i in range(5)]
        results = list(Pipeline([add_a], workers=2, memory_budget=100).run(images))
        self.assertEqual([len(r.data) for r in results], [41] * 5)


if __name__ == "__main__":
    unittest.main()
