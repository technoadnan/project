import io
import unittest

from client.models import BodyNotRepeatable, TooManyRedirects
from client.prepare import body_length, prepare
from client.redirects import drop_headers, is_redirect, keeps_credentials, next_method, next_url
from client.session import Session
from network import Network, Response

A, B = "https://a.example", "https://b.example"


class Base(unittest.TestCase):
    def setUp(self):
        self.net = Network()
        self.session = Session(self.net, max_redirects=3)

    def chain(self, *steps, last=200):
        """Every step is (status, next address), starting at A + "/0"."""
        url = A + "/0"
        for status, following in steps:
            self.net.answer(url, status, following)
            url = next_url(url, following)
        self.net.answer(url, last)


class Preparing(Base):
    """Preparing"""

    def test_rest_of_a_stream(self):
        """Only the rest of a stream counts, and measuring doesn't move it"""
        stream = io.BytesIO(b"0123456789")
        stream.seek(7)
        self.assertEqual((body_length(stream), stream.tell()), (3, 7))
        self.net.answer(A + "/up")
        self.session.request("PUT", A + "/up", body=stream)
        self.assertEqual((self.net.received[0].headers, self.net.received[0].body), ({"Content-Length": "3"}, b"789"))

    def test_text(self):
        """A text arrives completely, whatever letters it has"""
        self.net.answer(A + "/up")
        for text in ("Müller", "山田 – 7 €", ""):
            self.session.request("POST", A + "/up", body=text)
            self.assertEqual(self.net.received[-1].body, text.encode("utf-8"))

    def test_same_headers_twice(self):
        """The caller's headers can be used again"""
        headers = {"X-Id": "7"}
        self.net.answer(A + "/up")
        self.session.request("PUT", A + "/up", headers=headers, body=b"0123456789")
        self.session.request("GET", A + "/up", headers=headers)
        self.assertEqual(headers, {"X-Id": "7"})
        self.assertEqual(self.net.received[1].headers, {"X-Id": "7"})

    def test_unknown_length(self):
        """A generator is sent in chunks"""
        request = prepare("put", A, None, (part for part in [b"a", b"b"]))
        self.assertEqual((request.method, request.headers), ("PUT", {"Transfer-Encoding": "chunked"}))


class Rules(Base):
    """The rules for redirects"""

    def test_what_is_followed(self):
        """Only five codes with a Location are redirects"""
        there = {"Location": "/x"}
        self.assertEqual([code for code in range(200, 600) if is_redirect(Response(code, there))], [301, 302, 303, 307, 308])
        self.assertEqual([code for code in range(200, 600) if is_redirect(Response(code))], [])
        self.net.answer(A + "/x", 302)
        self.assertEqual(self.session.request("GET", A + "/x").status, 302)

    def test_addresses(self):
        """Location can have every form that a link can have"""
        for location, expected in (("https://b.example/x", "https://b.example/x"), ("/x", A + "/x"), ("part-2", A + "/docs/part-2"),
                                   ("?page=2", A + "/docs/part-1?page=2"), ("../x", A + "/x"), ("//b.example/x", "https://b.example/x")):
            self.assertEqual(next_url(A + "/docs/part-1?page=1", location), expected, location)

    def test_after_303(self):
        """After 303 comes a GET, and HEAD stays HEAD"""
        self.assertEqual([next_method(303, name) for name in ("POST", "PUT", "PATCH", "DELETE", "GET", "HEAD")], ["GET"] * 5 + ["HEAD"])

    def test_after_301_and_302(self):
        """After 301 and 302 only POST changes"""
        for status in (301, 302):
            found = [next_method(status, name) for name in ("POST", "PUT", "PATCH", "DELETE", "GET", "HEAD")]
            self.assertEqual(found, ["GET", "PUT", "PATCH", "DELETE", "GET", "HEAD"], status)

    def test_after_307_and_308(self):
        """After 307 and 308 nothing changes"""
        for status in (307, 308):
            self.assertEqual([next_method(status, name) for name in ("POST", "PUT", "DELETE")], ["POST", "PUT", "DELETE"], status)


