from rules import is_plain_word, normalize, score_guess


class Game:
    """One round: the player has max_guesses tries to find the secret word."""

    def __init__(self, secret, words, max_guesses=6):
        self.secret = secret
        self.words = set(words)
        self.max_guesses = max_guesses
        self.guesses = []

    def guess(self, text):
        if self.is_over():
            raise ValueError("the game is over")
        word = normalize(text)
        if not is_plain_word(word) or word not in self.words:
            raise ValueError(f"not in the word list: {word!r}")
        self.guesses.append(word)
        return score_guess(self.secret, word)

    def won(self):
        return bool(self.guesses) and self.guesses[-1] == self.secret

    def guesses_left(self):
        return self.max_guesses - len(self.guesses)

    def is_over(self):
        return self.won() or len(self.guesses) > self.max_guesses
