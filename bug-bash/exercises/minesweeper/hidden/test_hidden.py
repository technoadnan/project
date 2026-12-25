from board import Board
from game import reveal, toggle_flag


def test_last_row():
    """A corner has three neighbours, an edge five and the middle eight"""
    board = Board(4, 3, [])
    assert [len(list(board.neighbors(*cell))) for cell in ((3, 2), (3, 1), (0, 2), (2, 1))] == [3, 5, 3, 8]


def test_flags_stay():
    """A whole row of flags stays closed"""
    board = Board(3, 3, [])
    for row in range(3):
        toggle_flag(board, row, 1)
    reveal(board, 0, 0)
    assert not board.revealed & {(row, 1) for row in range(3)}
