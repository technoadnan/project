# Educative AI-assisted coding problems

Labels used in this file:
- **[user-provided]**: from the user's own paste of the Educative page. This outranks everything else.
- **[not found]**: nobody could read it. educative.io was not reachable from the research environment, and search turned up no problem-level text.
- **Likely approach (inference, not from source)**: our own guess at what the problem probably involves. Treat it as a warm-up idea, not as the actual task.

The difficulty, stage count, minutes and file count in each heading come from the listing the user pasted [user-provided]. Stage titles for the 3-stage problems follow the round format the user pasted (Fix a bug, Build a feature, Optimize, 20 min each, AI assisted) [user-provided]. That format was confirmed in detail only for Game Leaderboard. For the other problems it is assumed to apply the same way.

---

## Word Guessing Game — easy · 2 stages · 60 min · 6 files

[not found] for the official one-line description. From the names in the paste (`compare`, `history`, `Hints`), it looks like a Wordle-style game (inference).

Listing notes [user-provided]: "Resumes in Atlassian's format". "Last result (Amazon's format): 0 of 1 stage cleared".

> **Unresolved discrepancy.** The listing says **2 stages**, but the pasted stage list shows **3 stages** (Fix a bug, Build a feature, Optimize). 3 × 20 min = 60 min matches the listing's minutes, but not its stage count. The "0 of 1 stage" result in Amazon's format suggests the stage count may differ by company format, but that is a guess. Open the problem to check.

