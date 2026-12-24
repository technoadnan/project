"""HTTP gateway in front of the limiter. Locked: the grader uses its own copy."""

import math

from microweb import App, HTTPError

from rate_limiter import RateLimiter, SlidingWindow, TokenBucket

app = App("gateway")

LIMITERS = {
    "chat": RateLimiter(TokenBucket(capacity=5, refill_rate=0.5)),
    "embeddings": RateLimiter(SlidingWindow(limit=3, window=30)),
}


def client_of(req):
    client = req.headers.get("X-Client-Id")
    if not client:
        raise HTTPError(401, "missing_client_id")
    return client


@app.route("/v1/<resource>", methods=["POST"])
def call_model(req, resource):
    limiter = LIMITERS.get(resource)
    if limiter is None:
        raise HTTPError(404, "unknown_resource")
    decision = limiter.allow(client_of(req), resource)
    headers = {"X-RateLimit-Remaining": decision.remaining}
    if not decision.allowed:
        headers["Retry-After"] = math.ceil(decision.retry_after)
        return {"error": "rate_limited", "retry_after": round(decision.retry_after, 3)}, 429, headers
    return {"ok": True, "remaining": decision.remaining}, 200, headers


@app.route("/stats", methods=["GET"])
def stats(req):
    client = client_of(req)
    return {name: limiter.stats(client) for name, limiter in LIMITERS.items()}


if __name__ == "__main__":
    app.run()
