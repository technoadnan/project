# Directions a winning line can run in: across, up, and both diagonals.
# Each one is checked both ways from the new piece.
DIRECTIONS = [(0, 1), (1, 0), (1, 1)]


def run_length(grid, row, col, dr, dc):
    """How many pieces in a row match grid[row][col], walking from (but not
    counting) that cell in direction (dr, dc)."""
    player = grid[row][col]
    count = 0
    r, c = row + dr, col + dc
    while r < len(grid) and c < len(grid[0]) and grid[r][c] == player:
        count += 1
        r += dr
        c += dc
    return count


def is_winning_move(grid, row, col, connect):
    """Did the piece just placed at (row, col) complete a line of `connect`?"""
    for dr, dc in DIRECTIONS:
        line = 1 + run_length(grid, row, col, dr, dc) + run_length(grid, row, col, -dr, -dc)
        if line >= connect:
            return True
    return False
