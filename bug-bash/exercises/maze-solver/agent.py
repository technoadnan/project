UNITS = [
    unit("parse", about="reads a floor plan", match=[r"\breads? (a|the) floor plans?\b"]),
    unit("is_door", about="recognises a door", match=[r"\bis a door\b"]),
    unit("is_key", about="recognises a key card", match=[r"\bis a key( card)?\b"]),
    unit("open_neighbors", about="lists the open cells next to a cell", match=[r"\bneighbou?r(s|ing)?\b", r"\bnext cells?\b"]),
    unit("shortest_route", about="searches for the shortest route", match=[r"\bsolver\b", r"\bsearch(es)?\b", r"\bqueue\b"]),
]

RULES = [
    rule("breadth_first", "shortest_route", 4,
         say="takes the oldest entry from the queue first",
         naive="takes the newest entry from the queue first",
         ask="Which entry does the search take next: the oldest or the newest?",
         match=[r"\bbreadth", r"\bbfs\b", r"\bpopleft\b", r"\bshortest (route|path|way)\b", r"\bfewest steps\b",
                r"\b(oldest|first|front|left)\b.{0,30}\bqueue", r"\bqueue\b.{0,40}\b(front|left|first|oldest)\b", r"\bfirst in,? first out\b|\bfifo\b",
                r"\b(one|1) steps? away\b", r"\b(nearest|closest) (cells?|first)\b", r"\blevel by level\b"],
         like=["look at all cells one step away before those two steps away",
               "the queue has to work first in, first out, now it is a stack"]),
    rule("with_keys", "shortest_route", 2,
         say="remembers cells together with the keys held",
         naive="remembers only the cells",
         ask="Can the robot walk through a cell a second time when it has a new key?",
         match=[r"\b(cell|position|place|state|visited|seen)\w*\b.{0,50}\bkeys?\b", r"\bkeys?\b.{0,50}\b(cell|position|state|visited|seen|again|back)",
                r"\b(walk|go|come)\w* back\b", r"\bvisit\w* .{0,30}\b(again|twice|new key)"],
         like=["the same cell with another key in hand is a new situation, so seen needs position and keys",
               "after picking up a key it has to be allowed to return over visited cells"]),
    rule("ragged", "open_neighbors", 3,
         say="checks the width of the row it steps into",
         naive="checks every row against the width of the first one",
         ask="Are all rows of a floor plan equally long?",
         match=[r"\b(rows?|lines?)\b.{0,50}\b(different|own|other|not the same|same|unequal|varying)\b.{0,12}\b(lengths?|widths?|long|wide)\b",
                r"\b(different|own) (lengths?|widths?)\b", r"len\(grid\[nr\]\)", r"\b(width|length) of (the|that|each|its|this) (row|line)\b",
                r"\bnot padded\b|\bragged\b", r"\brows?\b.{0,30}\b(shorter|longer)\b", r"\b(shorter|longer) rows?\b"],
         like=["a row can be shorter or longer than the first one, so look at the row the robot goes to",
               "use the length of row nr for the column check"]),
]

FOLLOWUPS = [
    "Why does a breadth-first search find the shortest route, and which change to the maze would break that?",
    "How many situations can the search visit at most on a floor with 26 keys? What does that mean for a big warehouse?",
    "The robot should also tell the way it takes, not only the number of steps. What would you store?",
]

TRY = """python -c "from solver import shortest_route; print(shortest_route('a.@A.*'))" """
