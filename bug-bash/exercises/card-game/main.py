import random

from cards import full_deck
from game import Game
from moves import best_move


def simulate(seed=1):
    deck = full_deck()
    random.Random(seed).shuffle(deck)
    game = Game({"you": deck[:4], "bot": deck[4:8]}, deck[8:12])
    for _ in range(4):
        for player in ("you", "bot"):
            card, group = best_move(game.hands[player], game.table)
            game.play(player, card, group)
            print(f"{player} plays {card} taking {list(group)}; table {game.table}")
    print(game.scores)


if __name__ == "__main__":
    simulate()
