from catalog import parse_catalog
from planner import plan

CATALOG = """
# code  | credits | prerequisites
CS101   | 4 |
MATH101 | 4 |
CS201   | 4 | CS101
CS220   | 3 | CS101, MATH101
CS301   | 4 | CS201, CS220
"""

if __name__ == "__main__":
    for i, term in enumerate(plan(parse_catalog(CATALOG), 8), 1):
        print(f"Term {i}: {', '.join(term)}")
