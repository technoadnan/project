import unittest

from racecheck import races, run_threads
from rate_limiter import Decision, RateLimiter, SlidingWindow, TokenBucket


class Clock:
    def __init__(self, now=0.0):
        self.now = now

    def __call__(self):
        return self.now


class SlidingWindowBehavior(unittest.TestCase):
    """Sliding window"""

    def test_limit(self):
        """Accepts exactly `limit` requests in a window"""
        window = SlidingWindow(3, 60)
        self.assertEqual([window.check("k", t).allowed for t in (0, 0, 59, 59.5)], [True, True, True, False])

    def test_remaining(self):
        """Counts down the remaining capacity"""
        window = SlidingWindow(3, 60)
        self.assertEqual([window.check("k", t).remaining for t in (0, 1, 2, 3)], [2, 1, 0, 0])

    def test_expires_at_the_edge(self):
        """A request stops counting when it is exactly `window` seconds old"""
        window = SlidingWindow(1, 10)
        window.check("k", 0)
        self.assertFalse(window.check("k", 9.5).allowed)
        self.assertTrue(window.check("k", 10).allowed, "the request made at 0 is 10 seconds old at 10")

    def test_partial_recovery(self):
        """Capacity comes back one request at a time"""
        window = SlidingWindow(2, 10)
        window.check("k", 0)
        window.check("k", 6)
        self.assertEqual(window.check("k", 11), Decision(True, 0, 0.0))
        self.assertFalse(window.check("k", 12).allowed)
        self.assertTrue(window.check("k", 16.5).allowed)

    def test_rejected_requests_are_free(self):
        """Rejected requests use no capacity"""
        window = SlidingWindow(1, 10)
        window.check("k", 0)
        for t in range(1, 10):
            self.assertFalse(window.check("k", t).allowed)
        self.assertTrue(window.check("k", 11).allowed, "nine rejected requests must not extend the wait")

    def test_retry_after(self):
        """`retry_after` counts down to the oldest request leaving"""
        window = SlidingWindow(2, 10)
        window.check("k", 0)
        window.check("k", 4)
        self.assertAlmostEqual(window.check("k", 7).retry_after, 3)
        self.assertAlmostEqual(window.check("k", 9.5).retry_after, 0.5)

    def test_accepted_has_no_wait(self):
        """Accepted requests report no wait"""
        self.assertEqual(SlidingWindow(1, 10).check("k", 5).retry_after, 0.0)


class TokenBucketBehavior(unittest.TestCase):
    """Token bucket"""

    def test_burst_then_empty(self):
        """A full bucket allows a burst, then rejects"""
        bucket = TokenBucket(3, 1)
        self.assertEqual([bucket.check("k", 100).remaining for _ in range(4)], [2, 1, 0, 0])
        self.assertFalse(bucket.check("k", 100).allowed)

    def test_fractions_add_up(self):
        """Fractions of a token add up across checks"""
        bucket = TokenBucket(1, 1)
        bucket.check("k", 0)
        self.assertFalse(bucket.check("k", 0.5).allowed)
        self.assertTrue(bucket.check("k", 1.0).allowed, "0.5 + 0.5 seconds is one whole token")

    def test_fast_refill(self):
        """Refills within a second when the rate is high"""
        bucket = TokenBucket(2, 4)
        bucket.check("k", 0)
        bucket.check("k", 0)
        self.assertTrue(bucket.check("k", 0.25).allowed)

    def test_never_above_capacity(self):
        """A long pause never fills the bucket past its capacity"""
        bucket = TokenBucket(2, 1)
        bucket.check("k", 0)
        self.assertEqual([bucket.check("k", 1000).allowed for _ in range(3)], [True, True, False])

    def test_retry_after(self):
        """`retry_after` covers only the missing part of a token"""
        bucket = TokenBucket(1, 2)
        bucket.check("k", 0)
        self.assertAlmostEqual(bucket.check("k", 0).retry_after, 0.5)
        self.assertAlmostEqual(bucket.check("k", 0.125).retry_after, 0.375)

    def test_whole_tokens_remaining(self):
        """`remaining` counts whole tokens only"""
        bucket = TokenBucket(3, 1)
        bucket.check("k", 0)
        self.assertEqual(bucket.check("k", 0.5).remaining, 1)


class Isolation(unittest.TestCase):
    """Clients, resources and statistics"""

    def test_pairs(self):
        """Each client and resource pair has its own limit"""
        limiter = RateLimiter(SlidingWindow(1, 10), Clock())
        for pair in (("ada", "chat"), ("ada", "embed"), ("bob", "chat")):
            self.assertTrue(limiter.allow(*pair).allowed, pair)
            self.assertFalse(limiter.allow(*pair).allowed, pair)

    def test_awkward_names(self):
        """Names that join to the same text stay separate"""
        limiter = RateLimiter(TokenBucket(1, 1), Clock())
        for pair in (("ab", "c"), ("a", "bc"), ("a:b", "c"), ("a", "b:c")):
            self.assertTrue(limiter.allow(*pair).allowed, pair)

    def test_stats(self):
        """Counts accepted and rejected requests per client"""
        limiter = RateLimiter(SlidingWindow(1, 10), Clock())
        for resource in ("chat", "chat", "chat", "embed"):
            limiter.allow("ada", resource)
        limiter.allow("bob", "chat")
        self.assertEqual(limiter.stats("ada"), {"accepted": 2, "rejected": 2})
        self.assertEqual(limiter.stats("bob"), {"accepted": 1, "rejected": 0})

    def test_stats_are_a_copy(self):
        """Changing returned statistics changes nothing"""
        limiter = RateLimiter(SlidingWindow(5, 10), Clock())
        limiter.allow("ada", "chat")
        limiter.stats("ada")["accepted"] = 99
        self.assertEqual(limiter.stats("ada"), {"accepted": 1, "rejected": 0})
        limiter.stats("ghost")["rejected"] = 7
        self.assertEqual(limiter.stats("ghost"), {"accepted": 0, "rejected": 0})


class Concurrency(unittest.TestCase):
    """Concurrent requests"""

    def last_slot(self, strategy):
        def setup():
            return RateLimiter(strategy(), Clock())

        def call(limiter):
            return limiter.allow("ada", "chat")

        for limiter, a, b in races(setup, call, call):
            self.assertEqual(sorted([a.allowed, b.allowed]), [False, True], "two threads shared the last slot")
            self.assertEqual(limiter.stats("ada"), {"accepted": 1, "rejected": 1}, "a request went uncounted")

    def test_window_last_slot(self):
        """Two threads can't both take the last slot of a window"""
        self.last_slot(lambda: SlidingWindow(1, 10))

    def test_bucket_last_token(self):
        """Two threads can't both take the last token"""
        self.last_slot(lambda: TokenBucket(1, 0.001))

    def test_every_request_is_counted(self):
        """No request goes missing from the statistics"""
        def setup():
            return RateLimiter(SlidingWindow(10, 10), Clock())

        for limiter, _, _ in races(setup, lambda r: r.allow("ada", "a"), lambda r: r.allow("ada", "b")):
            self.assertEqual(limiter.stats("ada")["accepted"], 2)

    def test_many_threads(self):
        """Fifty threads get exactly the capacity between them"""
        limiter = RateLimiter(SlidingWindow(20, 10), Clock())
        results = run_threads(*[lambda: limiter.allow("ada", "chat").allowed for _ in range(50)])
        self.assertEqual(sum(results), 20)
