import os
import tempfile
import unittest

from api import create_app
from shortener import Invalid, NotFound, Shortener, Taken, validate_url


class ShortenerTests(unittest.TestCase):
    def setUp(self):
        self.now = 1000.0
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.service = Shortener(os.path.join(folder.name, "links.db"), clock=lambda: self.now)

    def test_rejects_text_that_is_no_url(self):
        validate_url("https://example.com/a?b=c")
        with self.assertRaises(Invalid):
            validate_url("example.com")

    def test_custom_code(self):
        link = self.service.create("ada", "https://example.com", code="demo")
        self.assertEqual(link, {"code": "demo", "url": "https://example.com", "owner": "ada", "hits": 0,
                                "created_at": 1000.0, "expires_at": None})
        with self.assertRaises(Taken):
            self.service.create("bob", "https://example.org", code="demo")

    def test_generated_code(self):
        link = self.service.create("ada", "https://example.com")
        self.assertEqual(self.service.resolve(link["code"]), "https://example.com")

    def test_counts_hits(self):
        self.service.create("ada", "https://example.com", code="demo")
        self.service.resolve("demo")
        self.service.resolve("demo")
        self.assertEqual(self.service.info("demo")["hits"], 2)
        self.assertEqual(self.service.stats(), {"links": 1, "hits": 2})

    def test_delete(self):
        self.service.create("ada", "https://example.com", code="demo")
        self.service.delete("demo", "ada")
        with self.assertRaises(NotFound):
            self.service.resolve("demo")

    def test_redirect_sends_the_long_url(self):
        self.service.create("ada", "https://example.com", code="demo")
        response = create_app(self.service).client().get("/demo")
        self.assertEqual(response.headers.get("Location"), "https://example.com")


if __name__ == "__main__":
    unittest.main()
