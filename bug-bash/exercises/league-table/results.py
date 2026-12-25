import re


def parse_result(line):
    """Read a line such as "Rovers 2-1 City": home team, its goals, the goals of
    the away team, away team. Raises ValueError if it isn't a result."""
    found = re.fullmatch(r"(.+) (\d+)-(\d+) (.+)", line.strip())
    if not found:
        raise ValueError(f"not a result: {line!r}")
    home, home_goals, away_goals, away = found.groups()
    return home, int(home_goals), int(away_goals), away
