UNITS = [
    unit("run_length", about="counts the matching pieces in one direction", match=[r"\bcount(s|ing)? (the )?(matching )?pieces\b", r"\bpieces in (one|a) direction\b"]),
    unit("is_winning_move", about="says whether the newest piece completes a line", match=[r"\bwinning (move|line)s?\b", r"\bdirections?\b", r"\bdiagonals?\b"]),
    unit("Board.__init__", about="sets up an empty board", match=[r"__init__", r"\bempty board\b"]),
    unit("Board.drop", about="drops a piece into a column", match=[r"\bdrop(s|ping)? (a|the) piece\b", r"\bfull column\b"]),
    unit("Board.undo", about="takes back the last move", match=[r"\bt(ak(e|es|ing)|ook) (it |a move |the (last )?move )?back\b", r"\bundo(es|ne|ing)\b"]),
    unit("Board.is_full", about="says whether the board is full", match=[r"\bboard is full\b"]),
    unit("Game.current", about="says whose turn it is", match=[r"\bwhose turn\b"]),
    unit("Game.play", about="plays a move for the player whose turn it is", match=[r"\bplay(s|ing)? a move\b"]),
    unit("Game.take_back", about="takes back a move and the turn", match=[r"\bturn back\b"]),
    unit("Game.winner", about="says who has won", match=[r"\bwho (has )?won\b"]),
    unit("Game.is_draw", about="says whether the game is a draw", match=[r"\ba draw\b"]),
]

RULES = [
    rule("both_diagonals", "is_winning_move", 0,
         say="checks both diagonals",
         naive="checks only the diagonal up to the right",
         ask="Which directions can a winning line run in?",
         match=[r"\b(both|either|two|other|second|missing) diagonals?", r"\(1, ?-1\)|\(-1, ?1\)", r"\bdiagonal.{0,40}\b(left|down)\b", r"\b(up|down)\b.{0,20}\bleft\b"],
         like=["a line can also go up and to the left, so that diagonal has to be checked as well",
               "add the missing diagonal to the directions"]),
    rule("no_wrap", "run_length", 1,
         say="stops at all four edges",
         naive="stops only at the top and right edges",
         ask="What happens when a line reaches the left edge or the bottom?",
         match=[r"\bwrap", r"\b(all|every|each) (four |4 )?(edge|side)s?\b", r"\bnegative (index|row|col|number)", r"\b0 ?<= ?[rc]\b", r"\b[rc] ?>= ?0",
                r"\b(below|under|less than) (zero|0)\b", r"\b(left|bottom) (edge|side|border)", r"\b(other|opposite) (side|end|edge)\b"],
         like=["a row or column below 0 is outside the board, so stop counting there",
               "don't go on at the other side of the board when you get to its edge"]),
    rule("undo_win", "Board.undo", 3,
         say="takes back the win as well",
         naive="clears the cell and the history, but keeps the winner",
         ask="What has to be put back besides the cell?",
         match=[r"\bwinner?\b.{0,40}\b(none|reset|clear|back|undo|gone|forget|remove|again)", r"self\.winner ?= ?None",
                r"\b(reset|clear|undo|undoes|forget|remove|take back|takes back)\w*.{0,60}\b(winner|win)\b"],
         like=["after the winning move is taken back nobody has won any more",
               "set the winner back to None when a move is undone"]),
]

FOLLOWUPS = [
    "The board only checks lines through the newest piece. Why is that enough?",
    "How would you write `undo` so that a new field of the board can't be forgotten again?",
    "What has to change for a board on which lines do wrap around the left and right edge?",
]

TRY = """python -c "from board import Board; b = Board(); [b.drop(c, 'X') for c in (5, 6, 1, 0)]; print(b.winner)" """
