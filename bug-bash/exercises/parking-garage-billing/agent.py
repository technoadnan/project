UNITS = [
    unit("to_minutes", about="reads a time of day", match=[r"\breads? (a|the) times?\b"]),
    unit("stay_minutes", about="measures the length of a stay", match=[r"\blength of (a|the) stay\b", r"\bhow long (a|the) car\b"]),
    unit("fee", about="works out what a stay costs", match=[r"\bprices?\b", r"\bcosts?\b", r"\bcharg(e|es|ed|ing)\b"]),
    unit("receipt", about="writes the receipt", match=[r"\bprints? (a|the) receipt\b"]),
]

RULES = [
    rule("grace", "fee", 1,
         say="lets exactly 15 minutes go free",
         naive="charges for exactly 15 minutes",
         ask="Is a stay of exactly 15 minutes free?",
         match=[r"\b(up to|exactly|including|inclusive)\b.{0,30}\b(15|fifteen|FREE_MINUTES|free)\b", r"\b(15|fifteen) minutes\b.{0,40}\b(free|nothing|no charge|cost)",
                r"<= ?FREE_MINUTES", r"\bfree\b.{0,30}\b(15|fifteen)\b"],
         like=["somebody who leaves after 15 minutes on the dot pays nothing",
               "the first 15 minutes are free, and the 15th one is part of them"]),
    rule("overnight", "stay_minutes", 0,
         say="adds a day when the exit is earlier than the entry",
         naive="takes the distance between the two times",
         ask="What does an exit time mean that is earlier than the entry time?",
         match=[r"\bovernight\b", r"\bnext day\b", r"\bmidnight\b", r"(\badd|\bplus|\+).{0,30}\b(day|24 hours|1440|MINUTES_PER_DAY)\b",
                r"\b(exit|end|leav\w+)\b.{0,30}\b(earlier|before|smaller|less)\b.{0,30}\b(entry|start|enter\w*)\b"],
         like=["when the car leaves at an earlier time than it came, it was there until the following day",
               "in at 23:30 and out at 01:00 are 90 minutes, so add 24 hours to the exit"]),
]

FOLLOWUPS = [
    "A car stays for exactly 24 hours. What does the ticket show, and what would you store to charge it correctly?",
    "On the night when the clocks change, what does this code charge for a stay from 23:00 to 06:00?",
    "The garage wants a lower price at night. Which function has to change, and which tests would you write first?",
]

TRY = """python -c "from billing import receipt; print(receipt('23:30', '01:00'))" """
