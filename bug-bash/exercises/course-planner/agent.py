IMPORTS = ["import pytest"]

UNITS = [
    unit("parse_catalog", about="reads the catalog file", match=[r"\bcatalog (file|lines?)\b", r"\breads? (the|a) (file|line)\b"]),
    unit("check_catalog", about="rejects unknown prerequisites and cycles", match=[r"\bcycles?\b", r"\bunknown (course|prerequisite)s?\b"]),
    unit("plan", about="splits the courses into terms", match=[r"\bplanner\b", r"\bfill(s|ing)? (a|the|each) term\b", r"\bterm by term\b"]),
]

RULES = [
    rule("earlier_term", "plan", 2,
         say="counts a course as passed only when its term is complete",
         naive="counts a course as passed as soon as it joins the term",
         ask="When does a course count as passed: right away, or when its term is over?",
         match=[r"\bearlier term", r"\b(previous|before|last) terms?\b", r"\b(not|never|n't)\b.{0,40}\bsame term", r"passed\.update",
                r"\b(after|when|once) the (term|loop)\b.{0,30}\b(complete|full|done|finished|over|ends|closed)", r"\b(whole|full|complete) term\b"],
         like=["a prerequisite has to be passed in a term before this one",
               "add the courses to passed when the term is finished, not while it is being filled"]),
    rule("full_term", "plan", 3,
         say="fills a term up to exactly `max_credits`",
         naive="stops just below `max_credits`",
         ask="Can a term have exactly `max_credits`, or must it stay below?",
         match=[r"\bat most\b", r"\b(exactly|reach\w*|equal\w*|including|inclusive|up to)\b.{0,40}\b(max_credits|limit|maximum|max|allowed)",
                r"\b(only|skip)\b.{0,30}\b(over|above|more than|exceed)", r"> ?max_credits",
                r"\b(limit|max_credits|maximum)\b.{0,30}\b(inclusive|included|allowed|ok|okay|fine|itself)\b",
                r"\bfits?\b.{0,40}\b(limit|max\w*)\b", r"\b(limit|max\w*)\b.{0,40}\b(still )?fits?\b"],
         like=["a term may be filled to the limit, skip a course only when it would go over it",
               "6 credits fit into a term with a maximum of 6"]),
    rule("spaces", "parse_catalog", 0,
         say="strips the spaces around every prerequisite",
         naive="keeps the space in front of the second prerequisite",
         ask="Do spaces after a comma belong to the name of a course?",
         match=[r"\b(strip|trim)", r"\b(spaces?|blanks?|whitespace)\b", r"\.strip\(\)"],
         like=["ignore blanks before and after each course in the list of prerequisites",
               "trim every name after splitting at the comma"]),
]

FOLLOWUPS = [
    "The planner takes courses greedily. Find a catalog in which another order needs fewer terms.",
    "One course has more credits than a term allows. Who should notice that first, and what should the message say?",
    "How would you test the planner with random catalogs, without knowing the right plan for each of them?",
]

TRY = """python -c "from catalog import parse_catalog; print(parse_catalog('CS220 | 3 | CS101, MATH101'))" """
