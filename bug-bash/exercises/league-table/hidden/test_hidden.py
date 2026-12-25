from stats import goals_per_game
from table import League


def test_both_sides():
    """What one team scores, the other one concedes"""
    league = League(["a", "b", "c"])
    for game in (("a", 4, 1, "b"), ("b", 2, 2, "c"), ("c", 0, 3, "a"), ("b", 5, 0, "a")):
        league.add(*game)
    goals = {row["team"]: (row["scored"], row["conceded"]) for row in league.standings()}
    assert goals == {"a": (7, 6), "b": (8, 6), "c": (2, 5)}


def test_own_table():
    """The table belongs to whoever asked for it, and they can change it"""
    league = League(["a", "b"])
    league.add("a", 1, 0, "b")
    league.standings()[0]["points"] = 99
    assert [row["points"] for row in league.standings()] == [3, 0]


def test_no_games():
    """No games, games without goals, and three games"""
    assert goals_per_game([]) == 0
    assert goals_per_game([("a", 0, 0, "b")]) == 0
    assert goals_per_game([("a", 1, 0, "b"), ("b", 0, 1, "a"), ("a", 2, 0, "b")]) == 1.3
