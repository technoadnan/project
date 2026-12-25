"""Scratch file: poke at the service with `python test_client.py`."""

import os
import tempfile

from api import create_app
from shortener import Shortener

if __name__ == "__main__":
    now = [1000.0]
    service = Shortener(os.path.join(tempfile.mkdtemp(), "links.db"), clock=lambda: now[0])
    client = create_app(service).client({"X-User": "ada"})
    print(client.post("/links", json={"url": "https://example.com/a", "code": "demo", "ttl": 60}).json())
    for _ in range(3):
        visit = client.get("/demo")
        print(visit.status_code, visit.headers.get("Location"))
    now[0] += 60
    print("after a minute:", client.get("/demo").status_code)
    print(client.get("/stats").json())
