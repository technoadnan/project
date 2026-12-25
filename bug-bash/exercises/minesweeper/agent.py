UNITS = [
    unit("Board.in_bounds", about="says whether a cell is on the board", match=[r"\bbounds\b", r"\bedges? of the (board|field)\b"]),
    unit("Board.neighbors", about="lists the cells around a cell", match=[r"\bneighbou?rs of\b", r"\bcells around\b"]),
    unit("Board.adjacent_mines", about="counts the mines around a cell", match=[r"\bmines around\b", r"\bcounts? (the )?mines\b"]),
    unit("Board.render", about="draws the board", match=[r"\bdraws? the board\b"]),
    unit("toggle_flag", about="puts a flag on a cell or takes it off", match=[r"\b(set|put|remove)s? (a|the) flag\b"]),
    unit("reveal", about="opens a cell", match=[r"\bopen(s|ing)? (a|the) cell\b", r"\bflood\b", r"\bspread(s|ing)?\b"]),
    unit("has_won", about="says whether the game is won", match=[r"\bwin check\b", r"\b(game is|has) won\b"]),
]

RULES = [
    rule("last_row", "Board.in_bounds", 0,
         say="accepts only rows and columns below the size of the board",
         naive="accepts one row and one column too many",
         ask="What is the last row of a board with 8 rows?",
         match=[r"\bon the board\b", r"\b(outside|off|past|beyond|over) the (board|edge|field)\b",
                r"\b(below|less than|smaller than|under)\b.{0,30}\b(rows|cols|columns|size)\b", r"< ?self\.(rows|cols)",
                r"\b(rows|cols|columns) ?- ?1\b", r"\bstrict\w* (less|smaller)\b"],
         like=["rows go from 0 to rows - 1, so the number of rows itself is outside",
               "a cell in row 8 doesn't exist when there are 8 rows, and the same goes for columns"]),
    rule("flags_stay", "reveal", 3,
         say="skips flagged cells while it spreads",
         naive="checks the flag only on the cell that was clicked",
         ask="What should happen to a flagged cell when an empty area reaches it?",
         match=[r"\bflag\w*\b.{0,60}\b(spread\w*|skip\w*|closed|never|not|n't|stay\w*|leave|alone|open\w*)\b",
                r"\b(spread\w*|skip\w*|never|not|n't|leave|open\w*)\b.{0,60}\bflag"],
         like=["a cell with a flag stays closed when the empty area gets to it",
               "also look at the flags inside the loop, not only for the first cell"]),
]

FOLLOWUPS = [
    "`reveal` uses a list as a stack instead of calling itself. When would the version that calls itself fail?",
    "In the real game the first click never hits a mine. Where would you build that in?",
    "What should happen when somebody opens a number that already has enough flags around it?",
]

TRY = """python -c "from board import Board; print(sorted(Board(3, 3, []).neighbors(2, 2)))" """
