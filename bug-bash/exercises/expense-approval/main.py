from report import review

ROWS = [
    ("2026-03-02", "travel", "$412.80", True),
    ("2026-03-02", "lodging", "189.00", True),
    ("2026-03-02", "meals", "18.40", False),
    ("2026-03-03", "meals", "61.25", True),
]

if __name__ == "__main__":
    print(review(ROWS))
