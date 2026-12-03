from lines import is_winning_move


class Board:
    """A Connect Four style board of any size. Row 0 is the bottom row;
    pieces drop to the lowest empty row of a column."""

    def __init__(self, rows=6, cols=7, connect=4):
        if connect > max(rows, cols):
            raise ValueError("a line that long can never fit")
        self.rows, self.cols, self.connect = rows, cols, connect
        self.grid = [[None] * cols for _ in range(rows)]
        self.history = []          # (row, col) of every move, in order
        self.winner = None

    def drop(self, col, player):
        if self.winner is not None:
            raise ValueError("the game is already won")
        if not 0 <= col < self.cols:
            raise ValueError(f"no column {col}")
        for row in range(self.rows):
            if self.grid[row][col] is None:
                self.grid[row][col] = player
                self.history.append((row, col))
                if is_winning_move(self.grid, row, col, self.connect):
                    self.winner = player
                return row
        raise ValueError(f"column {col} is full")

    def undo(self):
        """Take back the last move, whatever it was."""
        if not self.history:
            raise ValueError("nothing to take back")
        row, col = self.history.pop()
        self.grid[row][col] = None

    def is_full(self):
        return len(self.history) == self.rows * self.cols
