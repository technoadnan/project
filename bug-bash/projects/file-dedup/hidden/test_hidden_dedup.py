import os
import shutil
import tempfile
import time
import unittest

from dedup import Deduplicator, Item


class Handle:
    def __init__(self, f, disk):
        self.f, self.disk = f, disk

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()

    def read(self, size=-1):
        data = self.f.read(size)
        self.disk.largest = max(self.disk.largest, len(data))
        return data

    def readinto(self, buffer):
        count = self.f.readinto(buffer)
        self.disk.largest = max(self.disk.largest, count)
        return count

    def close(self):
        if not self.f.closed:
            self.f.close()
            self.disk.now -= 1

    def __getattr__(self, name):
        return getattr(self.f, name)


class Disk:
    """Opens files and keeps count. `broken` maps a path to the number of times it can still be opened."""

    def __init__(self, broken=None):
        self.broken, self.opened = dict(broken or {}), []
        self.now = self.peak = self.largest = 0

    def __call__(self, path, mode="r", *args, **kwargs):
        self.opened.append(path)
        if path in self.broken:
            self.broken[path] -= 1
            if self.broken[path] < 0:
                raise PermissionError(13, "Permission denied", path)
        self.now += 1
        self.peak = max(self.peak, self.now)
        time.sleep(0.001)
        return Handle(open(path, mode, *args, **kwargs), self)


class WeakHash:
    """Every file gets the same digest."""

    def __init__(self, data=b""):
        pass

    def update(self, data):
        pass

    def digest(self):
        return b"same"

    def hexdigest(self):
        return "same"


class Base(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.root)

    def path(self, name):
        return os.path.join(self.root, *name.split("/"))

    def write(self, name, data):
        os.makedirs(os.path.dirname(self.path(name)), exist_ok=True)
        with open(self.path(name), "wb") as f:
            f.write(data)
        return self.path(name)

    def groups(self, report, as_is=False):
        """Short names of the reported copies, sorted unless the order is the question."""
        groups = [[os.path.relpath(p, self.root).replace(os.sep, "/") for p in group] for group in report["groups"]]
        return groups if as_is else sorted(sorted(group) for group in groups)


class Scanning(Base):
    """Scanning folders"""

    def test_symbolic_links(self):
        """Links to files and folders are skipped"""
        self.write("real/a.txt", b"data")
        os.symlink(self.path("real/a.txt"), self.path("link.txt"))
        os.symlink(self.path("real"), self.path("folder"))
        errors = []
        self.assertEqual(Deduplicator().scan([self.root], errors), [Item(self.path("real/a.txt"), 4)])
        self.assertEqual(errors, [])

    def test_overlapping_roots(self):
        """A file under two roots counts once and is no copy of itself"""
        self.write("x/a.txt", b"data")
        for roots in ([self.root, self.path("x")], [self.path("x"), self.root], [self.path("x/a.txt"), self.root]):
            report = Deduplicator().run(roots)
            self.assertEqual((report["groups"], report["stats"]["files"]), ([], 1), roots)

    def test_hard_links(self):
        """Two hard links are one file, under the first path"""
        if not hasattr(os, "link"):
            self.skipTest("hard links don't exist here")
        self.write("b.txt", b"data")
        os.link(self.path("b.txt"), self.path("a.txt"))
        self.assertEqual(Deduplicator().scan([self.root], []), [Item(self.path("a.txt"), 4)])

    def test_empty_files(self):
        """Empty files are left out"""
        for name in ("a", "b", "c"):
            self.write(name, b"")
        self.write("d", b"x")
        self.assertEqual([i.size for i in Deduplicator().scan([self.root], [])], [1])

    def test_missing_root(self):
        """A root that doesn't exist is recorded and the others are scanned"""
        self.write("ok/a", b"x")
        errors = []
        found = Deduplicator().scan([self.path("gone"), self.path("ok")], errors)
        self.assertEqual([i.path for i in found], [self.path("ok/a")])
        self.assertEqual(errors, [{"path": self.path("gone"), "stage": "scan", "error": "FileNotFoundError"}])


