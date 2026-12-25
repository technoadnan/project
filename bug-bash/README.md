# Bug Bash

Interview practice in the browser, on GitHub Pages and without a backend:

* **33 projects**: a README with the rules, several files, public and hidden
  tests, an AI agent, and a report at the end. 21 are written from a spec and
  12 are broken and need repair.
* **11 exercises**: a small Python module with a few bugs, and one failing test
  for each of them.
* **31 bug patterns**: what gives each one away, an example to follow step by
  step, and two short problems. Every solution waits behind a button.

Python runs in [Pyodide](https://pyodide.org) in a Web Worker. Progress is kept
in the browser's local storage.

## Projects

* `project.html?p=<slug>` is the workspace: explorer, editor, test results,
  terminal and the agent. Every pane can be resized, closed and reopened
  (Ctrl/Cmd+B explorer, +J panel, +L agent, +Enter run).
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

* `play.html?ex=<slug>`: the workspace of an exercise. The activity bar on the left opens and closes the Question pane (Task spec and Steps), the Explorer (Ctrl/Cmd+B) and the Test results panel (Ctrl/Cmd+J). Drag a divider to resize a pane, drag it to the edge to close it, double-click it to reset. Below 1000px the Explorer, and below 760px the Question pane, open as drawers over the editor.
* `exercises/<slug>/`: each exercise is a real Python project (with the bugs in it) plus `exercise.json` (spec, brief, quiz, bugs with pattern tags, hints, fixes).
* `tools/build.py`: verifies every exercise with real pytest and writes `assets/exercises.js`.

### Adding or changing an exercise

1. Edit the project files and `exercise.json` under `exercises/<slug>/`.
2. Run `python3 bug-bash/tools/build.py`. For each exercise it checks that:
   * the shipped code fails exactly the tests named by its bugs;
   * with only one bug left in, only that bug's test fails;
   * with every fix applied, all the tests pass.
3. Commit the regenerated `assets/exercises.js`.

## Bug patterns

* `patterns.html` is the overview and `patterns.html#<id>` one pattern: what you
  notice, the test that shows it, an example in four steps, two problems with an
  editor, and the exercises and projects where the pattern comes back.
* A solution opens in a box of its own, never in the editor, and it isn't on the
  page before its button is pressed. This also goes for the bugs of the
  exercises. Projects are only linked, because their report covers them.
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
2. Run `python3 bug-bash/tools/build_patterns.py`. It checks that every broken
   program passes at least one check and fails another, that every solution
   passes all of them, and that the exercises and projects it points to exist.
3. Commit the regenerated files in `assets/patterns/`.
