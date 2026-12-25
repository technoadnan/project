name = "Read only once"
idea = "A generator, a file or a `zip` can be read only once. After that it's empty, and there is no error."
clues = [
    "The second loop over the same data finds nothing.",
    "It works with a list, but not with a file or a generator.",
    "`zip`, `map`, `filter` or round brackets, and the result is used twice.",
]
test = "Pass a generator instead of a list."
tags = ["generator", "iterator"]
rules = ["return-risk:one_pass", "aggregate-transactions:read_once", "image-pipeline:lazy", "stack-trace-processor:lazy"]

example = dict(
    file="shares.py",
    story="`shares` turns votes into percent. The votes can come from a list, a file or a generator.",
    code=r'''
def shares(votes):
    """Every number of votes in percent of the total."""
    total = sum(votes)
    return [100 * n // total for n in votes]
''',
    checks=["shares([1, 3]) == [25, 75]", "shares(n for n in [1, 3]) == [25, 75]"],
    look="With a list it's right. The same numbers from a generator give an empty list, without any error.",
    suspect=("The votes are read twice: first by `sum`, then by the loop.", ["sum(votes)", "for n in votes"]),
    test=("Add up the same generator two times.", ["votes = (n for n in [1, 3])\n(sum(votes), sum(votes))"]),
    fix=[("    total = sum(votes)\n", "    votes = list(votes)\n    total = sum(votes)\n")],
    why="`list(...)` reads everything once and keeps it. If there is too much to keep, do both jobs in one single loop.",
)

problems = [
    dict(
        title="Winner and table", level="easy", file="results.py",
        story="`report` returns the winner and a line of text for every player.",
        code=r'''
def report(names, points):
    """The winner, and one line per player."""
    results = zip(names, points)
    winner = max(results, key=lambda result: result[1])
    return winner[0], [f"{name}: {score}" for name, score in results]
''',
        checks=['report(["Ana", "Ben"], [5, 9])[0] == "Ben"', 'report(["Ana", "Ben"], [5, 9])[1] == ["Ana: 5", "Ben: 9"]'],
        hint="What is left in `results` after `max` has gone through it?",
        fix=[("zip(names, points)", "list(zip(names, points))")],
        why="`zip` isn't a list. It hands out each pair once, and `max` has already taken them all.",
    ),
    dict(
        title="Known words", level="medium", file="words.py",
        story="The dictionary is a file with one word in each line. `known` keeps the words that are in it.",
        code=r'''
def known(words, lines):
    """The words that are in the dictionary."""
    dictionary = (line.strip() for line in lines)
    return [word for word in words if word in dictionary]
''',
        checks=['known(["ant", "bee"], ["ant\\n", "bee\\n"]) == ["ant", "bee"]', 'known(["bee", "ant"], ["ant\\n", "bee\\n"]) == ["bee", "ant"]',
                'known(["cat"], ["ant\\n", "bee\\n"]) == []'],
        hint="How does `in` look for a word in a generator? And where does it go on with the next word?",
        fix=[("(line.strip() for line in lines)", "{line.strip() for line in lines}")],
        why="Every `in` reads on until it finds its word. Whatever it has passed is gone, so “ant” can't be found after “bee”. A set can be asked as often as you like, and it's faster.",
    ),
]
