import calendar
from datetime import date, timedelta


def invoice(sub, prices, year, month):
    """Line items for one calendar month.

    Consecutive days on the same plan at the same price form one line.
    A line costs  monthly_price * days / days_in_month,  rounded to the
    nearest cent, with half a cent rounded up.
    """
    days_in_month = calendar.monthrange(year, month)[1]
    lines = []
    for d in range(1, days_in_month + 1):
        day = date(year, month, d)
        plan = sub.plan_on(day)
        if plan is None:
            continue
        price = prices.price_on(plan, day)
        last = lines[-1] if lines else None
        if last and last["plan"] == plan and last["price"] == price and last["end"] == day - timedelta(days=1):
            last["end"] = day
            last["days"] += 1
        else:
            lines.append({"plan": plan, "price": price, "start": day, "end": day, "days": 1})

    for line in lines:
        line["amount"] = line["price"] * line["days"] // days_in_month
    return lines


def total(lines):
    return sum(line["amount"] for line in lines)
