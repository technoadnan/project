UNITS = [
    unit("parse_sale", about="reads one line and finds its price", match=[r"\bread(s|ing)? (a|one|the) (single )?line\b", r"\bprices?\b", r"\bcatalog(ue)?\b"]),
    unit("read_sales", about="reads the lines one after the other", match=[r"\bbad lines?\b", r"\bproblems\b", r"\bread(s|ing)? (all |the )?(lines|file)\b"]),
    unit("by_product", about="adds up the revenue of each product", match=[r"\b(each|every|per|by) product\b"]),
    unit("summarize", about="adds up all sales", match=[r"\bsummary\b", r"\brevenue\b", r"\btotals?\b"]),
]

RULES = [
    rule("zero_price", "parse_sale", 1,
         say="takes 0 as a price, and asks the catalog only if there is none",
         naive="asks the catalog when the price is 0, too",
         ask="Is 0 a price, or does it mean that there is none?",
         match=[r"\b(0|zero) (is|counts as|can be|means|stays|has to (stay|be))\b.{0,20}\b(price|0|zero|free|valid|allowed|fine)\b", r"\bfor free\b", r"\bfree (pen|product|item|sale|sample|gift)s?\b",
                r"\b(without|no|missing|empty|blank) (a )?(price|column)\b", r"\bprices? (is |are |of )?(0|zero|empty|missing|blank)\b", r"\bif price else\b", r"\bis (not )?none\b", r"\bfalsy\b"],
         like=["a price of 0 is fine, only an empty one comes from the catalog",
               "use the catalog only when the third column is empty"]),
    rule("reported", "read_sales", 3,
         say="notes every bad line with its number and the reason",
         naive="skips bad lines without a word",
         ask="How does anybody find out which lines were left out, and why?",
         match=[r"\bproblems\b", r"\b(number|reason)\b.{0,40}\b(number|reason|error|message)\b", r"\bbad lines?\b.{0,60}\b(list|report|note|add|append|collect|keep|record|tell|show)\w*", r"\b(list|report|note|add|append|collect|record)\w* .{0,40}\b(bad|broken|wrong|skipped|unreadable) lines?\b",
                r"\bstr\(e(rror|xc?)?\)", r"\bas (e|err|error|exc)\b", r"\bswallow\w*"],
         like=["put the line number and the error message into the problems list",
               "report the broken lines instead of dropping them silently"]),
    rule("any_sales", "summarize", 5,
         say="goes through the sales only once",
         naive="goes through the sales three times",
         ask="Do the sales always come as a list, or can they be a generator?",
         match=[r"\bgenerators?\b", r"\biterators?\b", r"\b(only |just |exactly )?(once|one (loop|pass|time)|(a )?single (loop|pass))\b", r"\blist\(sales\)", r"\bany (sales|iterable)\b", r"\b(just )?being read\b", r"\blooped over\b",
                r"\b(used up|exhausted|consumed)\b", r"\b(turn|make|convert|copy|put)\b.{0,30}\b(a|into a) list\b"],
         like=["sales can be a generator, so turn it into a list first",
               "add up all three numbers in a single loop"]),
]

FOLLOWUPS = [
    "One file has 50 million lines. Which ways of repairing `summarize` still work then, and why?",
    "Half of all lines are bad, because the shop has a new version of its till. Should the import go on? What would you want to happen?",
    "The import also writes to a database now, and it stops in the middle. What do you do about the lines that are already in there?",
]

TRY = """python -c "from summary import summarize; print(summarize(s for s in [{'pieces': 2, 'price': 50}]))" """