class Reading(Base):
    """Reading as little as possible"""

    def test_unique_sizes(self):
        """A file with a unique size is never opened"""
        self.write("a", b"1"), self.write("b", b"22"), self.write("c", b"333"), self.write("d", b"444")
        disk = Disk()
        report = Deduplicator(open_file=disk).run([self.root])
        self.assertEqual({os.path.basename(p) for p in disk.opened}, {"c", "d"})
        self.assertEqual(report["stats"], {"files": 4, "sampled": 2, "hashed": 0})

    def test_sample_sees_the_end(self):
        """Files that differ only at the end are told apart by the sample"""
        self.write("a", b"h" * 9000 + b"1" * 50)
        self.write("b", b"h" * 9000 + b"2" * 50)
        report = Deduplicator(sample_size=50).run([self.root])
        self.assertEqual((report["stats"]["hashed"], report["groups"]), (0, []))

    def test_sample_sees_the_middle(self):
        """Files that differ only in the middle are told apart by the sample"""
        self.write("a", b"h" * 4000 + b"1" * 2000 + b"t" * 4000)
        self.write("b", b"h" * 4000 + b"2" * 2000 + b"t" * 4000)
        self.assertEqual(Deduplicator(sample_size=50).run([self.root])["stats"]["hashed"], 0)

    def test_difference_between_the_samples(self):
        """The full hash finds what the sample can't see"""
        self.write("a", b"h" * 2000 + b"1" + b"t" * 7999)
        self.write("b", b"h" * 2000 + b"2" + b"t" * 7999)
        report = Deduplicator(sample_size=50).run([self.root])
        self.assertEqual((report["stats"]["hashed"], report["groups"]), (2, []))

    def test_small_pieces(self):
        """Never reads more than one piece at a time"""
        for name in ("a", "b"):
            self.write(name, bytes(range(256)) * 40)
        disk = Disk()
        report = Deduplicator(open_file=disk, sample_size=16, chunk_size=100).run([self.root])
        self.assertEqual(self.groups(report), [["a", "b"]])
        self.assertLessEqual(disk.largest, 100)

    def test_closes_files(self):
        """Every file is closed again"""
        for name in "abcd":
            self.write(name, b"same content")
        disk = Disk()
        Deduplicator(open_file=disk).run([self.root])
        self.assertEqual(disk.now, 0)


class Certainty(Base):
    """Hash collisions"""

    def test_collision(self):
        """Different files with the same hash are not copies"""
        self.write("a", b"left!"), self.write("b", b"right")
        self.assertEqual(Deduplicator(new_hash=WeakHash).run([self.root])["groups"], [])

    def test_several_groups_in_one_hash(self):
        """One hash can hold several groups and a loner"""
        for name, data in (("a1", b"aaaa"), ("b1", b"bbbb"), ("a2", b"aaaa"), ("lone", b"cccc"), ("b2", b"bbbb"), ("b3", b"bbbb")):
            self.write(name, data)
        report = Deduplicator(new_hash=WeakHash, chunk_size=3).run([self.root])
        self.assertEqual(self.groups(report), [["a1", "a2"], ["b1", "b2", "b3"]])
        self.assertEqual(report["reclaimable"], 12)


class Failures(Base):
    """Files that can't be read"""

    def setUp(self):
        super().setUp()
        self.paths = [self.write(name, b"same bytes") for name in ("a", "b", "c", "d")]

    def test_while_sampling(self):
        """A file that fails while sampling is recorded once"""
        report = Deduplicator(open_file=Disk({self.path("b"): 0})).run([self.root])
        self.assertEqual(self.groups(report), [["a", "c", "d"]])
        self.assertEqual(report["errors"], [{"path": self.path("b"), "stage": "sample", "error": "PermissionError"}])
        self.assertEqual(report["stats"], {"files": 4, "sampled": 3, "hashed": 3})

    def test_while_hashing(self):
        """A file that fails while hashing keeps its stage"""
        report = Deduplicator(open_file=Disk({self.path("a"): 1})).run([self.root])
        self.assertEqual(self.groups(report), [["b", "c", "d"]])
        self.assertEqual(report["errors"], [{"path": self.path("a"), "stage": "hash", "error": "PermissionError"}])
        self.assertEqual(report["stats"], {"files": 4, "sampled": 4, "hashed": 3})


class Working(Base):
    """Threads and the report"""

    def peak(self, stage, workers):
        """The most files open at once while 12 files that all differ are sampled, or sampled and hashed."""
        for i in range(12):
            only_sampled = bytes([65 + i]) * 1000
            self.write(f"f{i:02}", only_sampled if stage == "sample" else b"h" * 200 + bytes([65 + i]) + b"t" * 799)
        disk = Disk()
        report = Deduplicator(workers=workers, sample_size=50, open_file=disk).run([self.root])
        self.assertEqual(report["stats"]["hashed"], 0 if stage == "sample" else 12)
        self.assertEqual(report["groups"], [])
        return disk.peak

    def test_uses_the_workers(self):
        """Several files are read at the same time"""
        self.assertGreaterEqual(self.peak("sample", workers=4), 2)

    def test_worker_limit(self):
        """Never more than `workers` files are open"""
        for stage in ("sample", "hash"):
            for workers in (1, 3):
                self.assertLessEqual(self.peak(stage, workers), workers, stage)

    def test_same_report_every_time(self):
        """Groups and paths are sorted, whatever order the roots are in"""
        for name, data in (("b/2", b"two"), ("a/9", b"two"), ("c/1", b"one"), ("b/1", b"one"), ("a/x", b"four"), ("c/x", b"four")):
            self.write(name, data)
        want = [["a/9", "b/2"], ["a/x", "c/x"], ["b/1", "c/1"]]
        for roots in (["a", "b", "c"], ["c", "b", "a"], ["b", "c", "a"]):
            self.assertEqual(self.groups(Deduplicator().run([self.path(r) for r in roots]), as_is=True), want)

    def test_reclaimable(self):
        """Counts every copy but one"""
        for name in "abc":
            self.write(name, b"x" * 100)
        self.write("d", b"y" * 7), self.write("e", b"y" * 7)
        self.assertEqual(Deduplicator().run([self.root])["reclaimable"], 207)
