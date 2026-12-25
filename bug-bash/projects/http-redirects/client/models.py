"""Answers and errors. Locked: the grader uses its own copy."""


class ClientError(Exception):
    pass


class Timeout(ClientError):
    pass


class TooManyRedirects(ClientError):
    pass


class BodyNotRepeatable(ClientError):
    pass


class Response:
    """An answer. The names of its headers are written like `Location`."""

    def __init__(self, status, headers=None, body=b"", url=""):
        self.status = status
        self.headers = headers or {}
        self.body = body
        self.url = url
        self.history = []

    def __repr__(self):
        return f"<{self.status} {self.url}>"
