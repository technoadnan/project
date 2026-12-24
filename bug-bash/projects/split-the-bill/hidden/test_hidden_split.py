import unittest

from split import apply_tip, split_evenly


class Tips(unittest.TestCase):
    """Tips"""

    def test_whole(self):
        """Adds a tip that is a whole number of cents"""
        self.assertEqual(apply_tip(2500, 18), 2950)

    def test_zero_percent(self):
        """A 0% tip changes nothing"""
        self.assertEqual(apply_tip(1999, 0), 1999)

    def test_half_cent_rounds_up(self):
        """Half a cent rounds up"""
        self.assertEqual(apply_tip(50, 25), 63)
        self.assertEqual(apply_tip(290, 5), 305)

    def test_below_half_rounds_down(self):
        """Less than half a cent rounds down"""
        self.assertEqual(apply_tip(101, 12), 113)

    def test_large_amounts_are_exact(self):
        """Very large amounts stay exact"""
        self.assertEqual(apply_tip(10**17 + 1, 50), 15 * 10**16 + 2)


class Splits(unittest.TestCase):
    """Shares"""

    def test_even(self):
        """Splits an even total"""
        self.assertEqual(split_evenly(1200, 4), [300] * 4)

    def test_leftover_goes_first(self):
        """Leftover cents go to the first people"""
        self.assertEqual(split_evenly(1000, 3), [334, 333, 333])
        self.assertEqual(split_evenly(1001, 4), [251, 250, 250, 250])

    def test_sum_is_total(self):
        """Shares always add up to the total"""
        for total in range(0, 60):
            for people in range(1, 9):
                self.assertEqual(sum(split_evenly(total, people)), total, (total, people))

    def test_fewer_cents_than_people(self):
        """Works with fewer cents than people"""
        self.assertEqual(split_evenly(2, 5), [1, 1, 0, 0, 0])

    def test_no_people(self):
        """Nobody to split between raises ValueError"""
        for people in (0, -2):
            with self.assertRaises(ValueError):
                split_evenly(100, people)
