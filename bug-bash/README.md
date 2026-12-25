# Bug Bash

Interview practice in the browser, on GitHub Pages and without a backend:

* **33 projects**: a README with the rules, several files, public and hidden
  tests, an AI agent, and a report at the end. 21 are written from a spec and
  12 are broken and need repair.
* **15 exercises**: a small program with two or three bugs, each with a ticket and
  a failing test. They open in the same workspace and get the same kind of report.
* **31 bug patterns**: what gives each one away, an example to follow step by
  step, two short problems, and at least one exercise and one project where the
  same bug comes back. Every solution waits behind a button.

Python runs in [Pyodide](https://pyodide.org) in a Web Worker. Progress is kept
in the browser's local storage.

## Projects

* `project.html?p=<slug>` is the workspace: explorer, editor, test results,
  terminal and the agent. Every pane can be resized, closed and reopened
  (Ctrl/Cmd+B explorer, +J panel, +L agent, +Enter run). Tabs can be dragged along
  their bar, or to a side of the editor to split it.
* **Rookie**, the agent, isn't a language model. It is a program with fixed
  rules (`assets/studio/agent.js`) that is limited on purpose: it does what it
  is told, literally, and fills every gap with a naive guess that passes the
  public tests. In a broken project it repairs symptoms unless it is told the
  rule. It never says that something is missing. It knows a rule by patterns and
  by likeness to example sentences (`likeness.js`), so everyday words are fine.
  A report copied from the project's own files gets a question back: finding the
  cause is the learner's job.
* `report.html?p=<slug>` is the report: code behavior (50 points, from the
  hidden tests), code quality (20), judgment and direction (10), first-hand
  verification (10) and design reasoning (10), followed by how an assessor would
  read the session, the changes and the transcript. `assets/studio/grade.js`
  has the scoring.
* `projects/<slug>/` is the source of a project, and `assets/projects/` what
  the site loads. [projects/README.md](projects/README.md) explains how to
  write one.

## Exercises

* `project.html?ex=<slug>` opens an exercise in the same workspace, with the same
  agent, terminal and clock. `assets/studio/kinds.js` has what is different.
* `BUGS.md` lists the tickets: one for each bug, with its failing test and two
  hints. `QUESTIONS.quiz` asks how the code works. `assets/studio/exercise.js`
  draws both.
* `report.html?ex=<slug>` is the report. Code behavior is about the bugs, and each
  has two tests: the one from its ticket, and a hidden one with other values. The
  quiz takes the place of design reasoning, and a hint costs one point.
* `exercises/<slug>/` is the source of an exercise, and `assets/exercises/` what
  the site loads.
* Exercises use pytest. `projects/_lib/pytestlike.py` is a small one for the
  browser, and the build compares it with the real one.

### Adding or changing an exercise

1. `exercises/<slug>/` holds the program with its bugs, `main.py`, `conftest.py`,
   `tests/`, and these three:

   ```
   exercise.json          the task, its rules, the quiz, and the bugs: ticket, hints, fix, pattern
   agent.py               what Rookie knows: the functions, and the rule behind every bug
   hidden/test_hidden.py  one more test for every bug, called test_<bug id>
   ```

2. Run `python3 bug-bash/tools/build_exercises.py`. It checks that:
   * the program fails exactly the tests that its bugs name;
   * with one bug left, exactly the two tests of that bug fail;
   * with every fix, all tests pass and the code gets full marks for quality;
   * the real pytest gives the same results.
3. Run `node bug-bash/tools/check_studio.mjs <slug>`, which talks to Rookie about
   every function and every rule.
4. Run `python3 bug-bash/tools/build_patterns.py`, and commit what both builds
   wrote to `assets/`.

## Bug patterns

* `patterns.html` is the overview and `patterns.html#<id>` one pattern: what you
  notice, the test that shows it, an example in four steps, two problems with an
  editor, and the exercises and projects where the pattern comes back.
* A solution opens in a box of its own, never in the editor, and it isn't on the
  page before its button is pressed. For an exercise or a project it is made from
  that program's own data: the code without the one rule, and with it.
* `patterns/<id>.py` is the source of a pattern and `patterns/order.py` the list
  of groups. `assets/patterns/index.js` and `all.json` are generated.
* `projects/_lib/practice.py` runs the checks, in the browser and in the build.
  It is part of `assets/projects/lib.json`, which `tools/build_projects.py`
  writes.

### Adding or changing a pattern

1. Edit `patterns/<id>.py`. The last line of a check says what has to come out:
   `call == value` or `call raises SomeError`. `at_once(f, g)` runs two calls as
   if two people had made them at the same moment, and gives back both results.
   `fix` lists the pieces to replace. Lines have at most 78 characters.
   `rules` names one to four projects as `<slug>:<rule>`. An exercise belongs to
   a pattern if one of its bugs has one of the pattern's `tags`.
2. Run `python3 bug-bash/tools/build_patterns.py`. It checks that every broken
   program passes at least one check and fails another, that every solution
   passes all of them, that every pattern has at least one exercise and one
   project, and that every exercise and every project has a pattern.
3. Commit the regenerated files in `assets/patterns/`.
