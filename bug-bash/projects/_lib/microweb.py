"""A very small Flask-style web layer, bundled with Bug Bash.

    app = App()

    @app.route("/items/<int:item_id>", methods=["GET"])
    def get_item(req, item_id):
        return {"id": item_id}, 200

A handler gets the request plus the path values and returns a body, (body,
status) or (body, status, headers). Bodies are sent as JSON. app.run() makes
the app answer `curl` in the page's terminal; app.client() is for tests.
"""

import json
import re
import sys
import traceback
from urllib.parse import parse_qsl, unquote, urlsplit

running = None    # the app that last called run()


class HTTPError(Exception):
    def __init__(self, status, error, message=None):
        super().__init__(message or error)
        self.status = status
        self.body = {"error": error} if message is None else {"error": error, "message": message}


class Headers(dict):
    """Header lookup that ignores case."""

    def __init__(self, items=()):
        super().__init__()
        for key, value in dict(items or {}).items():
            self[key] = value

    def __setitem__(self, key, value):
        super().__setitem__(key.lower(), str(value))

    def get(self, key, default=None):
        return super().get(key.lower(), default)

    def __getitem__(self, key):
        return super().__getitem__(key.lower())

    def __contains__(self, key):
        return super().__contains__(key.lower())


_MISSING = object()


class Request:
    def __init__(self, method, url, headers=None, body=b""):
        parts = urlsplit(url)
        self.method = method.upper()
        self.path = unquote(parts.path) or "/"
        self.query = dict(parse_qsl(parts.query, keep_blank_values=True))
        self.headers = Headers(headers)
        self.body = body.encode() if isinstance(body, str) else body

    def json(self, default=_MISSING):
        """The parsed body. Without a default, a bad body answers 400."""
        try:
            return json.loads(self.body)
        except (ValueError, UnicodeDecodeError):
            if default is not _MISSING:
                return default
            raise HTTPError(400, "invalid_json") from None


class Response:
    def __init__(self, body=None, status=200, headers=None):
        self.status_code = self.status = status
        self.headers = Headers(headers)
        self.body = body

    def json(self):
        return json.loads(self.text)

    @property
    def text(self):
        if self.body is None:
            return ""
        return self.body if isinstance(self.body, str) else json.dumps(self.body)


class App:
    def __init__(self, name="app"):
        self.name = name
        self._routes = []
        self._handlers = {}

    def route(self, path, methods=("GET",)):
        pattern = re.sub(r"<int:(\w+)>", r"(?P<\1>\\d+)", path)
        pattern = re.compile("^" + re.sub(r"<(\w+)>", r"(?P<\1>[^/]+)", pattern) + "$")
        ints = set(re.findall(r"<int:(\w+)>", path))

        def register(fn):
            self._routes.append((pattern, ints, tuple(m.upper() for m in methods), fn))
            return fn
        return register

    def errorhandler(self, exc_type):
        def register(fn):
            self._handlers[exc_type] = fn
            return fn
        return register

    def handle(self, request):
        allowed = set()
        for pattern, ints, methods, fn in self._routes:
            match = pattern.match(request.path)
            if not match:
                continue
            if request.method not in methods:
                allowed.update(methods)
                continue
            values = {k: int(v) if k in ints else v for k, v in match.groupdict().items()}
            try:
                return self._respond(fn(request, **values))
            except HTTPError as exc:
                return Response(exc.body, exc.status)
            except Exception as exc:
                for kind in type(exc).__mro__:
                    if kind in self._handlers:
                        return self._respond(self._handlers[kind](exc))
                traceback.print_exc(file=sys.stderr)
                return Response({"error": "internal_error"}, 500)
        if allowed:
            return Response({"error": "method_not_allowed"}, 405, {"Allow": ", ".join(sorted(allowed))})
        return Response({"error": "not_found"}, 404)

    @staticmethod
    def _respond(value):
        if isinstance(value, Response):
            return value
        return Response(*value) if isinstance(value, tuple) else Response(value)

    def client(self, headers=None):
        return Client(self, headers)

    def run(self, port=8000):
        global running
        running = self
        print(f" * Serving {self.name} on http://localhost:{port}")


class Client:
    def __init__(self, app, headers=None):
        self.app, self.headers = app, dict(headers or {})

    def request(self, method, url, json=_MISSING, body=b"", headers=None):
        if json is not _MISSING:
            body = _dumps(json)
        return self.app.handle(Request(method, url, {**self.headers, **(headers or {})}, body))

    def get(self, url, **kw):
        return self.request("GET", url, **kw)

    def post(self, url, **kw):
        return self.request("POST", url, **kw)

    def put(self, url, **kw):
        return self.request("PUT", url, **kw)

    def patch(self, url, **kw):
        return self.request("PATCH", url, **kw)

    def delete(self, url, **kw):
        return self.request("DELETE", url, **kw)


def _dumps(value):
    return json.dumps(value)
