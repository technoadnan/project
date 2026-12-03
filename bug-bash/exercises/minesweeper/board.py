class Board:
    """A rows x cols minefield. Cells are (row, col) tuples."""

    def __init__(self, rows, cols, mines):
        self.rows = rows
        self.cols = cols
        self.mines = set(mines)
        self.revealed = set()
        self.flagged = set()
        self.exploded = False

    def in_bounds(self, row, col):
        return 0 <= row <= self.rows and 0 <= col <= self.cols

    def neighbors(self, row, col):
        """The up-to-eight cells touching (row, col)."""
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                if (dr, dc) != (0, 0) and self.in_bounds(row + dr, col + dc):
                    yield (row + dr, col + dc)

    def adjacent_mines(self, row, col):
        return sum(1 for cell in self.neighbors(row, col) if cell in self.mines)

    def render(self):
        """Text picture of the board, as the player sees it."""
        lines = []
        for r in range(self.rows):
            chars = []
            for c in range(self.cols):
                cell = (r, c)
                if cell in self.flagged:
                    chars.append("F")
                elif cell not in self.revealed:
                    chars.append("#")
                elif cell in self.mines:
                    chars.append("*")
                else:
                    n = self.adjacent_mines(r, c)
                    chars.append(str(n) if n else ".")
            lines.append("".join(chars))
        return "\n".join(lines)
