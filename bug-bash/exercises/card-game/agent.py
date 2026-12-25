UNITS = [
    unit("rank", about="reads the rank of a card", match=[r"\branks?\b", r"\bsuit\b"]),
    unit("value", about="says how many points a card counts", match=[r"\b(value|worth) of (a|the) card", r"\bcard values?\b"]),
    unit("full_deck", about="lists all 52 cards", match=[r"\bdeck\b"]),
    unit("captures", about="finds the groups of cards that add up to fifteen", match=[r"\bcaptur(e|es|ed|ing)\b", r"\bgroups? of\b"]),
    unit("score_capture", about="counts the points of a capture", match=[r"\bsweeps?\b", r"\bbonus\b"]),
    unit("best_move", about="picks the bot's move", match=[r"\bbest move\b", r"\bbot\b"]),
    unit("Game.__init__", about="sets up the table, the hands and the scores",
         match=[r"__init__", r"\bnew games?\b", r"\bdefault (argument|table|value)\b"]),
    unit("Game.play", about="plays a card", match=[r"\bplay(s|ing)? a card\b"]),
]

RULES = [
    rule("two_digits", "rank", 0,
         say="takes everything before the suit as the rank",
         naive="takes only the first character as the rank",
         ask="How long can a rank be: one character or two?",
         match=[r"\b(everything|all|whatever) (before|but|except|up to)\b.{0,20}\b(suit|last)", r"card\[:-1\]",
                r"\b(suit|last (character|letter|char))\b.{0,30}\b(is|off|away|cut|strip|drop|remove|only)", r"one letter for the suit",
                r"\b10\b.{0,40}\b(two|2)\b (characters|digits|letters|chars)", r"\btwo[- ](digit|character|letter)s?\b"],
         like=["the rank can have two characters, like in 10H, only the last character is the suit",
               "cut off the suit and use the rest of the card as its rank"]),
    rule("whole_table", "captures", 1,
         say="tries groups of every size, up to the whole table",
         naive="tries every group except the whole table",
         ask="How big can a group be: up to the whole table?",
         match=[r"whole table", r"\ball (of )?the (table )?cards (on|of) the table", r"\b(every|all|any) cards? (that (is|are) )?on the table",
                r"len\(table\) ?\+ ?1", r"\bgroups? (of|with) (every|any|all) sizes?"],
         like=["a group can also be all cards that are on the table",
               "captures has to try the group with every table card in it, too"]),
    rule("own_table", "Game.__init__", 4,
         say="gives every game a table of its own",
         naive="shares one default table between all games",
         ask="Do two games share a table, or does each one get its own?",
         match=[r"\b(its|their|a|his) (own|new|fresh|separate|empty) (table|list)", r"\b(share|shared|sharing|shares)\b.{0,40}\b(table|list|default)",
                r"mutable default", r"table ?= ?None", r"\b(copy|copies)\b.{0,20}\btable"],
         like=["every game needs a list of its own for the table, not one that all games share",
               "a second game must not see cards of the first one on its table"]),
]

FOLLOWUPS = [
    "`captures` tries every group of table cards. How does its running time grow with the table, and when would that matter?",
    "A card is a string here. What would get easier with a small class for it, and what would get harder?",
    "Which of these bugs would a linter have found, and which of them only a test?",
]

TRY = """python -c "from moves import captures; print(captures('5S', ['10H', '9C']))" """
