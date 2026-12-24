import os
import shutil
import tempfile
import unittest

from api import create_app
from racecheck import races
from shortener import Expired, Forbidden, Invalid, NotFound, Shortener, Taken, validate_url

URL = "https://example.com/page"


class Base(unittest.TestCase):
    def setUp(self):
        self.now = 1000.0
        self.folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.folder)
        self.count = 0
        self.service = self.make()

    def make(self, codes=None):
        self.count += 1
        extra = {} if codes is None else {"codes": codes}
        return Shortener(os.path.join(self.folder, f"{self.count}.db"), clock=lambda: self.now, **extra)


class Validation(Base):
    """URLs and custom codes"""

    def test_schemes(self):
        """Accepts only http and https"""
        for url in ("http://example.com", "https://example.com:8080/a?b=c#d", "HTTPS://Example.com"):
            validate_url(url)
        for url in ("ftp://example.com", "javascript://alert(1)", "file:///etc/passwd", "example.com", ""):
            with self.assertRaises(Invalid, msg=url):
                validate_url(url)

    def test_needs_a_host(self):
        """A URL without a host is invalid"""
        for url in ("https://", "http:///path", "http://[broken"):
            with self.assertRaises(Invalid, msg=url):
                validate_url(url)

    def test_types(self):
        """Values that aren't text are invalid, not a crash"""
        for url in (None, 7, ["https://example.com"], {"a": "://"}):
            with self.assertRaises(Invalid, msg=repr(url)):
                validate_url(url)

    def test_code_format(self):
        """Custom codes have 4 to 20 letters, digits, - or _"""
        for code in ("abcd", "Spring-Sale_24", "x" * 20):
            self.assertEqual(self.service.create("ada", URL, code=code)["code"], code)
        for code in ("abc", "x" * 21, "has space", "slash/es", "ünïcode", "abcd\n", "", 12345):
            with self.assertRaises(Invalid, msg=repr(code)):
                self.service.create("ada", URL, code=code)

    def test_reserved_codes(self):
        """Paths of the API can't be taken as codes"""
        for code in ("links", "stats"):
            with self.assertRaises(Invalid):
                self.service.create("ada", URL, code=code)

    def test_ttl(self):
        """The lifetime is a whole number of at least 1"""
        for ttl in (0, -5, 1.5, "60", True):
            with self.assertRaises(Invalid, msg=repr(ttl)):
                self.service.create("ada", URL, ttl=ttl)
        self.assertEqual(self.service.create("ada", URL, ttl=1)["expires_at"], 1001.0)
        self.assertIsNone(self.service.create("ada", URL)["expires_at"])


class Codes(Base):
    """Codes and collisions"""

    def test_generated_collision(self):
        """Draws again when a generated code is taken"""
        drawn = iter(["aaaa", "aaaa", "aaaa", "bbbb"])
        service = self.make(codes=lambda: next(drawn))
        self.assertEqual([service.create("ada", URL)["code"] for _ in range(2)], ["aaaa", "bbbb"])

    def test_taken_keeps_the_first(self):
        """A taken custom code leaves the first link alone"""
        self.service.create("ada", URL, code="demo")
        with self.assertRaises(Taken):
            self.service.create("bob", "https://other.example", code="demo")
        self.assertEqual(self.service.info("demo")["owner"], "ada")

    def test_case_matters(self):
        """Codes are case sensitive"""
        self.service.create("ada", URL, code="Demo")
        self.service.create("ada", "https://other.example", code="demo")
        self.assertEqual(self.service.resolve("Demo"), URL)

    def test_same_code_at_once(self):
        """Two requests for one code: one succeeds, the other gets Taken"""
        for service, a, b in races(self.make, lambda s: s.create("ada", URL, code="demo"),
                                   lambda s: s.create("bob", URL, code="demo"), limit=60):
            results = [a, b]
            self.assertEqual(sum(isinstance(r, dict) for r in results), 1, results)
            self.assertEqual(sum(isinstance(r, Taken) for r in results), 1, results)


