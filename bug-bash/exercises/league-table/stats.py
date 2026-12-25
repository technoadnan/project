def goals_per_game(games):
    """How many goals a game has on average, with one decimal."""
    goals = sum(home_goals + away_goals for _, home_goals, away_goals, _ in games)
    return round(goals / len(games), 1)


def biggest_win(games):
    """The game with the largest difference, and the first one of several."""
    return max(games, key=lambda game: abs(game[1] - game[2]), default=None)
