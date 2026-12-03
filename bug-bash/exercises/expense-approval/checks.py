from policy import APPROVAL_LEVELS, DAILY_LIMITS, RECEIPT_REQUIRED_OVER, TOP_APPROVER

# An expense is a dict: {"date": "2026-03-02", "category": "meals",
#                        "amount": 1999 (cents), "receipt": True/False}


def daily_totals(expenses):
    """Total cents per (date, category)."""
    totals = {}
    for e in expenses:
        key = (e["date"], e["category"])
        totals[key] = e["amount"]
    return totals


def over_limit(expenses):
    """(date, category) pairs whose daily total is over the policy limit, sorted."""
    problems = []
    for (date, category), total in daily_totals(expenses).items():
        limit = DAILY_LIMITS.get(category)
        if limit is not None and total > limit * 100:
            problems.append((date, category))
    return sorted(problems)


def missing_receipts(expenses):
    return [e for e in expenses if e["amount"] > RECEIPT_REQUIRED_OVER * 100 and not e.get("receipt")]


def approver(total_cents):
    """Who must approve a report with this total."""
    for limit, level in APPROVAL_LEVELS:
        if total_cents <= limit:
            return level
    return TOP_APPROVER
