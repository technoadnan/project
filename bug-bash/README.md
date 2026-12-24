# Bug Bash

Practise interview-style debugging: find and fix the bugs in a small Python
project, one failing test at a time. Runs entirely in the browser (Pyodide in
a Web Worker), so it works on GitHub Pages with no backend.

* `index.html`: the exercise catalog (easy / medium / hard).
* `play.html?ex=<slug>`: the workspace, laid out like a code editor. The activity bar on the left opens and closes the Question pane (Task spec and Steps), the Explorer (Ctrl/Cmd+B) and the Test results panel (Ctrl/Cmd+J). Drag a divider to resize a pane, drag it to the edge to close it, double-click it to reset. Below 1000px the Explorer, and below 760px the Question pane, open as drawers over the editor.
* `exercises/<slug>/`: each exercise is a real Python project (with the bugs in it) plus `exercise.json` (spec, brief, quiz, bugs with pattern tags, hints, fixes).
* `tools/build.py`: verifies every exercise with real pytest and writes `assets/exercises.js`.

## Adding or changing an exercise

1. Edit the project files and `exercise.json` under `exercises/<slug>/`.
2. Run `python3 bug-bash/tools/build.py`. For each exercise it checks that:
   * the shipped code fails exactly the tests named by its bugs;
   * with only one bug left in, only that bug's test fails;
   * with every fix applied, all the tests pass.
3. Commit the regenerated `assets/exercises.js`.
