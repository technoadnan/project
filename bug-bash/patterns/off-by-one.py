name = "Off-by-one"
idea = "A loop or a slice stops one item too early, or goes one too far."
clues = [
    "The first or the last item is missing.",
    "A count is exactly 1 too high or too low.",
    "`IndexError` at the very end of a loop.",
]
test = "Write down the first and the last index that the loop really visits."
tags = ["off-by-one"]
rules = ["shipping-cost:no_overlaps", "issue-service:true_end", "return-approval:line_numbers"]

example = dict(
    file="countdown.py",
    story="`countdown` returns the numbers from `start` down to 1.",
    code=r'''
def countdown(start):
    """The numbers from start down to 1."""
    return list(range(start, 1, -1))
''',
    checks=["countdown(3) == [3, 2, 1]", "countdown(1) == [1]", "countdown(0) == []"],
    look="`countdown(3)` gives `[3, 2]`. Only one number is missing, and it's the last one.",
    suspect=("3 and 2 are right, so the start is fine. Look at the place where the counting ends.", "range(start, 1, -1)"),
    test=("Let `range` show its numbers. Its end, the 1, isn't one of them.", ["list(range(3, 1, -1))"]),
    fix=[("range(start, 1, -1)", "range(start, 0, -1)")],
    why="`range` stops before its end, also when it counts down. To include 1, the end has to be 0.",
)

problems = [
    dict(
        title="Seat labels", level="easy", file="seats.py",
        story="A cinema numbers its seats from 1. `seat_labels(\"C\", 3)` returns the labels of a row with 3 seats.",
        code=r'''
def seat_labels(row, seats):
    """The labels of a row, such as C1, C2, C3."""
    labels = []
    for number in range(seats):
        labels.append(f"{row}{number}")
    return labels
''',
        checks=['seat_labels("C", 3) == ["C1", "C2", "C3"]', 'seat_labels("A", 1) == ["A1"]', 'seat_labels("B", 0) == []'],
        hint="Which number does `range(3)` start with, and which one does it end with?",
        fix=[("range(seats)", "range(1, seats + 1)")],
        why="`range(3)` is 0, 1, 2. The seats are 1, 2, 3, so both ends have to move by one.",
    ),
    dict(
        title="Best days in a row", level="medium", file="sales.py",
        story="`best_stretch` finds the highest total of `days` days in a row. There are always at least `days` numbers.",
        code=r'''
def best_stretch(sales, days):
    """The highest total of `days` days in a row."""
    best = None
    for start in range(len(sales) - days):
        total = sum(sales[start:start + days])
        if best is None or total > best:
            best = total
    return best
''',
        checks=["best_stretch([5, 5, 1], 2) == 10", "best_stretch([1, 2, 9], 2) == 11", "best_stretch([4, 4], 2) == 8"],
        hint="Take 3 numbers and stretches of 2. How many places are there to start? How many does the loop try?",
        fix=[("range(len(sales) - days)", "range(len(sales) - days + 1)")],
        why="With 3 numbers there are 2 stretches of 2, so there is always one more start than the subtraction says. "
            "Without the `+ 1` the last stretch is never looked at.",
    ),
]
