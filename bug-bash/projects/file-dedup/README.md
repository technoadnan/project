# File Deduplication

`dedup.py` finds files with exactly the same content. Everything it reports as a copy will be deleted, so it must be sure.

```python
report = Deduplicator().run(["inbox", "archive/2030"])
{
    "groups": [["archive/2030/plan.pdf", "inbox/plan (1).pdf"]],
    "reclaimable": 48213,
    "stats": {"files": 5, "sampled": 4, "hashed": 2},
    "errors": [{"path": "inbox/locked.bin", "stage": "sample", "error": "PermissionError"}],
}
```

## `Deduplicator(workers=4, sample_size=1024, chunk_size=65536, open_file=open, new_hash=hashlib.sha256)`

- Read every file through `self.open_file(path, "rb")`. The archive passes its own function, and so do the tests.
- `self.new_hash()` returns a new hash object with `update` and `digest`.

## Stages

### `scan(roots, errors)`

Returns an `Item(path, size)` for every file under the roots, at any depth. A root can also be a single file. A path is the
root joined with the way down from it.

- Symbolic links are skipped, whether they point to a file or to a folder.
- A file reached twice, through roots that overlap or through a hard link, counts once, under its alphabetically first path.
- Empty files are left out, because deleting them frees nothing.
- A path that can't be read is recorded in `errors` with the stage `scan`, and the scan goes on. That includes a root that
  doesn't exist.

### `sample(item)`

Returns a digest of three small pieces: the start, the middle and the end of the file, `sample_size` bytes each. In small
files the pieces may overlap.

### `full_hash(item)`

Returns the digest of the whole file. Files are read in pieces of at most `chunk_size` bytes, never as a whole.

### `confirm(items)`

Gets files with the same size and hash and returns the groups of two or more that really are equal. Files are compared byte
by byte, and one hash can turn out to hold several groups.

### `run(roots)`

Runs the stages and builds the report. Each stage only sees what the one before couldn't tell apart.

- Only files that share their size with another file are opened at all. Only files that share size and sample are hashed.
- Sampling and hashing run on a `ThreadPoolExecutor`, with at most `workers` files open at a time.
- A file that fails while it is sampled or hashed is recorded once, with the stage `sample` or `hash` and the name of the
  exception, and left out. All other files are still handled. If a comparison fails, every file of that hash is recorded with
  the stage `compare` and none of them is reported as a copy.
- `stats` counts the files `scan` returned, and the files that were sampled and hashed without an error.
- `reclaimable` adds up the size of every copy but one in each group.
- The same input gives the same report: paths inside a group are sorted, and groups are sorted by their first path.

## Files

| file | |
| --- | --- |
| `dedup.py` | your work goes here |
| `server.py` | an HTTP API with a small demo folder (locked) |
| `test_dedup.py` | a few public tests (locked) |
| `test_client.py` | a scratch script, change it freely |
