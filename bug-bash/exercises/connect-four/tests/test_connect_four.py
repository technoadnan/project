import pytest

from board import Board
from game import Game


def play_all(game, columns):
    for col in columns:
        game.play(col)


def test_pieces_stack_up():
    board = Board()
    assert board.drop(3, "X") == 0
    assert board.drop(3, "O") == 1


def test_full_column_and_bad_column():
    board = Board(rows=2, cols=2, connect=2)
    board.drop(0, "X")
    board.drop(0, "O")
    with pytest.raises(ValueError):
        board.drop(0, "X")
    with pytest.raises(ValueError):
        board.drop(5, "X")


def test_horizontal_win():
    game = Game()
    play_all(game, [0, 0, 1, 1, 2, 2, 3])
    assert game.winner == "X"


def test_vertical_win():
    game = Game()
    play_all(game, [4, 5, 4, 5, 4, 5, 4])
    assert game.winner == "X"


def test_middle_piece_completes_line():
    game = Game()
    play_all(game, [0, 0, 1, 1, 3, 3, 2])
    assert game.winner == "X"


def test_diagonal_win():
    game = Game()
    # X climbs up and to the right from column 0 to column 3.
    play_all(game, [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3])
    assert game.winner == "X"


def test_other_diagonal_win():
    game = Game()
    # X climbs up and to the left from column 6 to column 3.
    play_all(game, [6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3])
    winner = game.winner
    assert winner == "X"


def test_line_does_not_wrap_around_the_edge():
    # X fills columns 5 and 6, then 0 and 1, of the bottom row. That's two
    # separate pairs, not a line of four.
    game = Game()
    play_all(game, [5, 5, 6, 6, 0, 0])
    game.play(1)
    winner = game.winner
    assert winner is None


def test_other_sizes():
    game = Game(rows=3, cols=4, connect=3)
    play_all(game, [1, 1, 2, 2, 3])
    assert game.winner == "X"
    with pytest.raises(ValueError):
        Board(rows=3, cols=3, connect=4)


def test_take_back_a_winning_move():
    game = Game()
    play_all(game, [0, 0, 1, 1, 2, 2, 3])
    game.take_back()
    assert game.current == "X"
    assert game.winner is None
    game.play(6)
    assert game.board.grid[0][6] == "X"


def test_draw():
    game = Game(rows=2, cols=2, connect=2, players=("X", "O", "Z", "W"))
    play_all(game, [0, 1, 1, 0])
    assert game.is_draw()
