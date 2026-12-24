import io
import unittest

from client.session import Session
from network import Network


class SessionTests(unittest.TestCase):
    def setUp(self):
        self.net = Network()
        self.session = Session(self.net)

    def test_no_redirect(self):
        self.net.answer("https://a.example/up", 201, body=b"stored")
        response = self.session.request("post", "https://a.example/up", headers={"X-Id": "7"}, body=b"hello")
        self.assertEqual((response.status, response.body, response.history), (201, b"stored", []))
        self.assertEqual(self.net.received, [("POST", "https://a.example/up", {"X-Id": "7", "Content-Length": "5"}, b"hello")])

    def test_follows(self):
        self.net.answer("https://a.example/old", 302, "/new")
        self.net.answer("https://a.example/new", 301, "https://b.example/")
        self.net.answer("https://b.example/")
        response = self.session.request("GET", "https://a.example/old")
        self.assertEqual((response.status, response.url), (200, "https://b.example/"))
        self.assertEqual([r.status for r in response.history], [302, 301])

    def test_upload_behind_a_redirect(self):
        self.net.answer("https://a.example/up", 307, "https://a.example/v2/up")
        self.net.answer("https://a.example/v2/up")
        self.session.request("PUT", "https://a.example/up", body=io.BytesIO(b"0123456789"))
        self.assertEqual([r.body for r in self.net.received], [b"0123456789"] * 2)

    def test_see_other(self):
        self.net.answer("https://a.example/orders", 303, "/orders/7")
        self.net.answer("https://a.example/orders/7")
        self.session.request("PUT", "https://a.example/orders", body=b"two lamps")
        self.assertEqual([r.method for r in self.net.received], ["PUT", "GET"])

    def test_token(self):
        self.net.answer("https://files.example/x", 302, "https://partner-files.example/x")
        self.session.request("GET", "https://files.example/x", headers={"Authorization": "Bearer t0k3n"})
        self.assertNotIn("Authorization", self.net.received[1].headers)


if __name__ == "__main__":
    unittest.main()
