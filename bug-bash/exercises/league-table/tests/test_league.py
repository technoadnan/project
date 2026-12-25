import pytest

from results import parse_result
from stats import biggest_win, goals_per_game
from table import League


def play(*lines):
    league = League(["City", "Rovers", "Town", "United"])
    for line in lines:
        league.add(*parse_result(line))
    return league


def row_of(league, team):
    return next(row for row in league.standings() if row["team"] == team)


def test_parse_result():
    assert parse_result("Rovers 2-1 City") == ("Rovers", 2, 1, "City")
    assert parse_result("Stoke-on-Trent 10-0 Red Star") == ("Stoke-on-Trent", 10, 0, "Red Star")
    with pytest.raises(ValueError):
        parse_result("Rovers beat City")


def test_points():
    league = play("Rovers 2-1 City", "Town 0-0 United", "City 1-3 Rovers")
    points = {row["team"]: row["points"] for row in league.standings()}
    assert points == {"Rovers": 6, "Town": 1, "United": 1, "City": 0}


def test_goals_of_the_home_team():
    rovers = row_of(play("Rovers 2-1 City"), "Rovers")
    assert (rovers["scored"], rovers["conceded"]) == (2, 1)


def test_goals_of_the_away_team():
    city = row_of(play("Rovers 2-1 City"), "City")
    assert (city["scored"], city["conceded"]) == (1, 2)


def test_goal_difference_breaks_a_tie():
    league = play("Town 1-0 United", "Rovers 3-0 City")
    assert [row["team"] for row in league.standings()][:2] == ["Rovers", "Town"]


def test_saved_table_stays_the_same():
    league = play("Rovers 2-1 City")
    first_week = league.standings()
    league.add("Rovers", 1, 0, "Town")
    assert first_week[0]["points"] == 3


def test_goals_per_game():
    assert goals_per_game([("Rovers", 2, 1, "City"), ("Town", 0, 0, "United")]) == 1.5


def test_goals_per_game_before_the_season():
    assert goals_per_game([]) == 0


def test_biggest_win():
    games = [("Rovers", 2, 1, "City"), ("Town", 0, 3, "United"), ("City", 4, 1, "Town")]
    assert biggest_win(games) == ("Town", 0, 3, "United")
    assert biggest_win([]) is None
