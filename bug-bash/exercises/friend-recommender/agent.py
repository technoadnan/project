UNITS = [
    unit("SocialGraph.add_user", about="adds a user", match=[r"\badd(s|ing)? a user\b"]),
    unit("SocialGraph.add_friendship", about="makes two users friends", match=[r"\bnew friendships?\b"]),
    unit("SocialGraph.block", about="blocks a user", match=[r"\bblock(s|ing)? a user\b"]),
    unit("SocialGraph.is_blocked", about="says whether there is a block between two users", match=[r"\bblocked users?\b", r"\b(two|2) users\b"]),
    unit("mutual_friends", about="finds the friends that two users share", match=[r"\bfriends in common\b"]),
    unit("candidates", about="finds friends of friends", match=[r"\bfriends of friends\b"]),
    unit("recommend", about="picks the best suggestions", match=[r"\brank(s|ed|ing)?\b", r"\bsuggestions?\b"]),
]

RULES = [
    rule("ties", "recommend", 2,
         say="sorts ties alphabetically",
         naive="reverses the names along with the counts",
         ask="In which order are two people with the same number of mutual friends?",
         match=[r"\balphabetic", r"\bties?\b", r"\ba (to|-) z\b", r"\bsame number of (mutual )?friends\b", r"-len\(",
                r"\b(then|second\w*|and) (by )?(the |their )?names?\b", r"\b(minus|negative|negated?) (the )?(count|number|len)"],
         like=["with equally many mutual friends the names go from A to Z",
               "sort by minus the count and then by name instead of reversing everything"]),
    rule("either_way", "SocialGraph.is_blocked", 1,
         say="checks the block in both directions",
         naive="checks only whom the user has blocked",
         ask="Does a block count in one direction or in both?",
         match=[r"\b(either|both|other|each) (direction|way|side|of them|user)s?\b", r"\b(blocked by|who blocked|has blocked (the user|you|them|her|him|a))\b",
                r"\bor\b.{0,30}\bthey blocked\b", r"or a in self\.blocked"],
         like=["it also counts when the other person did the blocking",
               "look into the block lists of both users"]),
]

FOLLOWUPS = [
    "The graph has a million users, and some of them have 5,000 friends. What gets slow, and what would you store to avoid it?",
    "A block hides two people from each other. Where else in an app would you have to check it, and how do you make sure that nobody forgets to?",
    "The ranking only counts mutual friends. Which suggestion would that get badly wrong?",
]

TRY = """python -c "from graph import SocialGraph; g = SocialGraph(); g.block('cy', 'ana'); print(g.is_blocked('ana', 'cy'))" """
