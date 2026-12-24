import ast


def check(q):
    fund, repay = q.fn("LoanService.fund"), q.fn("LoanService.repay")
    q.rule(q.locks(fund) and q.locks(repay),
           good="Funding and repaying hold the lock from the first check to the last change.",
           bad="Funding or repaying doesn't hold the lock with `with`.", cost=2)
    moves = [n for f in (fund, repay) if f for n in ast.walk(f)
             if isinstance(n, ast.AugAssign) and "_balances" in ast.unparse(n.target)]
    q.rule(not moves, good="Money moves in one helper, so a transfer can't take from one side only.",
           bad="Balances are changed in several places. Use `_move` for every transfer.", cost=2)
    q.rule(not q.has_float(), good="Amounts stay whole cents everywhere.",
           bad="A float gets into the amounts. Keep whole cents.", cost=2)
    locks = [n for t in q.trees.values() for n in ast.walk(t) if isinstance(n, ast.Call)
             and ast.unparse(n.func) in ("threading.Lock", "threading.RLock")]
    q.rule(len(locks) == 1, bad="One lock per service is enough here. With several, two requests can still overlap.", cost=1)
