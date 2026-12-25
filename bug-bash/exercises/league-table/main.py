from results import parse_result
from stats import biggest_win, goals_per_game
from table import League

SEASON = """
Rovers 2-1 City
Town 0-0 United
City 3-0 Town
United 1-2 Rovers
"""


def show(rows):
    print("          games  goals  points")
    for row in rows:
        goals = f"{row['scored']}:{row['conceded']}"
        print(f"{row['team']:10}{row['played']:5}{goals:>7}{row['points']:8}")


if __name__ == "__main__":
    games = [parse_result(line) for line in SEASON.strip().splitlines()]
    league = League(["City", "Rovers", "Town", "United"])
    for game in games:
        league.add(*game)
    show(league.standings())
    home, home_goals, away_goals, away = biggest_win(games)
    print(f"\nGoals per game: {goals_per_game(games)}")
    print(f"Biggest win: {home} {home_goals}-{away_goals} {away}")
