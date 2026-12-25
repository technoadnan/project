"""HTTP API that receives samples from profilers. Locked: the grader uses its own copy."""

from microweb import App, HTTPError

from stacks import InvalidSample, TraceProcessor

app = App("stacks")
processors = {}  # name of the recording -> TraceProcessor


@app.errorhandler(InvalidSample)
def invalid(exc):
    return {"error": "invalid", "message": str(exc)}, 400


@app.route("/recordings/<name>/samples", methods=["POST"])
def feed(req, name):
    processor = processors.setdefault(name, TraceProcessor(confirm=2))
    return {"events": processor.feed(req.json())}


@app.route("/recordings/<name>", methods=["GET", "DELETE"])
def recording(req, name):
    if name not in processors:
        raise HTTPError(404, "not_found")
    if req.method == "GET":
        return processors[name].snapshot()
    return {"events": processors.pop(name).finish()}


if __name__ == "__main__":
    app.run()
