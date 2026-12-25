/* What only an exercise has: a ticket with hints for every bug, and a few
 * questions about the code. Both are files that look like more than text. */
import { inline } from "./markdown.js";
import { outline } from "./code.js";
const { escapeHtml } = window.BugBash;

const HINT_COST = 1;
const NEXT = ["", "second", "third", "last"];

/* The function behind a test name such as "test_total[3-dogs]". */
export const bare = (name) => name.replace(/\[.*$/s, "");

/* Whoever writes a quiz tends to put the right answer in the same place. So
 * the options are shown in another order, always the same for one question. */
export function order(question) {
  let seed = 2166136261;
  for (const c of question.q) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  const all = question.options.map((_, i) => i);
  for (let i = all.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

export class Exercise {
  /* hooks: {redraw(path), changed()} */
  constructor({ project, secret, session, root, hooks }) {
    Object.assign(this, { project, secret, session, hooks, data: session.data });
    this.documents = { "BUGS.md": (el) => this.drawBugs(el), [session.kind.sheet]: (el) => this.drawQuiz(el) };
    this.lines = Object.fromEntries(project.files.filter((f) => f.path.startsWith("tests/")).flatMap((f) => outline(f.text).map((o) => [`${f.path} ${o.name}`, o.line])));
    root.addEventListener("click", (e) => {
      const hint = e.target.closest("[data-hint]"), option = e.target.closest("[data-option]");
      if (hint) this.giveHint(hint.dataset.hint);
      else if (option) this.choose(+option.dataset.question, +option.dataset.option);
    });
  }

  /* ------------------------------------------------------------- the bugs */
  bugOf(test) { return this.project.bugs.findIndex((b) => b.place === test.file && b.test === bare(test.name)); }
  isFixed(bug) { return this.data.fixed.includes(bug.id); }
  get allFixed() { return this.project.bugs.every((b) => this.isFixed(b)); }

  /* Takes note of which bugs are gone. Only a test that ran can tell. */
  record(tests) {
    const { data, project } = this;
    for (const bug of project.bugs) {
      const own = tests.filter((t) => t.file === bug.place && (t.broken || bare(t.name) === bug.test));
      if (!own.length) continue;
      data.fixed = data.fixed.filter((id) => id !== bug.id);
      if (own.every((t) => t.status === "passed")) data.fixed.push(bug.id);
    }
    this.hooks.redraw("BUGS.md");
  }

  /* "Bug 2" on the test of a bug, and a warning on one that worked before. */
  tag(test, failed) {
    const n = this.bugOf(test);
    if (n >= 0) return `<span class="tag bug">Bug ${n + 1}</span>`;
    const given = `${test.file} ${test.cls ? `${test.cls}.` : ""}${bare(test.name)}` in this.lines;
    return failed && given ? '<span class="tag regress">was passing</span>' : "";
  }

  giveHint(id) {
    this.data.hints[id] = Math.min(2, (this.data.hints[id] || 0) + 1);
    this.session.log("hint", { bug: id });
    this.hooks.changed("BUGS.md");
  }

  drawBugs(el) {
    const { bugs } = this.project, done = bugs.filter((b) => this.isFixed(b)).length;
    el.innerHTML = `<div class="sheet"><h1>Bugs</h1>
      <p class="muted">${this.allFixed ? "Every ticket is closed. Submit, and your report shows how the code does with other values."
    : `One ticket for each bug. It closes when its test passes. Closed so far: ${done} of ${bugs.length}.`}</p>
      ${bugs.map((bug, i) => this.ticket(bug, i)).join("")}</div>`;
  }

  ticket(bug, i) {
    const { hints, explain, pattern } = this.secret.bugs[i], { lastRun } = this.data;
    const fixed = this.isFixed(bug), used = this.data.hints[bug.id] || 0;
    const [look, state] = fixed ? ["fixed", "Fixed"] : lastRun && lastRun.tests.length ? ["open", "Test fails"] : ["", "Not run yet"];
    return `<section class="ticket ${look}">
      <h2><span class="ic">${fixed ? "✓" : look ? "✕" : "○"}</span>Bug ${i + 1}: ${inline(bug.title)}<span class="state">${state}</span></h2>
      <p>${inline(bug.description)}</p>
      <p class="by"><a href="#" data-open="${escapeHtml(bug.place)}" data-line="${this.lines[`${bug.place} ${bug.test}`] || 1}">Open the test</a> <code>${escapeHtml(bug.test)}</code></p>
      ${hints.slice(0, used).map((text, n) => `<p class="hint"><b>Hint ${n + 1}</b> ${inline(text)}</p>`).join("")}
      ${fixed ? `<div class="explain"><b>What was wrong</b> ${inline(explain)} <a href="patterns.html#${pattern.id}" target="_blank" rel="noopener">See the pattern “${escapeHtml(pattern.name)}”</a></div>`
    : used < hints.length ? `<p class="ask-hint"><button class="btn small" data-hint="${bug.id}">Show hint ${used + 1} of ${hints.length}</button> <small>Costs ${HINT_COST} point.</small></p>` : ""}
    </section>`;
  }

  /* ------------------------------------------------------------- the quiz */
  tried(i) { return this.data.quiz[`q${i + 1}`] || []; }
  isRight(i) { return this.tried(i).includes(this.secret.quiz[i].answer); }
  get answered() { return this.project.quiz.filter((_, i) => this.isRight(i)).length; }

  choose(i, option) {
    if (this.isRight(i) || this.tried(i).includes(option)) return;
    this.data.quiz[`q${i + 1}`] = [...this.tried(i), option];
    this.hooks.changed(this.session.kind.sheet);
    // Drawing the sheet again took the focus away.
    const same = [...document.querySelectorAll(`[data-question="${i}"][data-option="${option}"]`)].find((b) => b.offsetParent);
    if (same) same.focus({ preventScroll: true });
  }

  drawQuiz(el) {
    el.innerHTML = `<div class="sheet"><h1>Questions about the code</h1>
      <p class="muted">Read the code, then pick an answer. This is 10 of the 100 points: a right first try counts in full, a second one half.</p>
      ${this.project.quiz.map((q, i) => this.question(q, i)).join("")}</div>`;
  }

  question(q, i) {
    const { answer, explain } = this.secret.quiz[i], tried = this.tried(i), right = this.isRight(i);
    const note = right ? `<b>${tried.length === 1 ? "Right" : `Right on the ${NEXT[tried.length - 1]} try`}.</b> ${inline(explain)}`
      : tried.length ? "Not that one. Look at the code again." : "";
    return `<section class="question"><p class="q"><b>Q${i + 1}</b> ${inline(q.q)}</p>
      ${order(q).map((n) => {
    const look = tried.includes(n) ? (n === answer ? "right" : "wrong") : "";
    return `<button class="option ${look}" data-question="${i}" data-option="${n}" ${right || look ? 'aria-disabled="true"' : ""}><span class="ic">${{ right: "✓", wrong: "✕" }[look] || ""}</span><span>${inline(q.options[n])}</span></button>`;
  }).join("")}
      <p class="q-explain ${right ? "good" : ""}" role="status">${note}</p></section>`;
  }
}
