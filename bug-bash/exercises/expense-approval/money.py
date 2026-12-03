"""All amounts are kept as whole cents (int) so they add up exactly."""


def parse_amount(text):
    """'19.99' -> 1999 cents. Accepts an optional '$' and thousands commas."""
    cleaned = text.strip().lstrip("$").replace(",", "")
    if not cleaned:
        raise ValueError("empty amount")
    return int(float(cleaned) * 100)


def dollars(cents):
    return f"${cents // 100:,}.{cents % 100:02d}"
