import unittest

from reviews import InvalidText, NotFound, Rejected, ReviewService


def checker(text):
    return "awful" not in text


class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.service = ReviewService(checker)

    def test_create(self):
        review = self.service.create("ada", "kettle", "  Works well ")
        self.assertEqual(review, {"id": 1, "user": "ada", "product": "kettle", "text": "Works well", "history": []})

    def test_rejected(self):
        with self.assertRaises(Rejected):
            self.service.create("ada", "kettle", "awful people")
        self.assertEqual(self.service.strikes("ada"), 1)

    def test_edit(self):
        review = self.service.create("ada", "kettle", "Works well")
        edited = self.service.edit("ada", review["id"], "Broke after a week")
        self.assertEqual((edited["text"], edited["history"]), ("Broke after a week", ["Works well"]))

    def test_edit_is_moderated(self):
        review = self.service.create("ada", "kettle", "Works well")
        with self.assertRaises(Rejected):
            self.service.edit("ada", review["id"], "awful people")

    def test_invalid(self):
        for text in (None, "", "x" * 1001):
            with self.assertRaises(InvalidText):
                self.service.edit("ada", 1, text)
        with self.assertRaises(NotFound):
            self.service.get(5)


if __name__ == "__main__":
    unittest.main()
