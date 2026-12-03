"""Word Guessing Game: reference sketch for the Educative AI-assisted coding problem.

Provenance (read first):
- From the user's paste of the Educative page: the file names `rules.py` and
  `hints.py`, the class `Hints`, the method `Hints.possible_answers()`, the
  attributes `game.words`, `game.history` (a list of (guess, pattern) clues),
  `game.compare(guess, word)`, `game.comparisons`, the test name
  `test_repeated_letter_in_guess`, and the optimize target (at most 20,000
  comparisons on a 10,000-word list, hints after each of 5 guesses, same hints).
- Everything else is a SKETCH. The real code was not visible, so the method
  bodies, the `Game` stand-in class, and the pattern encoding used here
  ('G' right spot, 'Y' wrong spot, 'B' absent) are assumptions. Match the real
  code's encoding and signatures when you open the problem.

Contents:
1. compare(): correct repeated-letter handling (two passes plus letter counts).
   This is the likely fix for the "Repeated letters" bug in rules.py
   (inference, not from source).
2. NaiveHints.possible_answers(): the Stage 2 feature as a straightforward filter.
3. Hints.possible_answers(): the Stage 3 optimized version, an incremental cache
   of surviving candidates that applies each new clue only to the survivors.

Caveat on the 2-comparisons-per-word bound: the optimized version costs
N + |S1| + |S2| + |S3| + |S4| comparisons, where S_i is the set of words that
survive the first i clues. It stays under 2N only if the first clue cuts the
list sharply, as a typical clue does on a realistic word list. This is not a
hard worst-case bound: a first guess that leaves many survivors could exceed 2N.
"""
from collections import Counter


def compare(guess, answer):
    """Return the clue pattern for `guess` against `answer`.

    Pass 1 marks exact matches and counts the answer letters left unmatched.
    Pass 2 marks a wrong-spot letter only while that letter still has unmatched
    copies, so a doubled guess letter is not over-reported.
    """
    n = len(guess)
    res = ["B"] * n
    remaining = Counter()
    for i in range(n):
        if guess[i] == answer[i]:
            res[i] = "G"
        else:
            remaining[answer[i]] += 1
    for i in range(n):
        if res[i] != "G" and remaining[guess[i]] > 0:
            res[i] = "Y"
            remaining[guess[i]] -= 1
    return "".join(res)


class Game:
    """Minimal stand-in for the real game object (sketch, not the real class)."""

    def __init__(self, words):
        self.words = words
        self.history = []  # list of (guess, pattern)
        self.comparisons = 0

    def compare(self, guess, word):
        self.comparisons += 1
        return compare(guess, word)


class NaiveHints:
    """Stage 2: correct but re-checks every clue against every word on each call."""

    def __init__(self, game):
        self.game = game

    def possible_answers(self):
        g = self.game
        return sorted(
            w for w in g.words
            if all(g.compare(guess, w) == pat for guess, pat in g.history)
        )


class Hints:
    """Stage 3: cache the surviving candidates and apply only new clues to them."""

    def __init__(self, game):
        self.game = game
        self._cand = None    # words that survive every clue in self._prefix
        self._prefix = []    # copy of the clues already applied
        self._words = None   # the word list the cache was built from

    def possible_answers(self):
        g = self.game
        h = g.history
        k = len(self._prefix)
        stale = (
            self._cand is None
            or self._words is not g.words      # new word list (new game)
            or len(h) < k                      # history shrank (reset or undo)
            or list(h[:k]) != self._prefix     # an earlier clue changed
        )
        if stale:
            self._cand, self._prefix, self._words = list(g.words), [], g.words
        for guess, pat in h[len(self._prefix):]:
            if self._cand:
                self._cand = [w for w in self._cand if g.compare(guess, w) == pat]
            self._prefix.append((guess, pat))
        return sorted(self._cand)


def _naive_answers(words, history):
    """Uncounted reference used by the self-test."""
    return sorted(w for w in words if all(compare(g, w) == p for g, p in history))


if __name__ == "__main__":
    import random

    # Repeated letters: only one 'e' in "abide", so only one 'e' is marked.
    assert compare("speed", "abide") == "BBYBY", compare("speed", "abide")
    assert compare("eerie", "there") == "YBYBG", compare("eerie", "there")
    assert compare("crane", "crane") == "GGGGG"

    # Random 5-letter words; a 20-letter alphabet keeps clues informative.
    rng = random.Random(1)
    alphabet = "abcdefghijklmnoprstu"
    pool = set()
    while len(pool) < 10_000:
        pool.add("".join(rng.choice(alphabet) for _ in range(5)))
    words = sorted(pool)

    worst = 0
    for _ in range(20):
        game = Game(words)
        hints = Hints(game)
        answer = rng.choice(words)
        for _ in range(5):
            guess = rng.choice(words)
            game.history.append((guess, compare(guess, answer)))
            assert hints.possible_answers() == _naive_answers(words, game.history)
        worst = max(worst, game.comparisons)
    print(f"optimized: worst comparisons over 20 games = {worst} (target <= 20000)")

    # Naive version for contrast: same answers, far more comparisons.
    game = Game(words)
    naive = NaiveHints(game)
    answer = rng.choice(words)
    for _ in range(5):
        guess = rng.choice(words)
        game.history.append((guess, compare(guess, answer)))
        naive.possible_answers()
    print(f"naive: comparisons for one game = {game.comparisons}")

    # Cache invalidation: shrinking or replacing history forces a recompute.
    game = Game(words)
    hints = Hints(game)
    answer = rng.choice(words)
    for _ in range(3):
        guess = rng.choice(words)
        game.history.append((guess, compare(guess, answer)))
        hints.possible_answers()
    game.history = game.history[:1]
    assert hints.possible_answers() == _naive_answers(words, game.history)
    other = rng.choice(words)
    game.history = [(other, compare(other, answer))]
    assert hints.possible_answers() == _naive_answers(words, game.history)
    print("all self-tests passed")
