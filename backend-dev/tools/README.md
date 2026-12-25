# Backend Dev: build tools

Everything here runs offline against files in this folder. The site itself is static: these scripts only regenerate files under `assets/`.

The Markdown sources live in `_exercises/` and `_recall/`. The leading underscore keeps GitHub Pages (Jekyll) from treating them as pages: their Python code is full of doubled curly braces (f-strings), which Jekyll reads as template tags, and one bad tag fails the whole site build. For the same reason, never write two opening curly braces, or a curly brace followed by a percent sign, in a Markdown file outside those folders, this README included. Keep any new Markdown source in an underscore folder too.

## Lessons: search index and lesson questions

```sh
python3 backend-dev/tools/build-content.py
```

Re-run after editing any `lessons/*.html`. Writes `assets/content.js`.

## Review deck: backend essentials

The flashcards on the Review page come from two places: the end-of-lesson questions (in `assets/content.js`, above) and `_recall/backend-essentials.md`, a hand-written deck of the questions every backend engineer should answer from memory.

```
# Topic title {#topic-id}
## The question {#card-id}
see: 05#caching        optional: lesson id and a section anchor in that lesson
**One-line answer in bold.** Then the details in Markdown (lists, `code`, tables).
```

```sh
python3 backend-dev/tools/build-recall.py
```

It checks that ids are unique and that every `see:` points at a real lesson and section, then writes `assets/recall-data.js`. Card ids are where review history is stored (`bd-srs` in the browser), so rename one only if you are happy to reset it.

Scheduling is SM-2 style (`BD.srs` in `assets/ui.js`): a new card goes to 1 day on Good, 4 on Easy; after that Good multiplies the interval by the card's ease (2.5 to start), Hard by 1.2, Easy by ease × 1.3; Again resets it and lowers the ease. A card counts as mastered once its next review is 21 or more days away.

## Practice exercises

Each exercise is one Markdown file in `_exercises/`:

```
---
id: rest-crud            # used in the URL: practice.html?ex=rest-crud
lesson: 11-rest-api      # lesson file name without .html
title: A complete CRUD resource
level: medium            # easy | medium | hard
kind: api                # api (FastAPI app) | py (plain Python)
mins: 25
summary: One line shown in lists.
---
Task text in Markdown (paragraphs, lists, `code`, fenced code, > quotes, pipe tables).

## Hints       one "- " bullet per hint, revealed one at a time
## Starter     a ```python block: what the learner starts from
## Solution    a ```python block: a reference answer
## Checks      a ```python block: test_* functions (see below)
## Try         optional ```http blocks: request presets for the Request tab
## Takeaway    shown once all checks pass
```

Checks are functions named `test_*` (plain or `async`), run by `assets/py/bdcheck.py`. The docstring's first line is the label the learner sees; without one, the name is used. A check asks for what it needs by parameter name, and every check gets a fresh copy of `main.py`, so state never leaks between checks:

| Parameter | What it gets |
|---|---|
| `m` | the learner's `main.py`, freshly loaded |
| `app` | `m.app` |
| `c` | an `httpx.AsyncClient` wired straight into `app`, no network (it does not run the lifespan) |

Also in scope inside checks, with no import needed: `client_for(app)`, `lifespan(app)` (runs startup and shutdown), `raises(Exc, fn, ...)`, `araises(Exc, coro)`, `captured()` (collects printed output) and `Problem`. A check may wait up to 4 seconds. If the code keeps Python busy (a `while True:` loop, say), the page stops it and restarts Python.

Build and verify:

```sh
pip install "pydantic==2.10.6" "httpx==0.28.1" "anyio==4.9.0" "fastapi==0.128.0" "starlette==0.50.0"   # once, in a venv: the same stack the browser runs
cd backend-dev
python tools/build-exercises.py            # verify all, then write assets/practice-*.js
python tools/build-exercises.py --only 11  # verify only files or ids starting with 11; writes nothing
```

The build fails unless, for every exercise, the solution passes every check, the starter loads and fails at least one, and there are at least two checks.

## Python in the browser

`assets/py-worker.js` runs [Pyodide](https://pyodide.org) 0.28.3 (Python 3.13) from cdn.jsdelivr.net in a Web Worker. It uses Pyodide's own builds of pydantic, httpx and anyio. FastAPI and Starlette are pure Python, so their wheels are kept in `assets/py/`:

```sh
pip download --no-deps -d backend-dev/assets/py fastapi==0.128.0 starlette==0.50.0 annotated-doc==0.0.7
```

To change versions, update the wheel list (`WHEELS`) in `assets/practice.js`. Check them against Pyodide's pydantic version, then rebuild the exercises.

## Code editor

`assets/vendor/codemirror.min.js` is a CodeMirror 6 bundle exposed as `window.CM`. To rebuild it, export what `assets/practice.js` uses from an `entry.js`:

```js
export { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor, rectangularSelection, crosshairCursor, highlightSpecialChars, placeholder } from "@codemirror/view";
export { EditorState, Compartment } from "@codemirror/state";
export { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo } from "@codemirror/commands";
export { indentUnit, bracketMatching, foldGutter, foldKeymap, indentOnInput, syntaxHighlighting } from "@codemirror/language";
export { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap, completeFromList } from "@codemirror/autocomplete";
export { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
export { lintGutter, setDiagnostics } from "@codemirror/lint";
export { python, pythonLanguage } from "@codemirror/lang-python";
export { classHighlighter } from "@lezer/highlight";
```

```sh
npm install @codemirror/view @codemirror/state @codemirror/commands @codemirror/language \
  @codemirror/autocomplete @codemirror/search @codemirror/lint @codemirror/lang-python @lezer/highlight esbuild
npx esbuild entry.js --bundle --minify --format=iife --global-name=CM --legal-comments=none --outfile=codemirror.min.js
```

Then put the one-line licence and version comment from the current file's first line back at the top.
