"""Company travel policy. Limits are written in dollars, as in the handbook."""

# Most you may claim per category per calendar day. None = no daily limit.
DAILY_LIMITS = {"meals": 75, "lodging": 250, "travel": None, "supplies": 100}

# Any single expense above this needs a receipt.
RECEIPT_REQUIRED_OVER = 25

# Who signs off a report, by report total: up to and including each amount.
APPROVAL_LEVELS = [(500, "manager"), (5000, "director")]
TOP_APPROVER = "vp"
