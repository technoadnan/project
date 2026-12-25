from game import Game
from rules import score_guess


def test_used_up():
    """A letter is coloured only as often as the secret has it"""
    assert score_guess("apple", "puppy") == ["yellow", "gray", "green", "gray", "gray"]
    assert score_guess("eerie", "geese") == ["gray", "green", "yellow", "gray", "green"]


def test_six_guesses():
    """The last guess ends the game, also in a shorter one"""
    game = Game("crane", ["crane", "apple"], max_guesses=2)
    game.guess("apple")
    assert not game.is_over()
    game.guess("apple")
    assert game.is_over() and not game.won()