1. Fix a bug — 20 min — AI assisted
   Bug 1, Bug 2
   Bug "Repeated letters": a bug in `rules.py` makes `test_repeated_letter_in_guess` fail. [user-provided]
   The second bug: [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   `Hints.possible_answers` in `hints.py`
   Implement `possible_answers()` in class `Hints`. Return every word in `self.game.words` that could still be the answer, as a list sorted alphabetically. A word fits if every `(guess, pattern)` clue in `self.game.history` comes out the same when checked with `self.game.compare(guess, word)`. [user-provided]
3. Optimize — 20 min — AI assisted
   Cut the comparisons
   `possible_answers()` makes too many comparisons (`game.comparisons`). Get it to at most 20,000 comparisons (2 per word) on a 10,000-word list, with hints requested after each of 5 guesses, and return exactly the same hints. [user-provided]

Known files: `rules.py`, `hints.py`. The other 4 of the 6 files: [not found]. Known test: `test_repeated_letter_in_guess`. Other tests: [not found]. Pattern encoding and word length: [not found].

Note on the AI mode: the pasted stage list says "AI assisted" for every stage. In Amazon's format, Educative describes the bug-fix assistant as one that "won't write code for you" (AI guided). So check which format you are in.

Likely approach (inference, not from source):
- Stage 1: the classic repeated-letter bug marks a letter as wrong-spot whenever `guess[i] in answer`, without counting copies. For example, guess `speed` against answer `abide` should mark only one `e`. The fix is two passes: mark exact matches first while counting the unmatched answer letters, then mark wrong-spot letters only while copies remain. The second bug is unknown. Read the failing test output before guessing.
- Stage 2: `sorted(w for w in g.words if all(g.compare(guess, w) == pat for guess, pat in g.history))`.
- Stage 3: cache the surviving candidates between calls and apply each new clue only to the survivors. The cost is N + |S1| + ... + |S4| instead of up to 15 per word. Invalidate the cache if the history shrinks, an earlier clue changes, or the word list changes. Caveat: staying under 2 per word depends on the first clue cutting the list sharply. It is not a hard worst-case bound.
- A runnable sketch is in [word_guessing_game/solution.py](word_guessing_game/solution.py).

---

## Game Leaderboard — easy · 3 stages · 80 min · 8 files

[not found]

Format notes [user-provided]: 3 stages, 20 min each, all AI assisted. "Up to 80 min in all: each stage's time, added up". The stages build on each other in one codebase. (3 × 20 = 60, so the 80-minute total is not explained by the stage times alone. This is left as pasted.)

1. Fix a bug — 20 min — AI assisted
   [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   [not found — open the problem on Educative]
3. Optimize — 20 min — AI assisted
   [not found — open the problem on Educative]

Likely approach (inference, not from source): ranking with tie-breaks (score descending, then time or name). Likely bugs are sort-order or tie-break mistakes, or an off-by-one in top-k or rank. Likely features are top-k, a player's rank, or score updates and history. To optimize, replace a full sort per query with a heap or a sorted container (`bisect` or `SortedList`), keep a score-to-players map, and update incrementally.

---

## URL Shortener — easy · 3 stages · 80 min · 6 files

[not found]

1. Fix a bug — 20 min — AI assisted
   [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   [not found — open the problem on Educative]
3. Optimize — 20 min — AI assisted
   [not found — open the problem on Educative]

Likely approach (inference, not from source): base62 encoding and decoding of a counter; an idempotent shorten (the same long URL returns the same code); collision handling; custom aliases; expiry or TTL; click stats. Likely bugs: a base62 off-by-one or alphabet mismatch, mishandling zero, not checking whether an alias already exists. To optimize, use a reverse dict instead of a linear scan to find existing URLs.

---

## Banking System — medium · 3 stages · 80 min · 9 files

[not found]

1. Fix a bug — 20 min — AI assisted
   [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   [not found — open the problem on Educative]
3. Optimize — 20 min — AI assisted
   [not found — open the problem on Educative]

Likely approach (inference, not from source): accounts with deposit, withdraw and transfer. Likely bugs: no overdraft check, a non-atomic transfer (the debit is applied even when the credit fails), float money (use integer cents or `Decimal`), no same-account check. Possible features: transaction history, scheduled payments, interest, top spenders. To optimize, use indexes or heaps instead of scanning every transaction.

---

## Event Ticketing — medium · 3 stages · 80 min · 9 files

[not found]

1. Fix a bug — 20 min — AI assisted
   [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   [not found — open the problem on Educative]
3. Optimize — 20 min — AI assisted
   [not found — open the problem on Educative]

Likely approach (inference, not from source): seat or ticket reservation with holds, expiry and capacity. Likely bugs: overselling at capacity (`>` vs `>=`), expired holds not released, double booking. A likely feature is a waitlist, or cancellations that promote people from the waitlist. Educative's marketing page mentions a stage called "Build a waitlist" in an example round named "Inventory reservations" (seen in a search snippet only). Whether that round is this problem: [not found]. To optimize, use a heap for hold expiry and per-event counters instead of scans.

---

## Meeting Scheduler — medium · 3 stages · 80 min · 7 files

[not found]

1. Fix a bug — 20 min — AI assisted
   [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   [not found — open the problem on Educative]
3. Optimize — 20 min — AI assisted
   [not found — open the problem on Educative]

Likely approach (inference, not from source): interval overlap checks with half-open `[start, end)` intervals (a typical bug is `<=` vs `<` when meetings touch), room allocation, and finding free slots across attendees. To optimize, use sort plus sweep or a min-heap of end times, and `bisect` on sorted interval lists instead of O(n²) pairwise checks.

---

## LRU Cache — medium · 3 stages · 80 min · 6 files

[not found]

1. Fix a bug — 20 min — AI assisted
   [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   [not found — open the problem on Educative]
3. Optimize — 20 min — AI assisted
   [not found — open the problem on Educative]

Likely approach (inference, not from source): typical bugs are `get` not refreshing recency, evicting the most-recently-used entry instead of the least, `put` on an existing key not updating or reordering it, and the capacity check firing at the wrong moment. Possible features: TTL, peek, delete, hit and miss stats. To optimize, get O(1) operations with a hashmap plus a doubly linked list, or `OrderedDict.move_to_end` and `popitem(last=False)`, instead of `list.remove()` (O(n)). (Non-Educative look-alike problems exist on other prep sites. They are not evidence of what Educative's version contains.)

---

## Letter Tiles — hard · 3 stages · 80 min · 7 files

[not found]

1. Fix a bug — 20 min — AI assisted
   [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   [not found — open the problem on Educative]
3. Optimize — 20 min — AI assisted
   [not found — open the problem on Educative]

Likely approach (inference, not from source): Scrabble-like tiles. Checking whether a word can be formed from a rack is a Counter subset check (duplicate letters are a likely bug, as in Word Guessing Game). Other possibilities: word scoring with letter values and blanks or wildcards, finding the best word, or counting distinct tile sequences with backtracking over counts. To optimize, precompute word Counters or sorted-letter signatures, prune with a trie, and avoid generating permutations.

---

## Warehouse Robot — hard · 3 stages · 80 min · 8 files

[not found]

1. Fix a bug — 20 min — AI assisted
   [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   [not found — open the problem on Educative]
3. Optimize — 20 min — AI assisted
   [not found — open the problem on Educative]

Likely approach (inference, not from source): a grid simulation with commands (move, turn, pick, drop) and bounds and obstacle checks. Likely bugs: an x/y or row/col swap, the wrong turn direction, an off-by-one at the edges, carrying capacity. Likely features: the shortest path to a shelf (BFS), multiple robots and collisions. To optimize, use BFS or A* instead of brute force, cache distances, and look up obstacles in a set.

---

## Car Service Garage — hard · 3 stages · 80 min · 7 files

[not found]

1. Fix a bug — 20 min — AI assisted
   [not found — open the problem on Educative]
2. Build a feature — 20 min — AI assisted
   [not found — open the problem on Educative]
3. Optimize — 20 min — AI assisted
   [not found — open the problem on Educative]

Likely approach (inference, not from source): a job queue across service bays and mechanics, priority or appointment scheduling, and billing. Likely bugs: an inverted priority order, a bay not freed when a job completes, time or duration arithmetic. Likely features: priorities or VIP customers, estimates, invoices. To optimize, use heaps for the next free mechanic and the next job, and dict indexes instead of list scans.
