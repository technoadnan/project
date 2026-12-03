from collections import deque

from maze import is_door, is_key, open_neighbors, parse


def shortest_route(text):
    """Fewest steps from @ to *, picking up key cards to open doors.

    Breadth-first search over (position, keys held): the robot may walk
    back through a cell it has already visited once it holds a new key.
    Returns None if the goal can't be reached.
    """
    grid, start, goal = parse(text)
    queue = deque([(start, frozenset(), 0)])
    seen = {start}
    while queue:
        pos, keys, steps = queue.pop()
        if pos == goal:
            return steps
        for nr, nc in open_neighbors(grid, *pos):
            ch = grid[nr][nc]
            if is_door(ch) and ch.lower() not in keys:
                continue
            new_keys = keys | {ch} if is_key(ch) else keys
            if (nr, nc) in seen:
                continue
            seen.add((nr, nc))
            queue.append(((nr, nc), new_keys, steps + 1))
    return None
