---
id: catch-mutants
lesson: 27
title: Write tests that catch bugs
level: medium
kind: py
mins: 25
summary: Flip it around: you write the tests, and the checks try buggy versions to see if your tests notice.
---
A test suite is only as good as the bugs it catches. **Mutation testing** measures exactly that: make small bugs ("mutants") in the code and see whether any test fails. A test that passes no matter what isn't testing anything.

Here's a spec for `slugify(text, max_length=40)`:

1. Lowercase.
2. Remove accents: `é` → `e`, `ü` → `u`.
3. Every run of characters that aren't `a-z` or `0-9` becomes **one** `-`.
4. No `-` at the start or end.
5. Cut to at most `max_length` characters, then strip a trailing `-` again.

Write test functions in `main.py`. Each one takes the implementation as a parameter called `slugify`:

```python
def test_lowercase(slugify):
    assert slugify("Hello") == "hello"
```

The checks run your tests against a **correct** implementation (they must all pass) and against five **mutants**, each breaking one rule. Every mutant must make at least one of your tests fail.

## Hints
- One test per rule is a good start. Then ask: which input would only pass if the rule were implemented?
- Rule 3 has two parts: *any* non-alphanumeric run (spaces, punctuation, underscores) and *one* dash for a run.
- Rule 5 hides a trap: what if the cut lands right after a dash?
- Use `max_length` explicitly in a test, like `slugify("...", max_length=10)`.

## Starter
```python
# Write tests that pin down the spec. Each test gets the implementation as `slugify`.


def test_basic(slugify):
    assert slugify("Hello World") is not None
```

## Solution
```python
def test_lowercase(slugify):
    assert slugify("Hello World") == "hello-world"


def test_accents(slugify):
    assert slugify("Crème Brûlée") == "creme-brulee"
    assert slugify("Über") == "uber"


def test_collapse_runs(slugify):
    assert slugify("a  --  b") == "a-b"
    assert slugify("one, two & three!") == "one-two-three"
    assert slugify("snake_case") == "snake-case"


def test_trim(slugify):
    assert slugify("  --Hello!--  ") == "hello"


def test_max_length(slugify):
    assert slugify("abcdefghij klm", max_length=10) == "abcdefghij"
    assert slugify("abcdefghi jklm", max_length=10) == "abcdefghi"
    assert len(slugify("word " * 20)) <= 40
```

## Checks
```python
import re
import unicodedata


def reference(text, max_length=40):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text[:max_length].rstrip("-")


def no_lower(text, max_length=40):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    text = re.sub(r"[^A-Za-z0-9]+", "-", text).strip("-")
    return text[:max_length].rstrip("-")


def no_accents(text, max_length=40):
    text = text.lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text[:max_length].rstrip("-")


def no_collapse(text, max_length=40):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    text = re.sub(r"[^a-z0-9]", "-", text).strip("-")
    return text[:max_length].rstrip("-")


def no_trim(text, max_length=40):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text[:max_length]


def bad_cut(text, max_length=40):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text[:max_length]


def user_tests(m):
    tests = [(name, fn) for name, fn in vars(m).items() if name.startswith("test_") and callable(fn)]
    assert tests, "Write some test_* functions in main.py"
    return tests


def caught(m, impl):
    """Names of the user's tests that fail against impl."""
    failed = []
    for name, fn in user_tests(m):
        try:
            fn(impl)
        except Exception:
            failed.append(name)
    return failed


def test_correct_passes(m):
    """All your tests pass on a correct slugify"""
    for name, fn in user_tests(m):
        try:
            fn(reference)
        except AssertionError as exc:
            raise AssertionError(f"{name} fails on the correct implementation: {exc or 'assertion failed'}. Check the expected value.")


def test_catches_case(m):
    """Catches a slugify that forgets to lowercase"""
    assert caught(m, no_lower), "No test failed when slugify kept upper-case letters"


def test_catches_accents(m):
    """Catches a slugify that drops accented letters instead of converting them"""
    assert caught(m, no_accents), "No test failed when 'é' was removed instead of becoming 'e'"


def test_catches_collapse(m):
    """Catches a slugify that turns each character into its own dash"""
    assert caught(m, no_collapse), "No test failed when 'a  b' became 'a--b' instead of 'a-b'"


def test_catches_trim(m):
    """Catches a slugify that leaves dashes at the ends"""
    assert caught(m, no_trim), "No test failed when ' hello! ' became '-hello-'"


def test_catches_cut(m):
    """Catches a slugify that leaves a dash after cutting"""
    assert caught(m, bad_cut), "No test failed when cutting to max_length left a trailing '-'"
```

## Takeaway
Coverage tells you which lines ran; mutation testing tells you whether your assertions would notice them being wrong. Tools like `mutmut` (Python) and Stryker (JavaScript) automate this. The habit to keep: for every test, ask which bug it would catch.
