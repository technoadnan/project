UNITS = [
    unit("parse_result", about="reads a result from a line of text", match=[r"\bread(s|ing)? (a |the )?(line|result)s?\b"]),
    unit("League.add", about="counts a game for both teams", match=[r"\bcount(s|ing)? (a |the )?(game|result|goal)s?\b", r"\b(away|home|visiting) team\b", r"\bguests?\b"]),
    unit("League.standings", about="returns the sorted table", match=[r"\b(league |saved |sorted )?tables?\b", r"\brows?\b"]),
    unit("goals_per_game", about="works out how many goals a game has on average", match=[r"\bgoals (per|a) game\b", r"\baverage\b"]),
    unit("biggest_win", about="finds the game with the largest difference", match=[r"\bbiggest win\b"]),
]

RULES = [
    rule("both_sides", "League.add", 1,
         say="counts the home goals against the guests",
         naive="counts the guests' own goals against them",
         ask="Which goals do the guests concede: their own, or those of the home team?",
         match=[r"\b(guests?|away|visit\w+)\b.{0,60}\b(home_goals|home goals|(goals|score) of the (home|host)\w*)\b", r"\bhome[_ ]goals\b.{0,40}\b(guests?|away|visit\w+|conced\w+)\b",
                r"\bconced\w+\b.{0,50}\b(home|hosts?|other|opponent)\b", r"\b(home|hosts?|other|opponent)\w*\b.{0,30}\b(score[sd]?|scoring|goals)\b.{0,50}\b(conced\w+|against|let in|lets in)\b",
                r"\bone (team |of them )?scores\b.{0,30}\bother\b"],
         like=["the guests let in as many goals as the home team shoots",
               "for the away team, conceded has to go up by home_goals"]),
    rule("own_table", "League.standings", 3,
         say="copies every row",
         naive="returns the league's own rows",
         ask="Can the caller keep a table while more games are added?",
         match=[r"\bcop(y|ies|ied)\b", r"\bdict\(row\)", r"\b(stays?|remains?) (as it (is|was)|the same|unchanged)\b", r"\bnew dicts?\b", r"\b(own|fresh|separate|independent) (rows?|dicts?|table)\b",
                r"\b(later|new|more) (games?|results?)\b.{0,40}\b(not|n't|never|without)\b", r"\b(not|n't|never)\b.{0,30}\b(affect|chang|touch)\w*\b.{0,40}\b(saved|old|returned|league|earlier)\b"],
         like=["give back a copy of each row, so a saved table doesn't change any more",
               "a table that somebody has saved must not change when the next game is played"]),
    rule("no_games", "goals_per_game", 4,
         say="returns 0 if there are no games",
         naive="divides by the number of games, whatever it is",
         ask="What should come out before the first game?",
         match=[r"\b(no|without( any| a)?|zero|0) games?\b", r"\bempty\b", r"\b(nobody|no one|nothing) (has |was |have )?(been )?(played|yet)\b", r"\bnot games\b", r"\bbefore the (first game|season)\b",
                r"\b(division|divid\w+) by (zero|0)\b", r"\blen\(games\) ?(==|is) ?0\b"],
         like=["when the list is empty the answer is 0",
               "as long as nobody has played, there are 0 goals per game"]),
]

FOLLOWUPS = [
    "Some leagues let the game between two tied teams decide. What does `standings` need to know for that, and where would you keep it?",
    "`standings` copies and sorts every row, each time somebody opens the page. When would that matter, and what would you do about it?",
    "A result was entered wrongly and has to be corrected. How would you take a game back out of the table?",
]

TRY = """python -c "from stats import goals_per_game; print(goals_per_game([]))" """
