from checks import approver, missing_receipts, over_limit
from money import dollars, parse_amount


def review(rows):
    """rows: (date, category, amount_text, has_receipt) tuples from the form.

    Returns a summary dict. A report with any problem is sent back to the
    employee; otherwise it goes to the right approver.
    """
    expenses = [
        {"date": d, "category": c, "amount": parse_amount(a), "receipt": r}
        for d, c, a, r in rows
    ]
    total = sum(e["amount"] for e in expenses)
    problems = [f"{c} on {d} is over the daily limit" for d, c in over_limit(expenses)]
    problems += [f"receipt needed for {dollars(e['amount'])} on {e['date']}" for e in missing_receipts(expenses)]
    return {
        "total": total,
        "problems": problems,
        "route_to": "employee" if problems else approver(total),
    }
