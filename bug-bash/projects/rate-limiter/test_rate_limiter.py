import unittest

from rate_limiter import RateLimiter, SlidingWindow, TokenBucket


class Clock:
    def __init__(self, now=0.0):
        self.now = now

    def __call__(self):
        return self.now


class SlidingWindowTests(unittest.TestCase):
    def test_accepts_up_to_the_limit(self):
        window = SlidingWindow(limit=2, window=10)
        decisions = [window.check("k", now) for now in (0, 1, 2)]
        self.assertEqual([d.allowed for d in decisions], [True, True, False])
        self.assertEqual([d.remaining for d in decisions], [1, 0, 0])

    def test_capacity_comes_back(self):
        window = SlidingWindow(limit=1, window=10)
        self.assertTrue(window.check("k", 0).allowed)
        self.assertFalse(window.check("k", 5).allowed)
        self.assertTrue(window.check("k", 16).allowed)


class TokenBucketTests(unittest.TestCase):
    def test_a_full_bucket_allows_a_burst(self):
        bucket = TokenBucket(capacity=3, refill_rate=1)
        self.assertEqual([bucket.check("k", 0).allowed for _ in range(4)], [True, True, True, False])

    def test_tokens_come_back(self):
        bucket = TokenBucket(capacity=1, refill_rate=1)
        self.assertTrue(bucket.check("k", 0).allowed)
        self.assertFalse(bucket.check("k", 0).allowed)
        self.assertTrue(bucket.check("k", 1).allowed)


class RateLimiterTests(unittest.TestCase):
    def test_resources_have_separate_limits(self):
        limiter = RateLimiter(SlidingWindow(limit=1, window=10), Clock())
        self.assertTrue(limiter.allow("ada", "chat").allowed)
        self.assertTrue(limiter.allow("ada", "embeddings").allowed)
        self.assertFalse(limiter.allow("ada", "chat").allowed)

    def test_counts_outcomes(self):
        limiter = RateLimiter(SlidingWindow(limit=1, window=10), Clock())
        limiter.allow("ada", "chat")
        limiter.allow("ada", "chat")
        self.assertEqual(limiter.stats("ada"), {"accepted": 1, "rejected": 1})


if __name__ == "__main__":
    unittest.main()
