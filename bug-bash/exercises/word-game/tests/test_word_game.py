import pytest

from game import Game
from rules import is_plain_word, score_guess
from words import load_words

WORDS = ["apple", "crane", "sells", "steal", "plant", "eerie", "tears", "rates", "slate", "least"]


def test_plain_words():
    assert is_plain_word("crane")
    assert not is_plain_word("cran")
    assert not is_plain_word("cr4ne")
    assert not is_plain_word("crâne")


def test_load_words_cleans_and_sorts():
    words = load_words("Plant\n  apple \napple\nno\nhello world\nCRANE\n")
    assert words == ["apple", "crane", "plant"]


def test_exact_match_is_all_green():
    marks = score_guess("crane", "crane")
    assert marks == ["green"] * 5


def test_letters_in_wrong_spot_are_yellow():
    marks = score_guess("steal", "least")
    assert marks == ["yellow", "yellow", "yellow", "yellow", "yellow"]


def test_missing_letters_are_gray():
    marks = score_guess("crane", "split")
    assert marks == ["gray", "gray", "gray", "gray", "gray"]


def test_repeated_letter_in_guess():
    # "steal" has one L. The second L in "sells" must stay gray.
    marks = score_guess("steal", "sells")
    assert marks == ["green", "yellow", "yellow", "gray", "gray"]


def test_unknown_word_is_rejected():
    game = Game("crane", WORDS)
    with pytest.raises(ValueError):
        game.guess("zzzzz")
    assert game.guesses == []


def test_win_ends_the_game():
    game = Game("crane", WORDS)
    game.guess("apple")
    game.guess(" CRANE ")
    assert game.won()
    assert game.is_over()


def test_game_ends_after_six_guesses():
    game = Game("crane", WORDS)
    for word in ["apple", "sells", "steal", "plant", "eerie", "tears"]:
        game.guess(word)
    assert game.guesses_left() == 0
    assert game.is_over()
    with pytest.raises(ValueError):
        game.guess("rates")
