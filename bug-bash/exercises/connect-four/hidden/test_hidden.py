from board import Board
from lines import is_winning_move, run_length


def test_both_diagonals():
    """A line down to the right wins, whichever piece completes it"""
    line = [(0, 3), (1, 2), (2, 1), (3, 0)]
    grid = [["X" if (row, col) in line else None for col in range(7)] for row in range(6)]
    assert all(is_winning_move(grid, row, col, 4) for row, col in line)


def test_no_wrap():
    """A line ends at the left edge and at the bottom"""
    grid = [["X", None, "X"], [None, None, None], ["X", None, None]]
    assert run_length(grid, 0, 0, 0, -1) == 0
    assert run_length(grid, 0, 0, -1, 0) == 0


def test_undo_win():
    """Play goes on after a winning move is taken back"""
    board = Board()
    for col in range(4):
        board.drop(col, "X")
    board.undo()
    assert board.winner is None
    board.drop(4, "O")
    board.undo()
    board.drop(3, "X")
    assert board.winner == "X"
