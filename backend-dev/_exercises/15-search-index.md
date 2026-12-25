---
id: search-index
lesson: 15
title: Build an inverted index
level: hard
kind: py
mins: 30
summary: The data structure behind Elasticsearch, with tokenizing, AND queries and TF-IDF ranking.
---
`WHERE body LIKE '%term%'` reads every row. Search engines instead build an **inverted index**: for each word, the set of documents that contain it, like the index at the back of a book. Ranking then decides which matches come first.

Build `Index`:

- `tokenize(text)` → lowercase words: split on anything that isn't a letter or digit, and drop `STOPWORDS`.
- `add(doc_id, text)` indexes a document. Adding an existing id **replaces** it.
- `remove(doc_id)` takes a document out of the index.
- `search(query, limit=10)` returns doc ids that contain **every** query word (AND), best first:
  - score = sum over query words of `tf × idf`
  - `tf` = how many times the word appears in the document
  - `idf` = `math.log(N / df)`, where `N` is the number of documents and `df` how many contain the word
  - ties break by doc id, ascending
- An empty query, or one with only stopwords or unknown words, returns `[]`.

## Hints
- Keep `self.postings: dict[str, dict[doc_id, count]]`: word → {doc: count}. `collections.Counter(tokens)` gives the counts.
- To remove a document you need its words: remember `self.docs[doc_id] = Counter(...)`.
- Intersect sets for AND: `set.intersection(*(set(self.postings[w]) for w in words))`.
- `sorted(ids, key=lambda d: (-score[d], d))` sorts by score, then id.

## Starter
```python
import math
import re
from collections import Counter

STOPWORDS = {"a", "an", "and", "the", "of", "to", "in", "is", "for", "on", "with"}


def tokenize(text: str) -> list[str]:
    return text.split()


class Index:
    def __init__(self):
        self.docs: dict[str, Counter] = {}
        self.postings: dict[str, dict[str, int]] = {}

    def add(self, doc_id: str, text: str) -> None:
        raise NotImplementedError

    def remove(self, doc_id: str) -> None:
        raise NotImplementedError

    def search(self, query: str, limit: int = 10) -> list[str]:
        raise NotImplementedError
```

## Solution
```python
import math
import re
from collections import Counter

STOPWORDS = {"a", "an", "and", "the", "of", "to", "in", "is", "for", "on", "with"}


def tokenize(text: str) -> list[str]:
    return [w for w in re.split(r"[^0-9a-z]+", text.lower()) if w and w not in STOPWORDS]


class Index:
    def __init__(self):
        self.docs: dict[str, Counter] = {}
        self.postings: dict[str, dict[str, int]] = {}

    def add(self, doc_id: str, text: str) -> None:
        if doc_id in self.docs:
            self.remove(doc_id)
        counts = Counter(tokenize(text))
        self.docs[doc_id] = counts
        for word, n in counts.items():
            self.postings.setdefault(word, {})[doc_id] = n

    def remove(self, doc_id: str) -> None:
        counts = self.docs.pop(doc_id, None)
        if counts is None:
            return
        for word in counts:
            docs = self.postings[word]
            del docs[doc_id]
            if not docs:
                del self.postings[word]

    def search(self, query: str, limit: int = 10) -> list[str]:
        words = list(dict.fromkeys(tokenize(query)))
        if not words or any(w not in self.postings for w in words):
            return []
        matches = set.intersection(*(set(self.postings[w]) for w in words))
        n = len(self.docs)
        score = {
            d: sum(self.postings[w][d] * math.log(n / len(self.postings[w])) for w in words)
            for d in matches
        }
        return sorted(matches, key=lambda d: (-score[d], d))[:limit]
```

## Checks
```python
DOCS = {
    "a": "Postgres indexes: B-tree indexes make lookups fast.",
    "b": "Caching with Redis makes reads fast.",
    "c": "Full-text search in Postgres uses an inverted index.",
    "d": "Redis, Redis everywhere: queues, caching, rate limits.",
    "e": "The basics of HTTP caching.",
}


def built(m):
    idx = m.Index()
    for doc_id, text in DOCS.items():
        idx.add(doc_id, text)
    return idx


def test_tokenize(m):
    """tokenize() lowercases, splits on punctuation and drops stopwords"""
    got = m.tokenize("The B-tree, and the Hash-Index!")
    assert got == ["b", "tree", "hash", "index"], f"Expected ['b', 'tree', 'hash', 'index'], got {got}"
    assert m.tokenize("") == [], "Empty text has no tokens"


def test_and(m):
    """Results contain every query word"""
    idx = built(m)
    assert sorted(idx.search("postgres")) == ["a", "c"], f"'postgres' is in a and c, got {idx.search('postgres')}"
    assert idx.search("redis fast") == ["b"], f"Only b has both 'redis' and 'fast', got {idx.search('redis fast')}"
    got = sorted(idx.search("REDIS, Caching!"))
    assert got == ["b", "d"], f"Queries are tokenized like documents: 'REDIS, Caching!' should match b and d, got {got}"


def test_rank(m):
    """Higher term frequency ranks first"""
    idx = built(m)
    assert idx.search("redis") == ["d", "b"], f"d says 'redis' twice, so it should beat b, got {idx.search('redis')}"


def test_idf(m):
    """Rare words count for more"""
    idx = m.Index()
    idx.add("x", "cache cache cache common")
    idx.add("y", "rare common")
    idx.add("z", "common cache")
    idx.add("w", "cache common")
    # 'common' is everywhere (idf 0); 'rare' appears once, 'cache' in three docs
    assert idx.search("common") == ["w", "x", "y", "z"], f"A word in every doc scores 0 everywhere: ties sort by id, got {idx.search('common')}"
    assert idx.search("rare") == ["y"]
    assert idx.search("cache")[0] == "x", "x has 'cache' three times"


def test_empty(m):
    """Empty, stopword-only and unknown queries return []"""
    idx = built(m)
    for q in ("", "the and of", "kubernetes", "redis kubernetes"):
        assert idx.search(q) == [], f"search({q!r}) should be [], got {idx.search(q)}"


def test_update_remove(m):
    """Re-adding replaces a document; removing takes it out"""
    idx = built(m)
    idx.add("b", "Memcached is also fast.")
    assert idx.search("redis") == ["d"], f"b no longer mentions redis, got {idx.search('redis')}"
    assert idx.search("memcached") == ["b"]
    idx.remove("d")
    assert idx.search("redis") == [], "After removing d nothing mentions redis"
    assert "redis" not in idx.postings, "Remove empty posting lists"
    idx.remove("missing")  # no error


def test_limit(m):
    """limit caps the results"""
    idx = m.Index()
    for i in range(30):
        idx.add(f"doc{i:02}", "log line " * (i % 5 + 1) + "extra")
    assert len(idx.search("line", limit=5)) == 5
    assert len(idx.search("line")) == 10, "The default limit is 10"
```

## Takeaway
Elasticsearch and Postgres full-text search are this structure plus stemming (`running` → `run`), phrase positions, and **BM25**, a TF-IDF refinement that stops a word repeated 50 times from dominating. The idea that makes search fast is the same: look up words, never scan documents.
