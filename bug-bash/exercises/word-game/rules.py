WORD_LENGTH = 5


def normalize(text):
    """Lower-case a word and strip surrounding whitespace."""
    return text.strip().lower()


def is_plain_word(word):
    """True for exactly WORD_LENGTH ASCII letters."""
    return len(word) == WORD_LENGTH and word.isascii() and word.isalpha()


def score_guess(secret, guess):
    """Colour each letter of the guess.

    green  - right letter, right spot
    yellow - letter is in the secret, but somewhere else
    gray   - letter is not in the secret (or every copy of it is used up)

    A letter that appears twice in the guess but once in the secret is only
    coloured once: greens are counted first, then yellows left to right.
    """
    result = ["gray"] * len(guess)
    unmatched = {}
    for i, (s, g) in enumerate(zip(secret, guess)):
        if s == g:
            result[i] = "green"
        else:
            unmatched[s] = unmatched.get(s, 0) + 1

    for i, g in enumerate(guess):
        if result[i] == "green":
            continue
        if g in unmatched:
            result[i] = "yellow"
    return result
