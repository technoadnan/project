/* The pattern page. The overview lists the common bug patterns. Each pattern
 * has an example to follow, two problems to solve, and then the exercises and
 * the projects where it comes back.
 *
 * A solution opens in a box of its own when its button is pressed. It isn't in
 * the page before that, and it is never written into the editor. */
import { Editor } from "../studio/editor.js";
import { Python } from "../studio/python.js";
import { hunks } from "../studio/diff.js";
import { render } from "../studio/template.js";
import { fromBase64 } from "../studio/session.js";
import { KINDS, address } from "../studio/kinds.js";

const { load, save, escapeHtml, inlineMd, highlightPython, themeToggleHtml, applyTheme, markActive, ICONS } = window.BugBash;
const groups = window.BUGBASH_PATTERNS;
const order = groups.flatMap((g) => g.patterns.map((p) => ({ ...p, group: g.name })));
const known = Object.fromEntries([...window.BUGBASH_EXERCISES, ...window.BUGBASH_PROJECTS].map((e) => [e.slug, e]));
const fetched = (path) => fetch(new URL(path, import.meta.url)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
const contents = fetched("all.json");
contents.catch(() => {});    // shown when a pattern is opened
const $ = (id) => document.getElementById(id);

const EYE = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const MOVES = [
  ["Run it.", "Read what should come out and what did."],
  ["Guess the pattern.", "What you see often tells you which one it is."],
  ["Show it with one small test.", "Don't change anything before you're sure."],
  ["Fix the cause.", "Then run everything again."],
];

/* ------------------------------------------------------------- progress */
/* {step, problems: [{code, base, solved: "own" | "helped", seen}]} */
function progress(id) {
  const saved = load("pattern:" + id, null) || {};
  return { step: 0, ...saved, problems: [0, 1].map((i) => (saved.problems && saved.problems[i]) || {}) };
}
function change(id, edit) {
  const state = progress(id);
  edit(state);
  save("pattern:" + id, state);
}
const SOLVED = { own: "Solved", helped: "Solved after looking at the solution" };
const solvedIn = (p) => progress(p.id).problems.filter((q) => q.solved).length;
const allSolved = () => order.reduce((n, p) => n + solvedIn(p), 0);
const total = order.reduce((n, p) => n + p.problems, 0);

/* A saved edit only counts while the problem itself is still the same. */
function stamp(text) {
  let h = 5381;
  for (const c of text) h = (h * 33 + c.codePointAt(0)) >>> 0;
  return h.toString(36);
}

/* -------------------------------------------------------------- sidebar */
function renderSidebar(current) {
  const link = (p) => {
    const done = solvedIn(p);
    return `<a href="#${p.id}" class="pt-link${p.id === current ? " on" : ""}"${p.id === current ? ' aria-current="page"' : ""}>${escapeHtml(p.name)}
      <span class="count${done === p.problems ? " all" : ""}">${done === p.problems ? "✓" : done ? `${done}/${p.problems}` : ""}</span></a>`;
  };
  const list = $("pt-nav"), scroll = list ? list.scrollTop : 0;
  $("sidebar").innerHTML = `
    <div class="side-top"><a class="brand" href="index.html"><span class="logo">${ICONS.bug}</span>Bug Bash</a>${themeToggleHtml()}</div>
    <a class="btn small pt-back" href="index.html">${ICONS.back}Projects and exercises</a>
    <nav class="card nav pt-nav" id="pt-nav" aria-label="Bug patterns">
      <a href="#"${current ? "" : ' class="on" aria-current="page"'}>${ICONS.shape}All patterns<span class="count">${order.filter((p) => solvedIn(p) === p.problems).length}/${order.length}</span></a>
      ${groups.map((g) => `<span class="nav-label">${escapeHtml(g.name)}</span>${g.patterns.map(link).join("")}`).join("")}
    </nav>`;
  applyTheme(document.documentElement.dataset.theme);
  $("pt-nav").scrollTop = scroll;
  const on = document.querySelector(".pt-link.on");
  if (on) {
    const top = on.offsetTop - $("pt-nav").offsetTop;
    if (top < $("pt-nav").scrollTop || top > $("pt-nav").scrollTop + $("pt-nav").clientHeight - 40) $("pt-nav").scrollTop = top - 120;
  }
}

/* ------------------------------------------------------------- overview */
let query = "";

function renderOverview() {
  document.title = "Bug patterns · Bug Bash";
  const next = order.find((p) => solvedIn(p) === 1) || order.find((p) => !solvedIn(p));
  const link = next && next.id + (progress(next.id).problems[0].solved ? "/2" : "");
  $("page").innerHTML = `
    <section class="hero pt-hero">
      <div>
        <h1 id="top" tabindex="-1">Know the <em>pattern</em></h1>
        <p>Most bugs are old friends. See what each one looks like, follow it once step by step, and solve two problems. Then meet it again in an exercise and a project. So, what do you see?</p>
        <label class="search">${ICONS.search}<span class="sr-only">Search the patterns by what you see</span>
          <input id="q" type="search" placeholder="missing, twice, midnight…" autocomplete="off" value="${escapeHtml(query)}"></label>
      </div>
      <div class="card pt-moves">
        <h2>The same four steps every time</h2>
        <ol>${MOVES.map(([what, how]) => `<li><b>${what}</b> ${how}</li>`).join("")}</ol>
        ${next ? `<a class="btn primary" href="#${link}">${allSolved() ? "Go on with" : "Start with"} “${escapeHtml(next.name)}”</a>${allSolved() ? `<span class="pt-so-far">${allSolved()} of ${total} problems solved</span>` : ""}`
          : '<p class="pt-all">✓ You have solved every problem on this page.</p>'}
      </div>
    </section>
    <div id="list"></div>
    <p class="footnote">Code runs in your browser. Python is about 10 MB and loads with your first problem. Your progress is saved in this browser only.</p>`;
  renderList();
  $("q").addEventListener("input", (e) => { query = e.target.value; renderList(); });
}

function renderList() {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const hits = (text) => words.filter((w) => text.toLowerCase().includes(w)).length;
  const fits = (p) => hits([p.name, p.idea, p.group, ...p.clues, ...p.tags].join(" ")) === words.length;
  const shown = groups.map((g) => ({ ...g, patterns: g.patterns.filter((p) => fits({ ...p, group: g.name })) })).filter((g) => g.patterns.length);
  $("list").innerHTML = shown.length ? shown.map((g) => `
    <section class="pt-group">
      <div class="section-head"><h2>${escapeHtml(g.name)}</h2></div>
      <div class="pt-grid">${g.patterns.map((p) => {
        const clue = [...p.clues].sort((a, b) => hits(b) - hits(a))[0], state = progress(p.id).problems, done = solvedIn(p);
        return `<a class="pt-card" href="#${p.id}">
          <h3>${escapeHtml(p.name)}</h3>
          <p>${inlineMd(clue)}</p>
          <span class="foot">${state.map((q) => `<i class="${q.solved || ""}" title="${SOLVED[q.solved] || "Not solved yet"}"></i>`).join("")}${done === p.problems ? "Solved" : `${done} of ${p.problems} solved`}</span>
        </a>`;
      }).join("")}</div>
    </section>`).join("")
    : `<p class="empty-search">No pattern fits “${escapeHtml(query.trim())}”. Try one word for what you see, such as <code>missing</code>, <code>twice</code> or <code>midnight</code>.</p>`;
}

/* ---------------------------------------------------------- code pieces */
/* Highlighted source, one entry per line. A text over several lines is closed
 * and opened again at every line end. */
function codeLines(code) {
  let open = "";
  return highlightPython(code.replace(/\n$/, "")).split("\n").map((line) => {
    const html = open + line;
    const last = html.lastIndexOf("<span");
    open = last > html.lastIndexOf("</span>") ? html.slice(last, html.indexOf(">", last) + 1) : "";
    return open ? html + "</span>" : html;
  });
}

const windowBar = (file, more = "") => `<div class="win-bar"><span class="dots"><i></i><i></i><i></i></span><span class="win-tab">${escapeHtml(file)}</span>${more}</div>`;

/* What changes, with three lines around it, and why. */
function solutionHtml(file, before, after, why) {
  const old = codeLines(before), now = codeLines(after);
  const parts = hunks(before, after, 3).map(({ lines }) => {
    const empty = (l) => l.t === " " && !l.text.trim();
    while (empty(lines[0])) lines.shift();
    while (empty(lines[lines.length - 1])) lines.pop();
    return lines.map((l) => {
      const [kind, sign] = { "+": ["add", "+"], "-": ["del", "−"], " ": ["", ""] }[l.t];
      return `<div class="pt-dl ${kind}"><i>${sign}</i><span>${(l.t === "+" ? now[l.b - 1] : old[l.a - 1]) || " "}</span></div>`;
    }).join("");
  });
  return `<div class="pt-solution">
    <div class="pt-diff">${windowBar(file, '<span class="pt-key"><b class="del">−</b> old <b class="add">+</b> new</span>')}
      <div class="pt-lines"><div>${parts.join('<div class="pt-dl gap"><i></i><span>⋯</span></div>')}</div></div></div>
    <p><b>Why</b> ${inlineMd(why)}</p>
  </div>`;
}

/* The checks and, once they have run, what they gave. */
const lineLink = (n) => (n ? ` <button class="link-btn" data-line="${n}">line ${n}</button>` : "");

function checksHtml(rows, ran, line = lineLink) {
  const twoAtOnce = rows.some((r) => (r.setup + r.call).includes("at_once("));
  return `<ul class="pt-checks">${rows.map((r) => {
    const code = `${r.setup ? `<span class="setup">${escapeHtml(r.setup)}\n</span>` : ""}${highlightPython(r.call)}`;
    const want = `<dt>${r.raises ? "should raise" : "should give"}</dt><dd><code>${escapeHtml(r.want)}</code></dd>`;
    const got = r.endless ? `<dt>never ends</dt><dd><code>${escapeHtml(r.got)}</code>${line(r.line)}</dd>`
      : `<dt>${r.error ? "raised" : "gave"}</dt><dd><code>${escapeHtml(r.got)}</code>${line(r.line)}</dd>`;
    const state = !ran ? "new" : r.ok ? "ok" : "bad";
    return `<li class="${state}">
      <span class="mark" role="img" aria-label="${{ new: "not run yet", ok: "passes", bad: "fails" }[state]}">${{ new: "•", ok: "✓", bad: "✕" }[state]}</span>
      <div><pre>${code}</pre><dl>${want}${state === "bad" ? got : ""}</dl>
        ${ran && r.printed ? `<pre class="printed">${escapeHtml(r.printed)}</pre>` : ""}</div></li>`;
  }).join("")}</ul>
  ${twoAtOnce ? '<p class="pt-note"><code>at_once(f, g)</code> calls two functions as if two people did it at the same moment. It tries every point where the second can cut in, and shows the first result that is wrong.</p>' : ""}`;
}

/* ---------------------------------------------------------- one pattern */
let view = null;      // {p, c, tab, editor, open, rows, ran, error, busy}
let python = null;
let pyState = "";

function renderPattern(p, c, tab) {
  document.title = `${p.name} · Bug patterns`;
  const index = order.indexOf(p), before = order[index - 1], after = order[index + 1];
  view = { p, c, tab };
  $("page").innerHTML = `
    <nav class="dash-top pt-crumbs" aria-label="Where you are"><a href="#">Bug patterns</a><span>/</span><span>${escapeHtml(p.group)}</span></nav>
    <header class="pt-head">
      <h1 id="top" tabindex="-1">${escapeHtml(p.name)}</h1>
      <p>${inlineMd(p.idea)}</p>
    </header>
    <section class="pt-know">
      <div class="card"><h2>What you notice</h2><ul>${p.clues.map((clue) => `<li>${inlineMd(clue)}</li>`).join("")}</ul></div>
      <div class="card pt-test"><h2>The test that shows it</h2><p>${inlineMd(c.test)}</p></div>
    </section>
    <section id="follow">
      <div class="section-head"><h2>Follow it once</h2></div>
      <p class="section-note">${inlineMd(c.example.story)}</p>
      <div class="pt-follow">
        <div>
          <div class="card pt-window">${windowBar(c.example.file)}<div class="pt-code" id="example-code"></div></div>
          <div id="example-checks"></div>
        </div>
        <ol class="pt-steps" id="steps"></ol>
      </div>
      <div class="pt-box" id="box-example"></div>
    </section>
    <section id="solve">
      <div class="section-head"><h2>Now you</h2><div class="kinds" role="group" aria-label="Problem" id="tabs"></div></div>
      <div class="pt-work">
        <div class="pt-story" id="story"></div>
        <div class="card pt-window pt-editor">
          <div id="editor-bar"></div>
          <div class="editor" id="editor"><div class="editor-inner">
            <pre class="gutter" id="gutter" aria-hidden="true"></pre>
            <div class="code"><pre id="highlight" aria-hidden="true"></pre>
              <textarea id="source" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Your code" aria-describedby="leave"></textarea></div>
          </div></div>
          <div class="pt-run"><button class="btn go" id="run">${ICONS.play}Run</button><span class="kbd">Ctrl + Enter</span><span id="status" role="status"></span></div>
          <span class="sr-only" id="leave">Press Escape, then Tab, to leave the editor.</span>
        </div>
        <div id="checks"></div>
      </div>
      <div class="pt-help" id="help"></div>
      <div id="hint"></div>
      <div class="pt-box" id="box-problem"></div>
    </section>
    ${placesHtml(c)}
    <nav class="pt-more" aria-label="More patterns">
      ${before ? `<a class="card" href="#${before.id}"><small>Before</small>${escapeHtml(before.name)}</a>` : '<a class="card" href="#"><small>Back to</small>All patterns</a>'}
      ${after ? `<a class="card next" href="#${after.id}"><small>Next pattern</small>${escapeHtml(after.name)}</a>` : '<a class="card next" href="#"><small>Back to</small>All patterns</a>'}
    </nav>`;
  view.editor = new Editor({ box: $("editor"), onInput: keep, onCursor() {} });
  $("editor").addEventListener("focusin", wakePython);
  renderSteps();
  renderProblem();
}

function renderSteps() {
  const { p, c: { example: e }, open } = view, { step } = progress(p.id);
  const lines = codeLines(e.code), numbered = (i) => `<span class="n">${i + 1}</span><span>${lines[i] || " "}</span>`;
  const next = `<button class="btn small" data-next>Next step</button>`;
  const steps = [
    ["Run it", `<p>${inlineMd(e.look)}</p>`],
    ["Guess the pattern", `<p>${inlineMd(e.suspect.text)}</p>
      <div class="pt-code pt-narrow"><div>${e.suspect.lines.map((n) => `<div class="demo-line hl">${numbered(n - 1)}</div>`).join("")}</div></div>`],
    ["Show it with a small test", `<p>${inlineMd(e.test.text)}</p>
      <div class="pt-tries">${e.test.tries.map(([code, gives]) => `<pre>${highlightPython(code)}\n<b>${escapeHtml(gives)}</b></pre>`).join("")}</div>`],
    ["Fix the cause", `<p>Which line would you change, and how? Decide first, then compare.</p>${buttonHtml("example", open)} <button class="link-btn" data-again>Start again</button>`],
  ];
  $("steps").innerHTML = steps.map(([title, body], i) => `
    <li class="${i < step ? "done" : i === step ? "on" : "later"}"${i === step ? ' aria-current="step"' : ""}>
      <h3>${title}</h3>${i <= step ? body : ""}${i === step && i < 3 ? next : ""}</li>`).join("");
  const marked = step === 1 || step === 2 || (step === 3 && !open) ? e.suspect.lines : [];
  $("example-code").innerHTML = `<div>${lines.map((_, i) => `<div class="demo-line${marked.includes(i + 1) ? " hl" : ""}">${numbered(i)}</div>`).join("")}</div>`;
  const fixed = step === 3 && open;
  $("example-checks").innerHTML = `<h3 class="pt-count">${fixed ? "With the solution, all checks pass" : `${e.rows.filter((r) => r.ok).length} of ${e.rows.length} checks pass`}</h3>
    ${checksHtml(e.rows.map((r) => ({ ...r, ok: r.ok || fixed })), true, (n) => (n ? ` in line ${n}` : ""))}`;
  showSolution("example", fixed);
}

/* ------------------------------------------------------------ solutions */
function buttonHtml(id, open) {
  return `<button class="btn pt-solve" data-solution="${id}" aria-expanded="${!!open}" aria-controls="box-${id}">${EYE}${open ? "Hide solution" : "Solution"}</button>`;
}

function showSolution(id, open) {
  const { c, tab } = view, { file, code, solution, why } = id === "example" ? c.example : c.problems[tab];
  $("box-" + id).innerHTML = open ? solutionHtml(file, code, solution, why) : "";
}

/* What an exercise or a project looks like without this one thing, and with it. */
async function placeSolution(sort, { slug, id }) {
  const item = await fetched(`../${sort}/${slug}.json`), secret = JSON.parse(fromBase64(item.secret));
  const units = item.units.map((u) => u.id), right = Object.fromEntries(secret.rules.map((r) => [r.id, "on"]));
  const code = (tree, state) => render(tree, units, { ...right, [id]: state });
  const [file, tree] = Object.entries(secret.templates).find(([, t]) => code(t, "off") !== code(t, "on"));
  const rule = secret.rules.find((r) => r.id === id), bug = (secret.bugs || [])[(item.bugs || []).findIndex((b) => b.id === id)];
  return solutionHtml(file, code(tree, "off"), code(tree, "on"), bug ? bug.explain : `The old code ${rule.naive}. The new code ${rule.say}.`);
}

async function togglePlace(id, open) {
  const [sort, i] = id.split("-"), box = $("box-" + id);
  box.innerHTML = open ? '<p class="pt-loading">Loading…</p>' : "";
  if (!open) return;
  const html = await placeSolution(sort, view.c[sort][i]).catch(() => '<p class="pt-loading">The solution could not be loaded. Check your connection, then close and open it again.</p>');
  if (box.innerHTML) box.innerHTML = html;    // unless it was closed again
}

async function toggleSolution(button) {
  const id = button.dataset.solution, open = button.getAttribute("aria-expanded") !== "true";
  if (id === "example") {
    view.open = open;
    renderSteps();
  } else {
    button.outerHTML = buttonHtml(id, open);
    if (id === "problem" && open) change(view.p.id, (s) => { s.problems[view.tab].seen = true; });
    if (id === "problem") showSolution(id, open);
  }
  document.querySelector(`[data-solution="${id}"]`).focus({ preventScroll: true });
  if (id.includes("-")) await togglePlace(id, open);
  if (open && $("box-" + id)) $("box-" + id).scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/* ------------------------------------------------------------- problems */
function renderTabs() {
  const { problems } = progress(view.p.id);
  $("tabs").innerHTML = view.c.problems.map((q, i) => `<button data-tab="${i}" class="${i === view.tab ? "on" : ""}" aria-pressed="${i === view.tab}">
    ${problems[i].solved ? `<i class="pt-done ${problems[i].solved}" title="${SOLVED[problems[i].solved]}">✓</i>` : ""}${escapeHtml(q.title)}</button>`).join("");
}

function renderProblem() {
  const { p, c, tab, editor } = view, q = c.problems[tab], saved = progress(p.id).problems[tab];
  Object.assign(view, { rows: q.rows, ran: false, error: null });
  const code = saved.base === stamp(q.code) && typeof saved.code === "string" ? saved.code : q.code;
  renderTabs();
  $("story").innerHTML = `<h3>${escapeHtml(q.title)} <span class="pill ${q.level}">${q.level}</span></h3><p>${inlineMd(q.story)}</p>`;
  $("editor-bar").innerHTML = windowBar(q.file, `<span class="spacer"></span><button class="btn small ghost${code === q.code ? " hidden" : ""}" id="reset">Start over</button>`);
  $("help").innerHTML = `<span>Stuck?</span><button class="btn" data-hint aria-expanded="false" aria-controls="hint">Hint</button>${buttonHtml("problem", false)}`;
  $("hint").innerHTML = "";
  showSolution("problem", false);
  editor.show(`${tab}/${q.file}`, code, false);
  editor.restore();
  renderChecks();
}

function renderChecks() {
  const { c, tab, rows, ran, error } = view, q = c.problems[tab];
  const good = ran && !error && rows.every((r) => r.ok), n = rows.filter((r) => r.ok).length;
  const after = order[order.indexOf(view.p) + 1];
  const onward = tab === 0 ? `<button class="btn small go" data-tab="1">Next problem</button>`
    : after ? `<a class="btn small go" href="#${after.id}">Next pattern: ${escapeHtml(after.name)}</a>` : `<a class="btn small go" href="#">All patterns</a>`;
  $("checks").innerHTML = `
    ${error ? `<div class="pt-broken"><b>The code can't start.</b> <code>${escapeHtml(error.message)}</code>${lineLink(error.line)}</div>` : ""}
    ${good ? `<div class="pt-good"><p><b>Solved.</b> Say in one sentence what was wrong, then compare it with the solution.</p>${onward}</div>` : ""}
    <h4 class="pt-count">${!ran || error ? `${q.rows.length} checks` : `${n} of ${rows.length} checks pass`}</h4>
    ${checksHtml(ran && !error ? rows : q.rows, ran && !error)}`;
}

function keep(_, text) {
  const { p, c, tab } = view, q = c.problems[tab];
  $("reset").classList.toggle("hidden", text === q.code);
  change(p.id, (s) => {
    if (text === q.code) { delete s.problems[tab].code; delete s.problems[tab].base; }
    else Object.assign(s.problems[tab], { code: text, base: stamp(q.code) });
  });
}

function status(text, kind = "") {
  const el = $("status");
  if (el) { el.textContent = text; el.className = kind; }
}

function wakePython() {
  python = python || new Python((state) => {
    pyState = state;
    if (view && view.busy) status(state === "ready" ? "Running…" : "Loading Python…");
  });
  return python;
}

async function run() {
  const here = view;
  if (!here || here.busy) return;
  const q = here.c.problems[here.tab], tab = here.tab, code = here.editor.area.value;
  here.busy = true;
  $("run").disabled = true;
  status(pyState === "ready" ? "Running…" : "Loading Python, about 10 MB the first time…");
  const { value, error, timeout } = await wakePython().call("practice", { file: q.file, code, checks: q.checks });
  here.busy = false;
  const good = value && !value.error && value.rows.every((r) => r.ok);
  if (good) {
    change(here.p.id, (s) => { const own = s.problems[tab]; own.solved = own.solved || (own.seen ? "helped" : "own"); });
    markActive();
    renderSidebar(view && view.p.id);
  }
  if (view !== here) return;
  $("run").disabled = false;
  renderTabs();
  if (here.tab !== tab) return status("");
  if (timeout) return status("Stopped after 15 seconds. Is there a loop that never ends?", "bad");
  if (error) return status(error, "bad");
  Object.assign(here, { rows: value.rows, error: value.error, ran: true });
  renderChecks();
  const failed = value.rows.filter((r) => !r.ok).length;
  status(value.error ? "The code can't start." : good ? "All checks pass." : `${failed} of ${value.rows.length} fail.`, good ? "good" : "bad");
}

/* --------------------------------------------------------------- places */
const NOTES = {
  exercises: "A small program with two or three bugs. This is one of them, and it has a ticket and a failing test.",
  projects: "A bigger program with a README full of rules. This is one of them, and only the report tells you whether you got it right.",
};

/* How it went: a bug that is fixed, or a rule that the last report counts as kept or missed. */
function standing({ slug, id }) {
  const { fixed } = load("project:" + slug, null) || {}, { met, missed } = (load("report:" + slug, null) || {}).behaviour || {};
  if (Array.isArray(fixed) && fixed.includes(id)) return '<span class="ok">✓ Fixed</span>';
  if (Array.isArray(met) && met.includes(id)) return '<span class="ok">✓ Right in your last report</span>';
  if (Array.isArray(missed) && missed.some((r) => r && r.id === id)) return '<span class="bad">✕ Missed in your last report</span>';
  return "";
}

function placesHtml(c) {
  const group = ([sort, title, kind]) => `<div class="pt-places">
    <h3>${c[sort].length === 1 ? title : title + "s"}</h3>
    <p>${NOTES[sort]}</p>
    ${c[sort].map((place, i) => `<article class="card pt-place"><div class="top">
        <div><h4>${escapeHtml(known[place.slug].title)} <span class="pill ${known[place.slug].difficulty}">${known[place.slug].difficulty}</span>${standing(place)}</h4>
          <p>${inlineMd(place.text)}</p></div>
        <a class="btn" href="${address("project", kind, place.slug)}">Open the ${kind.word}</a>${buttonHtml(`${sort}-${i}`, false)}</div>
      <div class="pt-box" id="box-${sort}-${i}"></div></article>`).join("")}
  </div>`;
  return `<section id="places">
    <div class="section-head"><h2>Now in a whole program</h2></div>
    ${[["exercises", "Exercise", KINDS.exercise], ["projects", "Project", KINDS.project]].map(group).join("")}
  </section>`;
}

/* --------------------------------------------------------------- events */
document.addEventListener("click", (e) => {
  const at = (selector) => e.target.closest(selector);
  let hit;
  if ((hit = at("[data-solution]"))) toggleSolution(hit);
  else if (at("[data-next]")) {
    change(view.p.id, (s) => { s.step = Math.min(3, s.step + 1); });
    renderSteps();
    const button = document.querySelector("#steps .on button");
    if (button) button.focus({ preventScroll: true });
    document.querySelector("#steps .on").scrollIntoView({ block: "nearest", behavior: "smooth" });
  } else if (at("[data-again]")) {
    change(view.p.id, (s) => { s.step = 0; });
    view.open = false;
    renderSteps();
    document.querySelector("#steps .on button").focus({ preventScroll: true });
    $("follow").scrollIntoView({ block: "start", behavior: "smooth" });
  } else if ((hit = at("[data-tab]"))) {
    view.tab = +hit.dataset.tab;
    history.replaceState(null, "", `#${view.p.id}${view.tab ? "/" + (view.tab + 1) : ""}`);
    renderProblem();
    status("");
    $("tabs").children[view.tab].focus({ preventScroll: true });
    $("solve").scrollIntoView({ block: "start", behavior: "smooth" });
  } else if ((hit = at("[data-hint]"))) {
    const open = hit.getAttribute("aria-expanded") !== "true";
    hit.setAttribute("aria-expanded", open);
    $("hint").innerHTML = open ? `<div class="hint"><b>Hint</b> ${inlineMd(view.c.problems[view.tab].hint)}</div>` : "";
  } else if ((hit = at("[data-line]"))) {
    view.editor.reveal(+hit.dataset.line);
    $("editor").scrollIntoView({ block: "nearest", behavior: "smooth" });
  } else if (at("#reset")) {
    const q = view.c.problems[view.tab];
    view.editor.rewrite(q.code);
    Object.assign(view, { rows: q.rows, ran: false, error: null });
    renderChecks();
    status("");
    view.editor.focus();
  } else if (at("#run")) run();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && view) { e.preventDefault(); run(); }
});

/* ---------------------------------------------------------------- route */
async function route(first) {
  const [id, number] = location.hash.slice(1).split("/");
  const p = order.find((x) => x.id === id);
  view = null;
  renderSidebar(p && p.id);
  if (!p) renderOverview();
  else {
    const all = await contents.catch(() => null);
    if (location.hash.slice(1).split("/")[0] !== id) return;
    if (!all) { $("page").innerHTML = '<p class="empty-search">The patterns could not be loaded. Check your connection and reload the page.</p>'; return; }
    renderPattern(p, all[id], number === "2" ? 1 : 0);
  }
  if (p && number) $("solve").scrollIntoView();
  else if (first !== true) { window.scrollTo(0, 0); $("top").focus({ preventScroll: true }); }
}
window.addEventListener("hashchange", route);
route(true);
