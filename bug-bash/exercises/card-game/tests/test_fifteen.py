import pytest

from cards import full_deck, value
from game import Game
from moves import best_move, captures, score_capture


def test_card_values():
    assert value("AS") == 1
    assert value("7H") == 7
    assert value("KD") == 10
    assert len(set(full_deck())) == 52


def test_ten_counts_as_ten():
    found = captures("5S", ["10H", "9C"])
    assert value("10H") == 10
    assert found == [("10H",)]


def test_capture_groups():
    found = captures("8S", ["3H", "4D", "7C", "2S"])
    assert ("7C",) in found
    assert ("3H", "4D") in found


def test_score_capture():
    assert score_capture(("3H", "4D"), ["3H", "4D", "9C"]) == 3


def test_sweep_captures_whole_table():
    card, group = best_move(["5C"], ["7H", "3D"])
    assert card == "5C"
    assert group == ("7H", "3D")


def test_best_move_prefers_more_points():
    # KD can take two cards at best; 8S can take three.
    card, group = best_move(["KD", "8S"], ["2H", "3C", "2D", "5S"])
    assert (card, group) == ("8S", ("2H", "3C", "2D"))


def test_tie_plays_lower_card():
    # Both moves take one card and score 2.
    card, group = best_move(["KD", "6S"], ["5H", "9C", "AS"])
    assert (card, group) == ("6S", ("9C",))


def test_no_capture_plays_lowest_card():
    card, group = best_move(["KD", "2S", "QH"], ["KC"])
    assert (card, group) == ("2S", ())


def test_bad_capture_is_rejected():
    game = Game({"a": ["9S"]}, ["4H", "3C"])
    with pytest.raises(ValueError):
        game.play("a", "9S", ("4H",))


def test_capture_updates_table_and_score():
    game = Game({"a": ["8S"]}, ["3H", "4D", "9C"])
    game.play("a", "8S", ("3H", "4D"))
    assert game.table == ["9C"]
    assert game.scores["a"] == 3


def test_new_games_start_with_empty_table():
    first = Game({"a": ["2S"], "b": ["3S"]})
    first.play("a", "2S")
    second = Game({"a": ["4S"], "b": ["5S"]})
    assert second.table == []
