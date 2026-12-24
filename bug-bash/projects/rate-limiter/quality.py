def check(q):
    allow = q.fn("RateLimiter.allow")
    q.rule(q.locks(allow),
           good="`allow` holds one lock around the decision and the counters, and nothing else.",
           bad="`allow` doesn't hold a lock with `with`, so a reader can't see what is atomic.", cost=2)
    check_window = q.fn("SlidingWindow.check")
    q.rule(q.uses("popleft", check_window),
           good="The window drops old requests from the left of a deque, so each one is touched once.",
           bad="`SlidingWindow.check` rebuilds or rescans the whole window on every call. Pop old entries from the left instead.",
           cost=2, minutes=10)
    q.rule("time.time" not in q.calls() and "time.sleep" not in q.calls(), bad="Uses the wall clock directly instead of the injected clock.", cost=2)
