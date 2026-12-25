name = "Sort order"
idea = "The code sorts by the wrong thing, forgets what happens in a tie, or trusts an order that nobody promised."
clues = [
    "Two items with the same points come out in a strange order.",
    "“1.10” comes before “1.9”.",
    "It works with your example, because that was in order already.",
]
test = "Take two equal items, then a list that isn't in order."
tags = ["sort tie-break", "order assumption"]
rules = ["movie-recommendation:ties", "banking-ledger:due_order", "shipping-cost:any_order", "sales-reporting:ties"]

example = dict(
    file="ranking.py",
    story="Players with more points come first. If two have the same points, the names decide, from A to Z.",
    code=r'''
def ranking(players):
    """Most points first, then by name."""
    return sorted(players, key=lambda p: (p[1], p[0]), reverse=True)
''',
    checks=['ranking([("Ana", 5), ("Ben", 9)]) == [("Ben", 9), ("Ana", 5)]',
            'ranking([("Ana", 5), ("Ben", 5)]) == [("Ana", 5), ("Ben", 5)]'],
    look="With different points it's right. With the same points, Ben comes before Ana.",
    suspect=("`reverse=True` turns everything round, also the names.", "reverse=True"),
    test=("Sort only the names, the same way.", ['sorted(["Ana", "Ben"], reverse=True)']),
    fix=[("key=lambda p: (p[1], p[0]), reverse=True)", "key=lambda p: (-p[1], p[0]))")],
    why="The minus turns round only the points. The names stay in their normal order.",
)

problems = [
    dict(
        title="Latest version", level="easy", file="versions.py",
        story="Version numbers have two parts, such as 1.9. After 1.9 comes 1.10.",
        code=r'''
def latest(versions):
    """The highest version number."""
    return max(versions)
''',
        checks=['latest(["1.2", "1.3"]) == "1.3"', 'latest(["1.9", "1.10"]) == "1.10"', 'latest(["2.0", "1.10"]) == "2.0"'],
        hint="These are texts. How does Python compare “1.9” and “1.10”, letter by letter?",
        fix=[("max(versions)", 'max(versions, key=lambda v: [int(n) for n in v.split(".")])')],
        why="For texts, “1” comes before “9”, so “1.10” is the smaller one. As numbers, `[1, 10]` is more than `[1, 9]`.",
    ),
    dict(
        title="Busy times", level="medium", file="busy.py",
        story="`busy` joins meetings that touch or overlap: `(9, 10)` and `(10, 11)` become `(9, 11)`.",
        code=r'''
def busy(meetings):
    """The times when somebody is in a meeting."""
    times = []
    for start, end in meetings:
        if times and start <= times[-1][1]:
            times[-1] = (times[-1][0], max(times[-1][1], end))
        else:
            times.append((start, end))
    return times
''',
        checks=["busy([(9, 10), (10, 11), (13, 14)]) == [(9, 11), (13, 14)]", "busy([(9, 12), (10, 11)]) == [(9, 12)]",
                "busy([(13, 14), (9, 10), (10, 11)]) == [(9, 11), (13, 14)]"],
        hint="The code only compares a meeting with the last one in `times`. When is that enough?",
        fix=[("in meetings:", "in sorted(meetings):")],
        why="Looking at the last one is enough, as long as the meetings come in order. Nobody promised that, so the function has to sort them itself.",
    ),
]
