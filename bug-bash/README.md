# Bug Bash

Practise interview-style debugging: find and fix the bugs in a small Python
project, one failing test at a time. Runs entirely in the browser (Pyodide in
a Web Worker), so it works on GitHub Pages with no backend.

* `index.html`: the exercise catalog (easy / medium / hard).
* `play.html?ex=<slug>`: the workspace. A Task tab holds the spec (rules, example, files); Steps holds code comprehension and the bug fixes. Panes can be resized by dragging (double-click a divider to reset).
* `exercises/<slug>/`: each exercise is a real Python project (with the bugs in it) plus `exercise.json` (spec, brief, quiz, bugs with pattern tags, hints, fixes).
* `tools/build.py`: verifies every exercise with real pytest and writes `assets/exercises.js`.

## Adding or changing an exercise

1. Edit the project files and `exercise.json` under `exercises/<slug>/`.
2. Run `python3 bug-bash/tools/build.py`. For each exercise it checks that:
   * the shipped code fails exactly the tests named by its bugs;
   * with only one bug left in, only that bug's test fails;
   * with every fix applied, all the tests pass.
3. Commit the regenerated `assets/exercises.js`.
