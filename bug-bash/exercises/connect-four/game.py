from board import Board


class Game:
    """Players take turns dropping pieces; moves can be taken back."""

    def __init__(self, rows=6, cols=7, connect=4, players=("X", "O")):
        self.board = Board(rows, cols, connect)
        self.players = players
        self.turn = 0

    @property
    def current(self):
        return self.players[self.turn % len(self.players)]

    def play(self, col):
        row = self.board.drop(col, self.current)
        self.turn += 1
        return row

    def take_back(self):
        self.board.undo()
        self.turn -= 1

    @property
    def winner(self):
        return self.board.winner

    def is_draw(self):
        return self.winner is None and self.board.is_full()
