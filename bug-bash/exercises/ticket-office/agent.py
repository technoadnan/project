UNITS = [
    unit("buy", about="sells tickets", match=[r"\bsell(s|ing)? tickets\b", r"\bpay(s|ing|ment|ments)?\b", r"\b(last|free) seats?\b"]),
    unit("refund", about="takes an order back", match=[r"\brefunds?\b", r"\bmoney back\b"]),
    unit("sales", about="counts tickets and extras for every show", match=[r"\breport\b", r"\bquer(y|ies)\b", r"\bjoins?\b"]),
    unit("connect", about="opens the database", match=[r"\bopen(s|ing)? the database\b"]),
    unit("add_show", about="adds a show", match=[r"\badd(s|ing)? a show\b"]),
    unit("seats_left", about="says how many seats a show has left", match=[r"\bhow many seats\b"]),
]

RULES = [
    rule("seats_first", "buy", 0,
         say="takes the seats in one step before the customer pays, and frees them if paying fails",
         naive="checks the seats, waits for the money, and takes them only then",
         ask="Who holds the seats while the customer is still paying?",
         match=[r"\b(before|first)\b.{0,60}\b(pay|pays|paying|payment|paid|money)\b", r"\b(pay|pays|paying|payment|paid)\b.{0,40}\b(after|later|last|fails?|failed|refused)\b", r"\bseats?\b.{0,40}\b(first|before|reserve\w*|hold|held|sold twice|in one (step|statement))\b",
                r"\b(reserve|hold|claim|block)\w*\b.{0,30}\bseats?\b", r"\bseats_left >= ?\?", r"\bnever sold twice\b", r"\brace( condition)?s?\b", r"\batomic\w*", r"\bsame time\b", r"\browcount\b", r"\boversell\w*|\boversold\b"],
         like=["reserve the seats before pay is called and release them when the payment fails",
               "check and take the seats in a single UPDATE, then ask for the money"]),
    rule("own_order", "refund", 2,
         say="looks for the order among those of this customer",
         naive="takes any order with that number",
         ask="Who can get a refund for an order?",
         match=[r"\b(only|just) (for )?(the |their |his |her |your )?(own|owner|customer|buyer|person)\b", r"\b(own|owner|owns|belongs?)\b", r"\bcustomer ?= ?\?", r"\b(check|compare|filter|match|look)\w*\b.{0,40}\bcustomers?\b", r"\b(somebody|someone|anybody|anyone|everybody|everyone) else\b",
                r"\bcustomer who\b", r"\b(other|another|wrong|different) (customer|person|people|user)s?\b", r"\bauthori[sz]\w*"],
         like=["only the person who bought the tickets gets the money, so filter by customer, too",
               "the order has to belong to the customer who asks"]),
    rule("counted_once", "sales", 4,
         say="adds up the extras of each order first, so that every order stays one row",
         naive="joins the extras, which repeats an order for each of them",
         ask="How many rows does an order with two extras have after the join?",
         match=[r"\b(every|each) (ticket|order)s?\b.{0,40}\b(once|one row|single row)\b", r"\b(counts?|counted|counting)\b.{0,30}\b(once|twice|double|several times)\b", r"\bsub-?quer(y|ies)\b", r"\b(two|2|several|many|more) extras\b",
                r"\bbefore the join\b", r"\bgroup by order_id\b", r"\bdoubl\w*", r"\bduplicat\w*", r"\b(repeat|multipl)\w*\b.{0,40}\b(row|order|ticket)s?\b", r"\bfan[- ]?out\b"],
         like=["sum the extras per order in a subquery and join that",
               "an order with several extras must not be counted several times"]),
]

FOLLOWUPS = [
    "Ana's seats are taken while she pays. What happens if she closes the browser and never comes back? How would you free the seats?",
    "The server crashes right after `pay`, before the order is saved. What does the customer see, and how would you find out and repair it?",
    "`refund` also reads first and changes afterwards. What happens if Ana clicks on Refund twice, quickly? How would you prevent it?",
]

TRY = """python -c "from db import *; from office import *; from report import *; db = connect(); add_show(db, 'Jazz', 1000, 9); buy(db, 'ana', 1, 2, print, ['programme', 'coat check']); print(sales(db))" """
