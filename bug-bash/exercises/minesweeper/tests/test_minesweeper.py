from board import Board
from game import has_won, reveal, toggle_flag


def test_counts_adjacent_mines():
    board = Board(3, 3, [(0, 0), (2, 2)])
    assert board.adjacent_mines(1, 1) == 2
    assert board.adjacent_mines(0, 1) == 1
    assert board.adjacent_mines(0, 2) == 0


def test_revealing_a_number_opens_one_cell():
    board = Board(3, 3, [(0, 0)])
    reveal(board, 0, 1)
    assert board.revealed == {(0, 1)}


def test_revealing_a_mine_explodes():
    board = Board(3, 3, [(1, 1)])
    reveal(board, 1, 1)
    assert board.exploded
    assert not has_won(board)


def test_flagged_cell_cannot_be_revealed():
    board = Board(3, 3, [(1, 1)])
    toggle_flag(board, 1, 1)
    reveal(board, 1, 1)
    assert not board.exploded
    toggle_flag(board, 1, 1)
    assert board.flagged == set()


def test_flood_fill_stays_on_board():
    board = Board(2, 3, [])
    reveal(board, 0, 0)
    expected = {(r, c) for r in range(2) for c in range(3)}
    assert board.revealed == expected
    assert has_won(board)


def test_flood_does_not_open_flagged_cells():
    # A 1 x 5 strip with a mine at the right end:  . . . 1 *
    board = Board(1, 5, [(0, 4)])
    toggle_flag(board, 0, 1)
    reveal(board, 0, 0)
    assert (0, 1) not in board.revealed
    assert board.flagged == {(0, 1)}
