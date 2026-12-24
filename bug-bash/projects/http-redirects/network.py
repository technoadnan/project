"""A network in memory, so that nothing leaves your computer. Locked: the grader uses its own copy."""

from typing import NamedTuple

from client.models import ClientError, Response, Timeout


class Received(NamedTuple):
    method: str
    url: str
    headers: dict
    body: bytes


class Network:
    """A transport for `Session`. It answers what you tell it, and remembers what has arrived."""

    def __init__(self):
        self.received = []
        self._answers = {}

    def answer(self, url, status=200, location=None, body=b""):
        """What an address answers from now on. All others say 404."""
        self._answers[url] = (status, {} if location is None else {"Location": location}, body)

    def send(self, prepared):
        if not prepared.url.startswith(("http://", "https://")):
            raise ClientError(f"there is no host for {prepared.url!r}")
        headers = {name.lower(): value for name, value in prepared.headers.items()}
        body = self._arriving(prepared.body)
        if "content-length" in headers:
            missing = int(headers["content-length"]) - len(body)
            if missing > 0:
                raise Timeout(f"the server waited for {missing} more bytes")
            body = body[:int(headers["content-length"])]  # a server reads no more than announced
        elif "transfer-encoding" not in headers:
            body = b""
        self.received.append(Received(prepared.method, prepared.url, dict(prepared.headers), body))
        status, answer, content = self._answers.get(prepared.url, (404, {}, b"not found"))
        return Response(status, dict(answer), content, prepared.url)

    @staticmethod
    def _arriving(body):
        if body is None or isinstance(body, bytes):
            return body or b""
        return body.read() if hasattr(body, "read") else b"".join(body)
