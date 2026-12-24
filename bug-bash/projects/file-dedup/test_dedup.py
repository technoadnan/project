import os
import tempfile
import unittest

from dedup import Deduplicator, Item


class DedupTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = folder.name

    def write(self, name, data):
        path = os.path.join(self.root, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)
        return path

    def test_scan_goes_into_folders(self):
        paths = [self.write(name, b"12345") for name in ("a.txt", "x/b.txt", "x/y/c.txt")]
        found = Deduplicator().scan([self.root], [])
        self.assertEqual(sorted(found), [Item(path, 5) for path in paths])

    def test_same_content_same_hash(self):
        one, two, other = (self.write(n, d) for n, d in (("1", b"same"), ("2", b"same"), ("3", b"diff")))
        dedup = Deduplicator()
        self.assertEqual(dedup.full_hash(Item(one, 4)), dedup.full_hash(Item(two, 4)))
        self.assertNotEqual(dedup.full_hash(Item(one, 4)), dedup.full_hash(Item(other, 4)))
        self.assertNotEqual(dedup.sample(Item(one, 4)), dedup.sample(Item(other, 4)))

    def test_finds_the_copies(self):
        one, two = self.write("a.txt", b"same"), self.write("b/a.txt", b"same")
        self.write("c.txt", b"diff")
        self.write("d.txt", b"longer")
        report = Deduplicator().run([self.root])
        self.assertEqual([sorted(group) for group in report["groups"]], [sorted([one, two])])
        self.assertEqual(report["errors"], [])
        self.assertEqual((report["stats"]["files"], report["stats"]["hashed"]), (4, 2))


if __name__ == "__main__":
    unittest.main()
