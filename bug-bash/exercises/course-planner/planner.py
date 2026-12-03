from catalog import check_catalog


def plan(catalog, max_credits):
    """Split the catalog into terms.

    Rules:
      * a course can be taken once all its prerequisites were passed in
        an *earlier* term;
      * a term's credits add up to at most `max_credits`;
      * each term greedily takes every course it can, in alphabetical order.

    Returns a list of terms, each a list of course codes.
    """
    check_catalog(catalog)
    passed = set()
    remaining = sorted(catalog)
    terms = []
    while remaining:
        term, credits = [], 0
        for code in remaining:
            course = catalog[code]
            if not all(p in passed for p in course["prereqs"]):
                continue
            if credits + course["credits"] >= max_credits:
                continue
            term.append(code)
            credits += course["credits"]
            passed.add(code)
        if not term:
            raise ValueError("can't schedule: " + ", ".join(remaining))
        remaining = [c for c in remaining if c not in term]
        terms.append(term)
    return terms