class Lifetime(Base):
    """Expiry and hits"""

    def test_expires_at_the_edge(self):
        """A link is gone in the second it expires"""
        self.service.create("ada", URL, code="demo", ttl=60)
        self.now = 1059.9
        self.assertEqual(self.service.resolve("demo"), URL)
        self.now = 1060.0
        with self.assertRaises((Expired, NotFound)):
            self.service.resolve("demo")

    def test_expired_is_not_unknown(self):
        """Expired links raise Expired, unknown codes NotFound"""
        self.service.create("ada", URL, code="demo", ttl=60)
        self.now = 5000.0
        with self.assertRaises(Expired):
            self.service.resolve("demo")
        with self.assertRaises(NotFound):
            self.service.resolve("nope")

    def test_expired_visits_do_not_count(self):
        """A visit to an expired link isn't a hit, and its details stay readable"""
        self.service.create("ada", URL, code="demo", ttl=60)
        self.service.resolve("demo")
        self.now = 5000.0
        with self.assertRaises(Exception):
            self.service.resolve("demo")
        self.assertEqual(self.service.info("demo")["hits"], 1)

    def test_hits_at_once(self):
        """Two visits at the same moment count twice"""
        def setup():
            service = self.make()
            service.create("ada", URL, code="demo")
            return service

        for service, _, _ in races(setup, lambda s: s.resolve("demo"), lambda s: s.resolve("demo"), limit=60):
            self.assertEqual(service.info("demo")["hits"], 2)

    def test_survives_a_restart(self):
        """Links and hits are really in the database"""
        self.service.create("ada", URL, code="demo")
        self.service.resolve("demo")
        again = Shortener(self.service.path, clock=lambda: self.now)
        self.assertEqual(again.info("demo")["hits"], 1)


class Ownership(Base):
    """Deleting and statistics"""

    def test_only_the_owner(self):
        """Only the owner can delete a link"""
        self.service.create("ada", URL, code="demo")
        with self.assertRaises(Forbidden):
            self.service.delete("demo", "bob")
        self.assertEqual(self.service.resolve("demo"), URL)
        self.service.delete("demo", "ada")
        with self.assertRaises(NotFound):
            self.service.info("demo")

    def test_delete_twice(self):
        """Deleting something that isn't there raises NotFound"""
        self.service.create("ada", URL, code="demo")
        self.service.delete("demo", "ada")
        for code in ("demo", "never"):
            with self.assertRaises(NotFound):
                self.service.delete(code, "ada")

    def test_code_is_free_after_delete(self):
        """A deleted code can be used again and starts at zero"""
        self.service.create("ada", URL, code="demo")
        self.service.resolve("demo")
        self.service.delete("demo", "ada")
        self.assertEqual(self.service.create("bob", URL, code="demo")["hits"], 0)

    def test_stats_skip_expired_links(self):
        """Counts active links, and the hits of all of them"""
        self.service.create("ada", URL, code="long")
        self.service.create("ada", URL, code="short", ttl=60)
        for code in ("long", "short", "short"):
            self.service.resolve(code)
        self.assertEqual(self.service.stats(), {"links": 2, "hits": 3})
        self.now = 1060.0
        self.assertEqual(self.service.stats(), {"links": 1, "hits": 3})

    def test_stats_when_empty(self):
        """Both totals start at 0"""
        self.assertEqual(self.service.stats(), {"links": 0, "hits": 0})


class Http(Base):
    """HTTP API"""

    def setUp(self):
        super().setUp()
        self.client = create_app(self.service).client({"X-User": "ada"})

    def test_redirect(self):
        """Redirects with a 302 and counts the visit"""
        self.assertEqual(self.client.post("/links", json={"url": URL, "code": "demo"}).status_code, 201)
        response = self.client.get("/demo")
        self.assertEqual((response.status_code, response.headers.get("Location"), response.text), (302, URL, ""))
        self.assertEqual(self.client.get("/links/demo").json()["hits"], 1)

    def test_statuses(self):
        """Each failure has its own status"""
        self.client.post("/links", json={"url": URL, "code": "demo", "ttl": 60})
        seen = [self.client.post("/links", json={"url": "nope"}).status_code,
                self.client.post("/links", json={"url": URL, "code": "demo"}).status_code,
                self.client.delete("/links/demo", headers={"X-User": "bob"}).status_code,
                self.client.get("/missing").status_code]
        self.now = 2000.0
        seen.append(self.client.get("/demo").status_code)
        self.assertEqual(seen, [400, 409, 403, 404, 410])
        self.assertEqual(self.client.delete("/links/demo").status_code, 204)
