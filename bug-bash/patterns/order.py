"""The groups of the pattern page and the order of the patterns in them."""

GROUPS = [
    ("Loops and edges", ["off-by-one", "boundary", "empty-input", "out-of-bounds", "stops-too-early"]),
    ("State", ["shared-by-accident", "overwrite-or-add", "change-before-check", "left-over", "counted-twice"]),
    ("Logic", ["missing-case", "one-way-check", "wrong-variable", "zero-or-nothing"]),
    ("Search and order", ["queue-or-stack", "visited-marks", "sort-order"]),
    ("Numbers and text", ["money", "mixed-units", "wrap-around", "parsing"]),
    ("Python surprises", ["mutable-default", "changing-while-looping", "same-or-equal", "late-binding", "read-once"]),
    ("Real services", ["check-then-act", "done-twice", "swallowed-error", "whose-is-it", "join-doubles"]),
]
