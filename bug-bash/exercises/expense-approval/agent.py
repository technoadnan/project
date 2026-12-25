UNITS = [
    unit("parse_amount", about="turns a typed amount into cents", match=[r"\btyped amounts?\b", r"\bpars(e|es|ing) (the |an? )?amounts?\b"]),
    unit("dollars", about="writes cents as dollars", match=[r"\bformat(s|ting)? (the )?(amount|cents|dollars)\b"]),
    unit("daily_totals", about="adds up the expenses per day and category", match=[r"\bdaily totals?\b"]),
    unit("over_limit", about="finds the days that are over a limit", match=[r"\bover (the|a) (daily )?limit\b", r"\bdaily limits?\b"]),
    unit("missing_receipts", about="finds the expenses that lack a receipt", match=[r"\breceipts?\b"]),
    unit("approver", about="decides who approves a report", match=[r"\bwho (approves|signs)\b", r"\bapproval levels?\b"]),
    unit("review", about="checks a whole report", match=[r"\breviews? (a|the) report\b"]),
]

RULES = [
    rule("every_cent", "parse_amount", 0,
         say="reads amounts as exact decimals",
         naive="multiplies a float by 100 and cuts off the rest",
         ask="What does `float(\"19.99\") * 100` give, and what should be stored?",
         match=[r"\bdecimals?\b", r"\bevery cent\b", r"\bround", r"\b(no|without|avoid|not|never|instead of|don't use)\b.{0,20}\bfloats?\b",
                r"\bexact\w*\b.{0,30}\b(cent|amount)", r"\b(lose|lost|losing|missing|one) cents?\b"],
         like=["19.99 has to become 1999 and not 1998, so don't calculate with floats",
               "read the text as a Decimal before you multiply by 100"]),
    rule("add_up", "daily_totals", 2,
         say="adds up all expenses of a day in a category",
         naive="keeps only the last expense of the day",
         ask="What is the total of a day with two meals?",
         match=[r"\b(add|adds|adding|sum|sums|summed|accumulate\w*|total)\b.{0,50}\b(day|daily|category|expenses|all|same|amounts?|key)\b",
                r"\+=", r"totals\.get", r"\btotal per category\b"],
         like=["two meals on one day count together, don't overwrite the first amount",
               "sum up everything from the same day and category"]),
    rule("cents_and_dollars", "approver", 1,
         say="compares cents with cents",
         naive="compares cents with limits in dollars",
         ask="Which unit are the limits in, and which one is the total in?",
         match=[r"\bdollars?\b.{0,60}\bcents?\b|\bcents?\b.{0,60}\bdollars?\b", r"\* ?100\b",
                r"\b(convert|multiply|unit)\w*\b.{0,40}\b(limit|cents?|dollars?|100)"],
         like=["the limits in the policy are dollars but the total is in cents, so multiply the limit by 100",
               "compare both in the same unit, cents with cents"]),
]

FOLLOWUPS = [
    "Limits are in dollars and amounts in cents. How would you change the code so that nobody can mix them up again?",
    "An employee pays for a hotel in another currency. Which of these functions have to change?",
    "The handbook raises the limit for meals in July. How would a report from June still be checked against the old one?",
]

TRY = """python -c "from money import parse_amount; print(parse_amount('19.99'))" """
