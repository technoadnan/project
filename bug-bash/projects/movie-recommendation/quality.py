import ast


def check(q):
    recommend = q.fn("recommend")
    q.rule({"candidates", "genre_weights", "score"} <= q.calls(recommend),
           good="`recommend` still reads as a pipeline of small steps.",
           bad="`recommend` does the work of the other steps itself. Keep one function per step.", cost=2, minutes=15)
    converts = sum("ratings" in q.source(node) and "int" in q.calls(node) for _, node in q.functions().values())
    q.rule(converts <= 1, good="Ids become numbers in one place, `ratings_of`, and everything after it can rely on that.",
           bad="Ids of ratings are converted in several places. One of them will be forgotten some day.", cost=2)
    sorts = [n for n in ast.walk(recommend) if isinstance(n, ast.Call) and ast.unparse(n.func).endswith("sort")
             or isinstance(n, ast.Call) and ast.unparse(n.func) == "sorted"] if recommend else []
    q.rule(len(sorts) <= 1, bad="The movies are sorted several times. One sort with a tuple as key does it.", cost=1)
