# Writing a project

A project is a small Python code base with a README that states every rule,
public tests that cover the basics, and hidden tests that check each rule. The
learner writes or repairs it, alone or by directing Rookie, the agent.

`split-the-bill/` is the smallest example; `http-redirects/` is a broken
project with folders.

## Files

```
projects/<slug>/
  spec.py              title, texts, functions, rules, reflection questions
  wordings.json        how people say each rule in their own words
  README.md            the spec the learner reads: every rule is in here
  <module>.py.tmpl     the code, annotated (folders are fine: client/session.py.tmpl)
  server.py            a tiny web server around the module (locked)
  test_client.py       a script to try things by hand (editable)
  test_<module>.py     the public tests (locked)
  hidden/test_hidden_*.py   the hidden tests; docstrings become titles in the report
  quality.py           check(q): what good code looks like here
  ...                  any other file is shown to the learner, locked
```

`OVERVIEW.md`, `requirements.txt` and `REFLECTION.essay` are generated from
`spec.py`.

## One template, many versions

The template holds the solution, the code without each rule, and, for broken
projects, a plausible wrong fix. Directives are comments on their own lines:

```python
def split_evenly(total, people):
    """Return one share per person."""
    #@todo split_evenly          # the starter raises NotImplementedError here
    #@if leftover                # the code that follows the rule "leftover"
    share, leftover = divmod(total, people)
    return [share + 1 if i < leftover else share for i in range(people)]
    #@bait                       # optional: looks like a fix, but isn't one
    return [round(total / people)] * people
    #@else                       # the code that doesn't follow the rule
    return [total // people] * people
    #@end
    #@end
```

* `#@wrap FLAG`: the next line is a header such as `with self._lock:` or `try:`.
  Without the flag it goes, and its body moves left. It has no `#@end`.
* `#@hide UNIT[,UNIT]` … `#@end`: helper code that appears with a function.
* In a project of kind `debug` there is no `#@todo`: the starter is the code
  with every flag off.

From this, `tools/build_projects.py` renders the starter, the solution, a naive
version, and one version per rule in which only that rule is missing. The agent
uses the same tree in the browser: told a rule, it switches the flag on;
asked for a function without a rule, it writes the naive code.

## spec.py

`unit(id, about, match, file)` is a function, with the wordings the agent
recognises it by. `rule(...)` is one requirement:

| Field | What it is |
| --- | --- |
| `text` | The sentence from the README. The report quotes it. |
| `say`, `naive`, `bait` | What the code does with the rule, without it, and after the wrong fix, as in "it *adds the refill to the bucket*". |
| `match` | Regular expressions for the words that give the rule away: any of them means that the learner has mentioned it. A nested list needs all of its parts. |
| `ask` | The question a planner would ask, and an interviewer too. |
| `test` | Lines of a test that fails without the rule. The agent writes it when it is asked for a regression test. |

`question(text, points, model)` is a reflection question. The weights of its
points add up to 100, and the model answer has to hit every point.

## wordings.json

One to three sentences per rule, the way somebody would type them into a chat:

```json
"rejected_free": ["don't record requests that get denied", "blocked calls shouldn't use up the quota"]
```

Rookie compares a message with them when no pattern matches, so it understands
sentences that nobody wrote down, too. Write them without looking at the
README. `tools/check_studio.mjs` leaves out one sentence at a time and tests
whether the others are enough to understand it.

## Rules of thumb

* The naive version passes all public tests and fails most hidden ones. That
  is the trap: green tests aren't the whole README.
* Every rule is one sentence or two in the README, and at least one hidden
  test fails when only that rule is missing.
* A wrong fix should be one that people really make.
* A signature never changes between the starter and the solution.
* Solution code: lines up to 120 characters, functions up to 60 lines.
* Threads: `_lib/racecheck.py` swaps in locks and pools that run the same
  interleavings every time, since Pyodide has no threads. Hidden tests use it
  to try the bad orders on purpose.
* Pyodide has no hard links, processes or reliable file permissions.

## Build and check

```bash
python3 bug-bash/tools/build_projects.py <slug> -v
```

```bash
node bug-bash/tools/check_studio.mjs <slug>
```

The first command checks the project (the solution passes everything and gets
full marks for quality, the starter fails, every missing rule is noticed by a
hidden test, the agent's tests work) and writes `assets/projects/`. The second
one talks to the agent about every function and every rule. Without a slug both
do all projects. Commit the generated files too: GitHub Pages serves them.
