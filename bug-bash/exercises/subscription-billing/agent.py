IMPORTS = ["from datetime import date", "from itertools import permutations"]

UNITS = [
    unit("PriceBook.set_price", about="stores a price", match=[r"\bstores? (a|the) price\b"]),
    unit("PriceBook.price_on", about="finds the price on a day", match=[r"\bprice (on|for) (a|the|that|each) day\b", r"\bprice history\b"]),
    unit("Subscription.change_plan", about="changes the plan", match=[r"\bplan changes?\b"]),
    unit("Subscription.cancel", about="stores the day of the cancellation", match=[r"\bstores? the cancellation\b"]),
    unit("Subscription.plan_on", about="finds the plan on a day", match=[r"\bplan (on|for) (a|the|that|each) day\b", r"\bactive plan\b"]),
    unit("invoice", about="writes the lines of an invoice", match=[r"\bline items?\b", r"\bprorat\w+"]),
    unit("total", about="adds up the lines of an invoice", match=[r"\bsum of the lines\b"]),
]

RULES = [
    rule("last_day", "Subscription.plan_on", 0,
         say="bills the day of the cancellation itself",
         naive="stops billing on the day of the cancellation",
         ask="Is the day of the cancellation still billed?",
         match=[r"\bcancel\w*\b.{0,50}\b(itself|still|included|including|inclusive|through|until the end|billed|counts?|after)\b",
                r"\b(through|including|after|until the end of)\b.{0,30}\bcancel", r"> ?self\.cancelled_on",
                r"\bcancel\w*\b.{0,50}\b(as well|too|also|last day)\b"],
         like=["a customer who cancels on the 15th pays for the 15th as well",
               "the service ends after the cancellation day and not before it"]),
    rule("latest_price", "PriceBook.price_on", 1,
         say="picks the price with the latest date",
         naive="picks the price that was entered last",
         ask="Which price counts when several are already in effect?",
         match=[r"\blatest\b", r"\b(any|whatever|which\w*) order\b", r"\bmost recent\b", r"\bnewest (date|price)\b", r"\bmax\(valid\)",
                r"\b(by|sort\w*|order\w*)\b.{0,30}\b(date|effective)\b", r"\bdates?\b.{0,30}\bnot\b.{0,30}\b(position|order|last|list|index|end)\b"],
         like=["prices can be added later for an earlier date, so look at the dates and not at the position in the list",
               "the price with the highest effective date up to that day counts"]),
    rule("half_up", "invoice", 3,
         say="rounds to the nearest cent, half a cent up",
         naive="always rounds down",
         ask="What becomes of 66.67 cents?",
         match=[r"\bround", r"\bnearest cent\b", r"\bhalf (a cent )?up\b",
                r"\b(add|plus)\b.{0,12}\bhalf\b", r"\bcut\w* off\b.{0,20}\b(fraction|rest|decimals?)", r"\.5\b.{0,12}\bup\b"],
         like=["don't cut off the fraction, 66.67 cents are 67",
               "add half of the divisor before you divide, so that .5 goes up"]),
]

FOLLOWUPS = [
    "The lines of a month can add up to a cent more or less than the monthly price. How would you deal with that?",
    "A customer cancels at 11 pm in another time zone. On which day does the cancellation count, and where would you decide that?",
    "`invoice` walks through every day of the month. Is that slow enough to matter for a million customers, and what would you do instead?",
]

TRY = "python main.py"