class Credentials(Base):
    """Credentials"""

    def follows(self, old, *new):
        return [keeps_credentials(old, url) for url in new]

    def test_other_places(self):
        """Another host, port or scheme gets no credentials"""
        self.assertEqual(self.follows("https://files.example/x", "https://partner-files.example/x", "https://cdn.files.example/x",
                                      "https://files.example.evil.example/x", "https://files.example:8443/x", "http://files.example/x"), [False] * 5)

    def test_same_place(self):
        """The same place keeps them, however it is written"""
        self.assertEqual(self.follows("https://files.example/x", "https://files.example/y?z=1", "https://FILES.example/x",
                                      "https://files.example:443/x"), [True] * 3)

    def test_upgrade(self):
        """From http to https they stay"""
        self.assertEqual(self.follows("http://files.example/x", "https://files.example/x"), [True])
        self.assertEqual(self.follows("http://files.example:8080/x", "http://files.example:8080/y"), [True])

    def test_names_in_any_case(self):
        """Headers are found in any case"""
        self.assertEqual(drop_headers({"authorization": "x", "COOKIE": "y", "X-Id": "7"}, "Authorization", "Cookie"), {"X-Id": "7"})
        self.chain((302, B + "/1"))
        self.session.request("GET", A + "/0", headers={"authorization": "Bearer t0k3n", "cookie": "id=1", "accept": "*/*"})
        self.assertEqual(self.net.received[1].headers, {"accept": "*/*"})

    def test_gone_for_good(self):
        """The token doesn't come back later in the chain"""
        self.chain((307, B + "/1"), (302, "/2"), (302, "/3"))
        self.session.request("GET", A + "/0", headers={"Authorization": "Bearer t0k3n", "X-Id": "7"})
        self.assertEqual([r.headers for r in self.net.received[1:]], [{"X-Id": "7"}] * 3)


class Bodies(Base):
    """Sending a body again"""

    def test_from_the_same_position(self):
        """A stream is sent again from where the caller left it"""
        self.chain((307, "/1"), (308, "/2"))
        stream = io.BytesIO(b"skip this, 0123456789")
        stream.seek(11)
        self.session.request("PUT", A + "/0", body=stream)
        self.assertEqual([r.body for r in self.net.received], [b"0123456789"] * 3)

    def test_generator(self):
        """A generator is never sent half or empty"""
        self.chain((307, "/1"))
        with self.assertRaises(BodyNotRepeatable):
            self.session.request("PUT", A + "/0", body=(part for part in [b"one", b"two"]))
        self.assertEqual([r.body for r in self.net.received], [b"onetwo"])

    def test_generator_without_need(self):
        """A generator is fine if the body isn't needed again"""
        self.chain((303, "/1"))
        self.assertEqual(self.session.request("POST", A + "/0", body=iter([b"one"])).status, 200)
        self.assertEqual((self.net.received[1].method, self.net.received[1].body), ("GET", b""))

    def test_no_trace_of_the_body(self):
        """A GET has no body and no headers about one"""
        self.chain((302, "/1"))
        for body in (b"hello", io.BytesIO(b"hello"), iter([b"hello"])):
            self.session.request("POST", A + "/0", headers={"Content-Type": "text/plain", "X-Id": "7"}, body=body)
            self.assertEqual(self.net.received[-1], ("GET", A + "/1", {"X-Id": "7"}, b""))

    def test_body_after_301(self):
        """If the method stays, the body stays too"""
        self.chain((301, "/1"))
        self.session.request("PUT", A + "/0", headers={"Content-Type": "text/plain"}, body=b"hello")
        self.assertEqual(self.net.received[1], ("PUT", A + "/1", {"Content-Type": "text/plain", "Content-Length": "5"}, b"hello"))


class Chains(Base):
    """Chains"""

    def test_exactly_the_limit(self):
        """max_redirects redirects are fine"""
        self.chain((302, "/1"), (302, "/2"), (302, "/3"))
        response = self.session.request("GET", A + "/0")
        self.assertEqual((response.status, response.url, len(response.history)), (200, A + "/3", 3))

    def test_one_more(self):
        """One more is too many, and isn't sent"""
        self.chain((302, "/1"), (302, "/2"), (302, "/3"), (302, "/4"))
        with self.assertRaises(TooManyRedirects):
            self.session.request("GET", A + "/0")
        self.assertEqual(len(self.net.received), 4)

    def test_no_redirects_at_all(self):
        """A limit of 0 allows none"""
        self.chain((302, "/1"))
        with self.assertRaises(TooManyRedirects):
            Session(self.net, max_redirects=0).request("GET", A + "/0")
        self.assertEqual(len(self.net.received), 1)
