"""Scratch file: reproduce the first report with `python test_client.py`."""

import io

from client.models import ClientError
from client.session import Session
from network import Network

if __name__ == "__main__":
    net = Network()
    net.answer("https://files.example/report.pdf", 307, "https://files.example/v2/report.pdf")
    net.answer("https://files.example/v2/report.pdf")
    try:
        response = Session(net).request("PUT", "https://files.example/report.pdf", body=io.BytesIO(b"%PDF-1.7 " * 1000))
        print("end:", response, "after", response.history)
    except ClientError as exc:
        print("end:", type(exc).__name__, exc)
    for request in net.received:
        print(f"{request.method} {request.url} {request.headers} {len(request.body)} bytes")
