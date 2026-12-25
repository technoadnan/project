UNITS = [
    unit("normalize", about="cleans up a word", match=[r"\blower-?case\b", r"\btrim(s|med)?\b"]),
    unit("is_plain_word", about="checks that a word has five plain letters", match=[r"\bfive letters\b", r"\bascii\b"]),
    unit("score_guess", about="colours a guess", match=[r"\bcolou?r(s|ing|ed)?\b", r"\b(yellow|gray|grey|green)s?\b"]),
    unit("load_words", about="builds the word list", match=[r"\bword (list|file)\b"]),
    unit("Game.guess", about="takes a guess", match=[r"\btakes? (a|the) guess\b"]),
    unit("Game.won", about="says whether the word was found", match=[r"\bword (was|is) found\b"]),
    unit("Game.guesses_left", about="counts the guesses that are left", match=[r"\bremaining guesses\b"]),
    unit("Game.is_over", about="says whether the game is over", match=[r"\bend of the game\b", r"\bgame ends\b"]),
]

RULES = [
    rule("used_up", "score_guess", 2,
         say="uses each letter of the secret only once",
         naive="colours every copy of a letter yellow",
         ask="How often can one letter of the secret turn yellow?",
         match=[r"\bas many times as\b", r"\b(only once|once each|just once)\b", r"\bused up\b",
                r"\b(left|still|remaining|unmatched)\b.{0,40}\b(letter|copy|copies|secret|times|count)\b", r"unmatched\[g\] ?-= ?1",
                r"\b(count|number)\b.{0,30}\b(down|decrease\w*|lower)\b",
                r"\b(take|cross|strike|remove)\b.{0,25}\b(away|off|out|from)\b", r"\b(second|extra|other) (copy|one)\b.{0,20}\bgr[ae]y\b"],
         like=["a second copy of a letter stays gray when the secret has it only one time",
               "take a letter away when it has been coloured"]),
    rule("six_guesses", "Game.is_over", 4,
         say="ends the game after exactly `max_guesses` guesses",
         naive="allows one guess more than `max_guesses`",
         ask="How many guesses does a player get before the game is over?",
         match=[r"\b(after|at|reach\w*|exactly)\b.{0,30}\b(max_guesses|six|6|limit|sixth|last)\b", r">= ?self\.max_guesses",
                r"\b(no|not a|without a) seventh\b", r"\b(six|6|max_guesses)\b.{0,12}\bguesses\b.{0,40}\b(over|end|enough|done|limit|used)\b"],
         like=["the sixth guess is the last one, then the game is over",
               "when there are no guesses left the game has ended"]),
]

FOLLOWUPS = [
    "How would you test `score_guess` with every pair of words, without writing the right colours down by hand?",
    "Two people play the same word on a server. What would you store of a `Game`, and what can be worked out again?",
    "The word list gets 200,000 words. Which parts of this code would you notice first?",
]

TRY = """python -c "from rules import score_guess; print(score_guess('apple', 'puppy'))" """
