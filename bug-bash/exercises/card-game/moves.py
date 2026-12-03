from itertools import combinations

from cards import value

TARGET = 15
SWEEP_BONUS = 1


def captures(card, table):
    """Every group of table cards that adds up to fifteen together with `card`.

    Returns a list of tuples. A group can be any size, from one card up to
    the whole table.
    """
    need = TARGET - value(card)
    found = []
    for size in range(1, len(table)):
        for group in combinations(table, size):
            if sum(value(c) for c in group) == need:
                found.append(group)
    return found


def score_capture(captured, table):
    """One point per card taken (the played card counts too), plus a bonus
    for clearing the table (a "sweep")."""
    points = len(captured) + 1
    if len(captured) == len(table):
        points += SWEEP_BONUS
    return points


def best_move(hand, table):
    """Choose what to play: (card, captured_group).

    Prefer the capture worth the most points. On a tie, play the lower-value
    card and keep the high ones. With no capture available, play the lowest
    card in the hand and capture nothing.
    """
    best = None
    for card in hand:
        for group in captures(card, table):
            key = (score_capture(group, table), -value(card))
            if best is None or key > best[0]:
                best = (key, card, group)
    if best is None:
        return min(hand, key=value), ()
    return best[1], best[2]
