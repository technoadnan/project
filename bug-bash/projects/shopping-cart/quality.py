import ast


def check(q):
    q.rule(not q.has_float(), good="Money stays in whole cents.", bad="A float gets into the totals. Multiply and add whole cents.", cost=3)
    add, update = q.fn("Cart.add"), q.fn("Cart.update")
    q.rule("check_quantity" in q.calls(add) and "check_quantity" in q.calls(update),
           good="Both methods check quantities with the same function.",
           bad="A method has its own check of the quantity. Use `check_quantity` in both.", cost=1)
    totals = [n for n in ast.walk(q.cls("Cart")) if isinstance(n, ast.AugAssign) and "total" in ast.unparse(n.target)] if q.cls("Cart") else []
    q.rule(not totals, good="Totals are calculated from the lines each time, so they can't get out of step.",
           bad="A running total is kept next to the lines. The two can get out of step.", cost=1)
