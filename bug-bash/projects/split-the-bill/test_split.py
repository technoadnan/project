import unittest

from split import apply_tip, split_evenly


class SplitTests(unittest.TestCase):
    def test_adds_the_tip(self):
        self.assertEqual(apply_tip(1000, 20), 1200)

    def test_splits_an_even_total(self):
        self.assertEqual(split_evenly(900, 3), [300, 300, 300])


if __name__ == "__main__":
    unittest.main()
