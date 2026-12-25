from cards import RANKS, rank, value
from game import Game
from moves import captures


def test_two_digits():
    """Every ten is worth ten, and no rank loses a character"""
    assert [rank(card) for card in ("10S", "10D", "9C", "KH")] == ["10", "10", "9", "K"]
    assert sum(value(r + "S") for r in RANKS) == 85


def test_whole_table():
    """The whole table can be one group, whatever its size"""
    assert captures("KS", ["5H"]) == [("5H",)]
    assert ("AS", "2D", "3C") in captures("9H", ["AS", "2D", "3C"])


def test_own_table():
    """A card played in one game never lies on the table of another"""
    one, two = Game({"a": ["2S"]}), Game({"b": ["3S"]})
    one.play("a", "2S")
    assert (one.table, two.table) == (["2S"], [])
