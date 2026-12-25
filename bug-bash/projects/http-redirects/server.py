"""Shows what the client does behind a redirect. Locked: the grader uses its own copy."""

from microweb import App

from client.models import ClientError
from client.session import Session
from network import Network

app = App("redirects")


@app.route("/follow", methods=["POST"])
def follow(req):
    """Send {"method", "url", "headers", "body", "answers": {url: [status, location]}} and see what arrives where."""
    call = req.json({}) or {}
    net = Network()
    for url, (status, location) in call.get("answers", {}).items():
        net.answer(url, status, location)
    try:
        response = Session(net).request(call.get("method", "GET"), call.get("url", ""), call.get("headers"), call.get("body"))
        end = {"status": response.status, "url": response.url}
    except ClientError as exc:
        end = {"error": type(exc).__name__, "message": str(exc)}
    arrived = [{**r._asdict(), "body": r.body.decode("utf-8", "replace")} for r in net.received]
    return {"arrived": arrived, "end": end}


if __name__ == "__main__":
    app.run()
