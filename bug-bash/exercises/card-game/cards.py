"""Cards are strings: rank then suit, e.g. "AS", "7H", "10D", "KC"."""

FACE_VALUES = {"A": 1, "J": 10, "Q": 10, "K": 10}
SUITS = "SHDC"
RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]


def rank(card):
    return card[0]


def value(card):
    """Points a card counts for when adding up to fifteen."""
    r = rank(card)
    return FACE_VALUES[r] if r in FACE_VALUES else int(r)


def full_deck():
    return [r + s for s in SUITS for r in RANKS]
