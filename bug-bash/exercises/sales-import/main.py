from reader import read_sales
from summary import by_product, summarize

CATALOG = {"cup": 900, "pen": 120, "sticker": 0}

DAY = """\
pen; 3; 120
cup; 1;

cup; two; 900
pen; 1; 0
scarf; 1;
sticker; 10;
"""


def euros(cents):
    return f"{cents // 100}.{cents % 100:02} €"


if __name__ == "__main__":
    problems = []
    day = summarize(read_sales(DAY.splitlines(), CATALOG, problems))
    print(f"{day['sales']} sales, {day['pieces']} pieces, {euros(day['revenue'])}\n")
    for product, cents in by_product(read_sales(DAY.splitlines(), CATALOG, [])):
        print(f"{product:10}{euros(cents):>10}")
    print()
    for number, reason in problems:
        print(f"line {number}: {reason}")
