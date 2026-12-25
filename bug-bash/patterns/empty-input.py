name = "Empty input"
idea = "The code works for a normal list, but nobody asked what happens when there is nothing in it."
clues = [
    "It breaks for a new user, an empty cart or on the first day.",
    "`ZeroDivisionError`, or `max() iterable argument is empty`.",
    "`IndexError` for `[0]` or `[-1]`.",
]
test = "Call it with nothing, and then with one single item."
tags = ["edge case", "crash"]
rules = ["payments-api:zero_balance", "url-shortener:stats_zero", "sales-reporting:zero_not_none"]

example = dict(
    file="ratings.py",
    story="`average` returns the average rating, or `None` as long as nobody has rated.",
    code=r'''
def average(ratings):
    """The average rating, or None without any ratings."""
    return sum(ratings) / len(ratings)
''',
    checks=["average([4, 5]) == 4.5", "average([3]) == 3.0", "average([]) == None"],
    look="Two ratings work and one works. Without any, Python stops with `ZeroDivisionError`.",
    suspect=("There is only one division, so its right side must be 0.", "len(ratings)"),
    test=("Try both halves with an empty list.", ["sum([])", "len([])"]),
    fix=[('    return sum(ratings)', '    if not ratings:\n        return None\n    return sum(ratings)')],
    why="An empty list needs its own answer, before the calculation starts.",
)

problems = [
    dict(
        title="Column width", level="easy", file="table.py",
        story="A column is as wide as its longest name, but never narrower than `minimum`. A table can also be empty.",
        code=r'''
def column_width(names, minimum):
    """Wide enough for the longest name, and at least minimum."""
    longest = max(len(name) for name in names)
    return max(longest, minimum)
''',
        checks=['column_width(["Ana", "Grace"], 4) == 5', 'column_width(["Al"], 4) == 4', "column_width([], 4) == 4"],
        hint="What is the largest of no numbers? `max` has an argument for exactly this case.",
        fix=[("max(len(name) for name in names)", "max((len(name) for name in names), default=0)")],
        why="`max` of nothing raises `ValueError`. `default` is what it returns instead.",
    ),
    dict(
        title="Runs of letters", level="medium", file="runs.py",
        story="`runs` shortens a text: every run of the same letter becomes a pair of letter and count.",
        code=r'''
def runs(text):
    """The runs in a text: "aab" gives [("a", 2), ("b", 1)]."""
    result = []
    current, count = text[0], 0
    for letter in text:
        if letter == current:
            count += 1
        else:
            result.append((current, count))
            current, count = letter, 1
    result.append((current, count))
    return result
''',
        checks=['runs("aab") == [("a", 2), ("b", 1)]', 'runs("z") == [("z", 1)]', 'runs("") == []'],
        hint="Which line needs at least one letter, before the loop even starts?",
        fix=[('    result = []\n', '    if not text:\n        return []\n    result = []\n')],
        why="`text[0]` needs a first letter. And without one, the last `append` would report a run that doesn't exist.",
    ),
]
