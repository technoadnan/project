import random

from game import Game
from words import load_words

COLOURS = {"green": "G", "yellow": "Y", "gray": "."}


def play(word_file="words.txt"):
    with open(word_file) as f:
        words = load_words(f.read())
    game = Game(random.choice(words), words)
    while not game.is_over():
        try:
            marks = game.guess(input(f"{game.guesses_left()} left> "))
        except ValueError as err:
            print(err)
            continue
        print("".join(COLOURS[m] for m in marks))
    print("You win!" if game.won() else f"The word was {game.secret}")


if __name__ == "__main__":
    play()
