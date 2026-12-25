"""Scratch file: poke at the limiter with `python test_client.py`."""

from rate_limiter import RateLimiter, SlidingWindow, TokenBucket


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


if __name__ == "__main__":
    clock = FakeClock()
    limiter = RateLimiter(SlidingWindow(limit=2, window=10), clock)
    for at in (0, 1, 2, 9, 10, 11):
        clock.now = at
        print(f"t={at:>2}", limiter.allow("ada", "chat"))
    print(limiter.stats("ada"))
