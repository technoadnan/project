from cards import value
from moves import TARGET, score_capture


class Game:
    """The table and each player's hand and score for one deal of Fifteen."""

    def __init__(self, hands, table=[]):
        self.hands = hands
        self.table = table
        self.scores = {player: 0 for player in hands}

    def play(self, player, card, captured=()):
        hand = self.hands[player]
        if card not in hand:
            raise ValueError(f"{player} doesn't hold {card}")
        if any(c not in self.table for c in captured):
            raise ValueError("can only capture cards that are on the table")
        if captured and value(card) + sum(value(c) for c in captured) != TARGET:
            raise ValueError("a capture must add up to fifteen")

        hand.remove(card)
        if captured:
            self.scores[player] += score_capture(captured, self.table)
            self.table = [c for c in self.table if c not in captured]
        else:
            self.table.append(card)
