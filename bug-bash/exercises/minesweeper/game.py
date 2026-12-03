def toggle_flag(board, row, col):
    """Flag a hidden cell, or remove its flag. Revealed cells can't be flagged."""
    cell = (row, col)
    if cell in board.revealed:
        return
    if cell in board.flagged:
        board.flagged.remove(cell)
    else:
        board.flagged.add(cell)


def reveal(board, row, col):
    """Open a cell.

    * Flagged and already-open cells are left alone.
    * Opening a mine ends the game.
    * Opening a cell with no neighbouring mines also opens all of its
      neighbours, spreading across the empty area. Flagged cells are never
      opened by this spreading.
    """
    start = (row, col)
    if start in board.flagged or start in board.revealed:
        return
    if start in board.mines:
        board.exploded = True
        board.revealed.add(start)
        return

    stack = [start]
    while stack:
        cell = stack.pop()
        if cell in board.revealed:
            continue
        board.revealed.add(cell)
        if board.adjacent_mines(*cell) == 0:
            stack.extend(board.neighbors(*cell))


def has_won(board):
    """Won when every safe cell is open and no mine went off."""
    safe_cells = board.rows * board.cols - len(board.mines)
    return not board.exploded and len(board.revealed) == safe_cells
