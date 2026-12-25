import ast
import re


def check(q):
    wrapped = re.search(r"\b(date|datetime|substr|strftime|julianday)\(\s*(sales\.)?sold_at", q.source(), re.I)
    q.rule(not wrapped, good="`sold_at` is compared as it is, so the database can use the index.",
           bad="There is a function around `sold_at`. The index can't help any more, and every sale has to be read.", cost=3)
    report = q.fn("sales_report")
    repeated = [name for name in ("totals", "ranking") if name not in q.calls(report)] if report else []
    q.rule(not repeated, good="`sales_report` only puts the parts together.",
           bad=f"`sales_report` doesn't use `{repeated[0] if repeated else ''}`.", cost=1)
    users = [name for name in ("totals", "ranking") if "conditions" not in q.calls(q.fn(name))]
    q.rule(not users, good="The totals and the rankings share their conditions, so they always talk about the same sales.",
           bad=f"`{users[0] if users else ''}` doesn't use `conditions`. Two copies of the filters will differ one day.", cost=3)
