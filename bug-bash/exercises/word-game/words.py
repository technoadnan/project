from rules import is_plain_word, normalize


def load_words(text):
    """Turn a word file (one word per line) into the word list: cleaned,
    WORD_LENGTH letters a-z only, no repeats, alphabetical."""
    words = set()
    for line in text.splitlines():
        word = normalize(line)
        if is_plain_word(word):
            words.add(word)
    return sorted(words)
