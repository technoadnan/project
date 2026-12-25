name = "Out of bounds"
idea = "An index leaves the list. Too high is an error, but a negative one quietly reads from the other end."
clues = [
    "Only the cells at the edge of a grid are wrong.",
    "The left neighbour turns out to be the one on the far right.",
    "`IndexError: list index out of range`.",
]
test = "Start in a corner and step outside, in every direction."
tags = ["negative index", "bounds check"]
rules = ["return-approval:unfinished"]

example = dict(
    file="row.py",
    story="`neighbours` returns who sits next to seat `i` in a row.",
    code=r'''
def neighbours(seats, i):
    """Who sits directly to the left and to the right of seat i."""
    found = []
    for j in (i - 1, i + 1):
        if j < len(seats):
            found.append(seats[j])
    return found
''',
    checks=['neighbours(["Ana", "Ben", "Cem"], 1) == ["Ana", "Cem"]', 'neighbours(["Ana", "Ben", "Cem"], 0) == ["Ben"]',
            'neighbours(["Ana", "Ben", "Cem"], 2) == ["Ben"]'],
    look="Ana sits in seat 0. Ben is next to her, but Cem is at the other end of the row.",
    suspect=("For seat 0, `i - 1` is -1. The `if` stops an index that is too high, but not one that is too low.", "if j < len(seats)"),
    test=("Ask a list for index -1. There is no error: Python counts from the end.", ['["Ana", "Ben", "Cem"][-1]']),
    fix=[("if j < len(seats)", "if 0 <= j < len(seats)")],
    why="An index has two ends to check. `0 <= j < len(seats)` covers both.",
)

problems = [
    dict(
        title="Lit neighbours", level="easy", file="image.py",
        story="In a small image, 1 is a lit pixel. `lit_neighbours` counts the lit ones among the pixels around one.",
        code=r'''
def lit_neighbours(image, row, col):
    """How many of the pixels around this one are lit, up to eight."""
    count = 0
    for r in range(row - 1, row + 2):
        for c in range(col - 1, col + 2):
            inside = r < len(image) and c < len(image[0])
            if inside and (r, c) != (row, col):
                count += image[r][c]
    return count
''',
        checks=["image = [[0, 0, 1], [0, 0, 0], [1, 0, 0]]\nlit_neighbours(image, 1, 1) == 2",
                "image = [[0, 0, 1], [0, 0, 0], [1, 0, 0]]\nlit_neighbours(image, 0, 0) == 0",
                "lit_neighbours([[1]], 0, 0) == 0"],
        hint="Which rows and columns does the loop visit for the pixel in row 0, column 0?",
        fix=[("r < len(image) and c < len(image[0])", "0 <= r < len(image) and 0 <= c < len(image[0])")],
        why="Around (0, 0) the loop also visits row -1 and column -1. Those are the last row and the last column.",
    ),
    dict(
        title="The last lines of a log", level="medium", file="log.py",
        story="`last_lines` returns the last `n` lines: all of them if there are fewer, and none for 0.",
        code=r'''
def last_lines(text, n):
    """The last n lines of a log."""
    lines = text.splitlines()
    return lines[-n:]
''',
        checks=['last_lines("a\\nb\\nc", 2) == ["b", "c"]', 'last_lines("a\\nb", 5) == ["a", "b"]', 'last_lines("a\\nb\\nc", 0) == []'],
        hint="What is `-n` when `n` is 0? Compare `lines[-0:]` with `lines[0:]`.",
        fix=[("return lines[-n:]", "return lines[-n:] if n else []")],
        why="There is no “minus zero”: `lines[-0:]` is `lines[0:]`, and that is the whole list.",
    ),
]
