import ast


def check(q):
    q.rule(not q.has_float() and not q.uses("float"), good="All costs are calculated with whole cents.",
           bad="There are floats in the calculation. Above 2**53 they lose cents.", cost=3)
    cost = q.fn("tier_cost")
    per_unit = [n for n in ast.walk(cost) if isinstance(n, ast.Call) and getattr(n.func, "id", "") == "range"] if cost else []
    q.rule(not per_unit, good="`tier_cost` works through tiers, not through single units.",
           bad="`tier_cost` counts single units with `range`. An order of a billion pieces takes minutes; calculate per tier.", cost=3)
    q.rule("check_schedule" in q.calls(q.fn("Tariffs.load")) and "parse_line" in q.calls(q.fn("Tariffs.load")),
           good="`load` leaves the checks to `parse_line` and `check_schedule`.",
           bad="`load` checks lines or schedules itself, although there are functions for that.", cost=2)
