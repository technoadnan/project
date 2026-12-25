WIN, DRAW = 3, 1


class League:
    """The teams of a league, with their games, goals and points."""

    def __init__(self, teams):
        self.rows = {team: {"team": team, "played": 0, "scored": 0, "conceded": 0, "points": 0} for team in teams}

    def add(self, home, home_goals, away_goals, away):
        """Count a game for both teams."""
        host, guest = self.rows[home], self.rows[away]
        host["played"] += 1
        host["scored"] += home_goals
        host["conceded"] += away_goals
        guest["played"] += 1
        guest["scored"] += away_goals
        guest["conceded"] += away_goals
        if home_goals > away_goals:
            host["points"] += WIN
        elif home_goals < away_goals:
            guest["points"] += WIN
        else:
            host["points"] += DRAW
            guest["points"] += DRAW

    def standings(self):
        """The table as it is now, with the best team first."""
        rows = self.rows.values()
        return sorted(rows, key=lambda row: (-row["points"], row["conceded"] - row["scored"], -row["scored"], row["team"]))
