"""Warehouse floor plans.

    #   wall or shelving
    .   open floor
    @   the robot's dock (start)
    *   the pick-up point (goal)
    a-z a key card
    A-Z a door, opened by the key card with the same letter
"""

WALL = "#"
START = "@"
GOAL = "*"


def parse(text):
    """Return (grid, start, goal). grid is a list of strings."""
    grid = [line for line in text.strip("\n").splitlines()]
    start = goal = None
    for r, row in enumerate(grid):
        for c, ch in enumerate(row):
            if ch == START:
                start = (r, c)
            elif ch == GOAL:
                goal = (r, c)
    if start is None or goal is None:
        raise ValueError("a maze needs one @ and one *")
    return grid, start, goal


def is_door(ch):
    return "A" <= ch <= "Z"


def is_key(ch):
    return "a" <= ch <= "z"


def open_neighbors(grid, r, c):
    """Cells up, down, left and right that aren't walls."""
    for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        nr, nc = r + dr, c + dc
        if 0 <= nr < len(grid) and 0 <= nc < len(grid[0]) and grid[nr][nc] != WALL:
            yield nr, nc
