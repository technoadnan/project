/* The workspace of a project or an exercise: wires the explorer, editor, panels,
 * agent and timer together, and turns a submission into a report. */
import { Python } from "./python.js";
import { fromAddress, address, home, everyBug } from "./kinds.js";
import { Session, fromBase64, saveReport, loadReport } from "./session.js";
import { Layout } from "./layout.js";
import { Groups } from "./groups.js";
import { Chat } from "./chat.js";
import { Exercise, bare } from "./exercise.js";
import { NAME } from "./agent.js";
import { inline } from "./markdown.js";
import { unified, counts } from "./diff.js";
import { outline } from "./code.js";
import { grade, fingerprint } from "./grade.js";
import * as shell from "./shell.js";

const { escapeHtml, themeToggleHtml, applyTheme, markActive, ICONS } = window.BugBash;
const $ = (id) => document.getElementById(id);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const svg = (d) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

const PY_ICON = '<svg class="py" viewBox="0 0 16 16" aria-hidden="true"><path d="M7.9 1C4.4 1 4.6 2.5 4.6 2.5v1.6h3.4v.5H3.3S1 4.3 1 7.9s2 3.4 2 3.4h1.2V9.6s-.1-2 2-2h3.4s1.9 0 1.9-1.9V3S11.8 1 7.9 1Zm-1.9 1.1a.6.6 0 1 1 0 1.2.6.6 0 0 1 0-1.2Z" fill="#4b8bbe"/><path d="M8.1 15c3.5 0 3.3-1.5 3.3-1.5v-1.6H8v-.5h4.7S15 11.7 15 8.1s-2-3.4-2-3.4h-1.2v1.7s.1 2-2 2H6.4s-1.9 0-1.9 1.9V13S4.2 15 8.1 15Zm1.9-1.1a.6.6 0 1 1 0-1.2.6.6 0 0 1 0 1.2Z" fill="#ffd43b"/></svg>';
const letter = (text, color) => `<svg class="py" viewBox="0 0 16 16" aria-hidden="true"><text x="8" y="12.5" text-anchor="middle" font-size="12" font-weight="700" font-family="ui-sans-serif, system-ui, sans-serif" fill="${color}">${text}</text></svg>`;
const ICON_FOR = [[/\.py$/, PY_ICON], [/\.md$/, letter("M", "#5aa2ff")], [/\.essay$/, letter("✎", "#f0b429")], [/\.quiz$/, letter("?", "#f0b429")], [/\.json$/, letter("{}", "#d7b45a")], [/./, letter("≡", "#8a90a3")]];
const iconFor = (path) => ICON_FOR.find(([re]) => re.test(path))[1];
const ACTIVITY = {
  files: { label: "Explorer (Ctrl+B)", icon: svg('<path d="M15 3H8a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7Z"/><path d="M15 3v4h4"/><path d="M4 7v13a1 1 0 0 0 1 1h10"/>') },
  panel: { label: "Tests and terminal (Ctrl+J)", icon: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>') },
  agent: { label: `${NAME}, the coding agent (Ctrl+L)`, icon: '<svg class="i" viewBox="0 0 24 24"><path d="M12 2.5c.6 5.6 3.9 8.9 9.5 9.5-5.6.6-8.9 3.9-9.5 9.5-.6-5.6-3.9-8.9-9.5-9.5 5.6-.6 8.9-3.9 9.5-9.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>' },
};

const { kind, slug } = fromAddress(location.search);
const response = slug ? await fetch(`assets/${kind.folder}/${slug}.json`).catch(() => null) : null;
if (!response || !response.ok) {
  location.replace(home(kind));
  throw new Error(`No ${kind.word} called ${slug}`);
}
const project = await response.json();
const secret = JSON.parse(fromBase64(project.secret));
const session = new Session(project);
session.onSave = (kept) => $("sb-storage").classList.toggle("hidden", kept);
const data = session.data;
const moduleOf = (path) => path.replace(/\.py$/, "").replace(/\//g, ".");
const publicNames = project.files.filter((f) => project.publicTests.includes(moduleOf(f.path)))
  .flatMap((f) => outline(f.text).filter((o) => /(^|\.)test_/.test(o.name)).map((o) => ({ name: o.name.split(".").pop(), file: f.path, line: o.line })));

document.title = `${project.title} · Bug Bash`;
$("back").innerHTML = ICONS.back;
$("back").href = home(kind);
$("back").title = `All ${kind.word}s`;
$("title").textContent = project.title;
$("level").textContent = project.difficulty;
$("level").classList.add(project.difficulty);
$("theme").innerHTML = themeToggleHtml();
applyTheme(document.documentElement.dataset.theme);
$("run").innerHTML = `${ICONS.play}Run`;
$("timer-reset").innerHTML = svg('<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v5h5"/>');
$("new-file").innerHTML = svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4M14 3l5 5v3M14 3v5h5M17 15v6M14 18h6"/>');

/* ---------------------------------------------------------------- python */
const python = new Python((status, detail) => {
  const el = $("py-status");
  el.className = "py-status " + { loading: "", ready: "ready", failed: "error" }[status];
  el.textContent = { loading: "Loading Python…", ready: `Python ${detail}`, failed: "Python failed to load" }[status];
  el.title = status === "failed" ? detail : "";
  $("run").disabled = $("submit").disabled = status !== "ready";
  if (status === "ready") $("sb-python").textContent = `Python ${detail}`;
  if (status === "failed") {
    data.shell.push({ cmd: "", out: `Python could not start: ${detail}\nCheck your connection and reload the page.\n`, code: 1 });
    showPanel("terminal");
  }
});

/* ---------------------------------------------------------- panes, editor */
const failing = () => (data.lastRun ? data.lastRun.tests.filter((t) => t.status === "failed" || t.status === "error").length : 0);
const layout = new Layout({ open: data.open, icons: ACTIVITY, onChange: () => session.save(), badge: (which) => (which === "panel" ? failing() : 0) });

let naming = false;    // while a new file is being named in the explorer
let saveTimer = null;
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => session.save(), 250);
}
window.addEventListener("pagehide", () => session.save());

const SHORTCUTS = [["Run the tests", "Ctrl + Enter"], ["Explorer", "Ctrl + B"], ["Tests and terminal", "Ctrl + J"], [NAME, "Ctrl + L"], ["Split the editor", "Ctrl + \\"]];

const exercise = project.exercise ? new Exercise({
  project, secret, session, root: $("groups"),
  hooks: {
    redraw: (path) => groups.redraw(path),
    changed(path) { session.save(); groups.redraw(path); },
  },
}) : null;

const groups = new Groups({
  root: $("groups"), session, icon: iconFor, documents: exercise ? exercise.documents : { [kind.sheet]: renderEssay },
  hooks: {
    edited() { saveSoon(); renderTree(); renderStatus(); },
    switched: () => renderTree(),
    cursor(line, column) { $("cursor").textContent = line ? `Ln ${line}, Col ${column}` : ""; },
    dragging() { if (layout.drawer) layout.toggle(layout.drawer, false); },
    empty: () => `<div><div class="big-logo">${ICONS.bug}</div><p>No file open. Start with ${[...new Set([...kind.tabs, "README.md"])].slice(-2).map((f) => `<a href="#" data-open="${f}">${f}</a>`).join(" and ")}.</p>
      <dl class="shortcuts">${SHORTCUTS.map(([what, keys]) => `<dt>${what}</dt><dd>${keys}</dd>`).join("")}</dl></div>`,
    reset(path) {
      const isNew = session.isNew(path);
      if (!confirm(isNew ? `Delete ${path}?` : `Undo all your changes to ${path}?`)) return;
      session.log("reset", { path });
      applyFiles({ [path]: isNew ? null : session.starter[path] });
    },
  },
});
const openFile = (id, line) => groups.open(id, line);

function applyFiles(files) {
  groups.write(files);
  renderStatus();
}

function renderEssay(doc) {
  if (doc.querySelector("textarea:focus")) return;
  const words = (t) => (t || "").trim().split(/\s+/).filter(Boolean).length;
  const count = (t) => (words(t) ? plural(words(t), "word") : "Not answered yet");
  doc.innerHTML = `<div class="essay"><h1>Reflection</h1>
    <p class="muted">Explain your decisions in your own words: what you chose, why, and what it costs. Two to five sentences each. This is 10 of the 100 points.</p>
    ${secret.questions.map((q, i) => `<label class="essay-q"><span><b>Q${i + 1}</b> ${inline(q.text)}</span>
      <textarea rows="6" data-q="q${i + 1}" placeholder="Your answer">${escapeHtml(data.answers[`q${i + 1}`] || "")}</textarea><small>${count(data.answers[`q${i + 1}`])}</small></label>`).join("")}</div>`;
  doc.querySelectorAll("textarea").forEach((area) => area.addEventListener("input", () => {
    data.answers[area.dataset.q] = area.value;
    area.nextElementSibling.textContent = count(area.value);
    saveSoon();
    renderTree();
    groups.redraw(kind.sheet);
  }));
}

/* --------------------------------------------------------------- explorer */

function renderTree() {
  const files = Object.keys(session.files());
  const row = (path, depth) => {
    const edited = session.text(path) !== session.starter[path];
    const badge = session.isLocked(path) ? `<span class="lock" title="Read-only">${ICONS.lock}</span>`
      : edited ? `<span class="mod" title="${session.isNew(path) ? "New" : "Edited"}">${session.isNew(path) ? "U" : "M"}</span>` : "";
    return `<button class="row file${path === session.openFile ? " active" : ""}${edited ? " edited" : ""}" style="--d:${depth}" data-path="${escapeHtml(path)}" title="${escapeHtml(path)}">
      ${iconFor(path)}<span class="name">${escapeHtml(path.split("/").pop())}</span>${badge}</button>`;
  };
  const sorted = (paths) => paths.sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  const folders = [...new Set(files.filter((p) => p.includes("/")).map((p) => p.slice(0, p.indexOf("/"))))];
  let html = `<button class="row folder" style="--d:0" data-fold="/"><span class="chev ${data.folded["/"] ? "" : "open"}">›</span>${escapeHtml(project.slug)}</button>`;
  if (!data.folded["/"]) {
    if (naming) html += `<div class="row naming" style="--d:1"><input id="file-name" placeholder="${kind.mine}" aria-label="New file name" spellcheck="false" autocapitalize="off"></div>`;
    for (const name of sorted(folders)) {
      html += `<button class="row folder" style="--d:1" data-fold="${escapeHtml(name)}"><span class="chev ${data.folded[name] ? "" : "open"}">›</span>${escapeHtml(name)}</button>`;
      if (!data.folded[name]) html += sorted(files.filter((p) => p.startsWith(name + "/"))).map((p) => row(p, 2)).join("");
    }
    html += sorted(files.filter((p) => !p.includes("/"))).map((p) => row(p, 1)).join("");
  }
  const typed = naming && $("file-name") ? $("file-name").value : "";
  $("tree").innerHTML = html;
  if (naming) {
    const input = $("file-name");
    input.value = typed;
    input.focus();
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") createFile(input.value.trim());
      if (e.key === "Escape") { naming = false; renderTree(); }
    });
    input.addEventListener("blur", () => { if (naming && !input.value.trim()) { naming = false; renderTree(); } });
  }
  const changed = session.changed();
  $("changes").innerHTML = `<div class="changes-head">Changes${changed.length ? ` <span class="count">${changed.length}</span>` : ""}</div>` + (changed.length
    ? changed.map((path) => {
      const c = counts(session.starter[path] || "", session.text(path));
      return `<button class="row change" data-diff="${escapeHtml(path)}" title="Show changes in ${escapeHtml(path)}"><span class="name">${escapeHtml(path.split("/").pop())}</span><span class="plus">+${c.add}</span><span class="minus">−${c.del}</span><span class="mod">${session.isNew(path) ? "U" : "M"}</span></button>`;
    }).join("")
    : '<div class="none">No changes</div>');
}

function createFile(name) {
  const path = name.replace(/^\.?\//, "");
  if (!/^[\w-]+(\/[\w-]+)*\.(py|md|txt|json)$/.test(path)) return alertIn(`Use a name like ${kind.mine} (.py, .md, .txt or .json).`);
  if (session.exists(path)) return alertIn(`${path} already exists.`);
  naming = false;
  data.edits[path] = /(^|\/)test_\w+\.py$/.test(path) ? kind.skeleton(moduleOf(project.modules[0])) : "";
  if (/\.md$/.test(path)) data.source[path] = true;
  if (path.includes("/")) data.folded[path.slice(0, path.indexOf("/"))] = false;
  openFile(path);
}

function alertIn(text) {
  const input = $("file-name");
  input.setCustomValidity(text);
  input.reportValidity();
  input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
}

/* ------------------------------------------------------------ bottom panel */
function showPanel(which) {
  data.panel = which;
  if (!data.open.panel) layout.toggle("panel", true);
  session.save();
  renderPanel();
}

/* Python writes `File "game.py", line 7`, and pytest writes `game.py:7: in play`. */
const linkFrames = (html) => html.replace(/File &quot;(?:\/workspace\/[^/&]+\/)?([^&]+\.py)&quot;, line (\d+)|^([\w./-]+\.py):(\d+)(?=:)/gm, (all, path, line, path2, line2) =>
  (session.exists(path || path2) ? `<a class="frame" data-open="${path || path2}" data-line="${line || line2}">${all}</a>` : all));

function renderPanel() {
  document.querySelectorAll("[data-panel]").forEach((b) => b.classList.toggle("on", b.dataset.panel === data.panel));
  const run = data.lastRun;
  $("tests-count").textContent = run ? `${run.tests.length - failing()}/${run.tests.length}` : "";
  $("raw-toggle").classList.toggle("hidden", data.panel !== "tests" || !run);
  $("raw-toggle").textContent = data.raw ? "List" : "Raw output";
  const body = $("panel-body");
  if (data.panel === "terminal") return renderTerminal(body);
  $("summary").innerHTML = !run ? "" : !run.tests.length ? `<span class="f">${run.timeout ? "Stopped" : "No tests ran"}</span>`
    : `${failing() ? `<span class="f">${failing()} failed</span>, ` : ""}<span class="p">${run.tests.length - failing()} passed</span>${stale() ? ' <span class="muted">· code changed since</span>' : ""}`;
  if (!run) {
    body.innerHTML = `<ul class="results">${publicNames.map((t) => `<li class="res not"><div class="res-head" data-open="${escapeHtml(t.file)}" data-line="${t.line}"><span class="ic">○</span><span class="nm">${escapeHtml(t.name)}</span>${exercise ? exercise.tag(t) : ""}</div></li>`).join("")}</ul>
      <p class="panel-note">${kind.notRun(publicNames.length)}</p>`;
    return;
  }
  if (data.raw || !run.tests.length) {
    body.innerHTML = `<pre class="term">${escapeHtml(run.stdout || "")}${linkFrames(escapeHtml(run.text))}</pre>`;
    return;
  }
  const sorted = [...run.tests].sort((a, b) => (a.status === "passed") - (b.status === "passed"));
  body.innerHTML = `<ul class="results">${sorted.map((t) => {
    const ok = t.status === "passed" || t.status === "skipped";
    const [first] = (t.message || "").split("\n");
    const frames = (t.frames || []).map((f) => `${f.skipped ? `<span class="dim">… ${f.skipped} more calls …</span>\n` : ""}<a class="frame" data-open="${escapeHtml(f.file)}" data-line="${f.line}">${escapeHtml(f.file)}:${f.line}</a> <span class="dim">${escapeHtml(f.func ? `in ${f.func}` : "")}</span>${f.code === first ? "" : `\n    <span class="src">${escapeHtml(f.code)}</span>`}`).join("\n");
    const said = t.stdout ? `<div class="said"><span>Printed</span><pre>${escapeHtml(t.stdout.slice(-2000).trimEnd())}</pre></div>` : "";
    return `<li class="res ${ok ? "pass" : "fail"}"><div class="res-head" data-test="${escapeHtml(t.name)}" data-file="${escapeHtml(t.file)}"><span class="ic">${ok ? "✓" : "✕"}</span><span class="nm">${escapeHtml(t.name)}</span>${exercise ? exercise.tag(t, !ok) : ""}<span class="tm">${t.seconds.toFixed(3)}s</span></div>
      ${ok ? said : `<div class="tb"><pre>${frames ? frames + "\n" : ""}<span class="msg">${escapeHtml(t.message || "")}</span></pre>${said}</div>`}</li>`;
  }).join("")}</ul>${run.stdout && !run.tests.some((t) => t.stdout) ? `<pre class="term dim-out">${escapeHtml(run.stdout.slice(-2000))}</pre>` : ""}`;
}

/* `asking` is a script that waits for a line of input. */
let shellBusy = false, recall = null, asking = null;

function renderTerminal(body) {
  $("summary").innerHTML = "";
  const prompt = `<span class="prompt">~/${escapeHtml(project.slug)} $</span>`;
  const typed = $("cmd") ? $("cmd").value : "";
  const block = (out, bad) => (out ? `<div class="${bad ? "bad" : ""}">${linkFrames(escapeHtml(out.replace(/\n$/, "")))}</div>` : "");
  // The question of a script stands right in front of the answer.
  const cut = asking ? asking.entry.out.lastIndexOf("\n") + 1 : 0;
  body.innerHTML = `<div class="term shell">${data.shell.length ? "" : `<div class="dim">Try: ${escapeHtml([...kind.tries(project), "help"].join("  ·  "))}</div>`}${data.shell.map((s) =>
    `${s.cmd ? `<div>${prompt} ${escapeHtml(s.cmd)}</div>` : ""}${asking && s === asking.entry ? block(s.out.slice(0, cut)) : block(s.out, s.code && !s.cmd)}`).join("")}
    <form id="cmd-form">${asking ? `<span class="asks">${escapeHtml(asking.entry.out.slice(cut).trimEnd())}</span>` : prompt}<input id="cmd" aria-label="${asking ? "Input for the program" : "Terminal command"}" autocomplete="off" autocapitalize="off" spellcheck="false" ${shellBusy ? "disabled" : ""}>${asking
    ? '<button type="button" class="link-btn" id="cmd-stop" title="Stop the program (Ctrl+C)">Stop</button>' : ""}</form></div>`;
  const input = $("cmd");
  input.value = typed;
  $("cmd-form").addEventListener("submit", (e) => { e.preventDefault(); if (asking) answer(input.value); else runCommand(input.value); });
  if (asking) $("cmd-stop").addEventListener("click", stopAsking);
  input.addEventListener("keydown", (e) => {
    if (asking && e.ctrlKey && e.key.toLowerCase() === "c" && input.selectionStart === input.selectionEnd) { e.preventDefault(); return stopAsking(); }
    if (asking || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return undefined;
    e.preventDefault();
    const n = data.history.length;
    if (!n) return undefined;
    recall = Math.min(n, Math.max(0, (recall === null ? n : recall) + (e.key === "ArrowUp" ? -1 : 1)));
    input.value = data.history[recall] || "";
    return undefined;
  });
  body.scrollTop = body.scrollHeight;
}

function runCommand(line) {
  const cmd = line.trim();
  recall = null;
  $("cmd").value = "";
  if (!cmd) return;
  data.history = [...data.history.filter((c) => c !== cmd), cmd].slice(-50);
  const entry = { cmd, out: "", code: 0 };
  data.shell.push(entry);
  carryOut({ entry, typed: [], seed: Date.now() % 1e9, files: session.files() });
}

/* The script starts again with one more line typed, and gets as far as the next question. */
function answer(line) {
  $("cmd").value = "";
  asking.typed.push(line);
  asking.entry.out += `${line}\n`;
  carryOut(asking);
}

function stopAsking() {
  const { entry } = asking;
  $("cmd").value = "";
  asking = null;
  Object.assign(entry, { out: `${entry.out}^C\n`, code: 130 });
  session.save();
  renderPanel();
  $("cmd").focus();
}

async function carryOut(job) {
  const { entry } = job;
  shellBusy = true;
  renderPanel();
  const result = await shell.run(entry.cmd, { session, python, ...job });
  shellBusy = false;
  asking = result.waiting ? job : null;
  Object.assign(entry, { out: result.out.slice(-12000), code: result.code });
  if (result.clear) data.shell = [];
  if (result.event) session.log(result.event.k, result.event);
  if (result.tests) recordRun({ tests: result.tests, text: result.out, stdout: "", ok: result.code === 0 });
  session.save();
  renderPanel();
  renderStatus();
  if (data.panel === "terminal") $("cmd").focus();
}

/* ------------------------------------------------------------------ tests */
const stamp = () => fingerprint(session.files(), project.modules);
const stale = () => !!data.lastRun && data.lastRun.hash !== stamp();

function recordRun(result) {
  const isPublic = result.tests.filter((t) => project.publicTests.includes(moduleOf(t.file)) || t.broken);
  const passed = result.tests.filter((t) => t.status === "passed" || t.status === "skipped").length;
  data.lastRun = { ...result, hash: stamp(), at: Date.now() };
  // A run of a single test isn't a check of the whole project.
  if (isPublic.length >= Math.min(project.publicTotal, 1)) session.log("run", { hash: data.lastRun.hash, passed, total: result.tests.length });
  if (!exercise) return;
  const before = exercise.allFixed;
  exercise.record(result.tests);
  if (exercise.allFixed && !before && !failing()) toast(`${everyBug(project.bugs.length)} fixed, and everything else still works.`, "Submit", confirmSubmit);
}

async function runTests() {
  if (!python.version || $("run").disabled) return null;
  $("run").disabled = true;
  $("run").innerHTML = `${ICONS.play}Running…`;
  const reply = await python.call("run_tests", { slug: project.slug, files: session.files(), style: kind.style }, 20000);
  $("run").disabled = false;
  $("run").innerHTML = `${ICONS.play}Run`;
  const result = reply.value || { tests: [], ok: false, stdout: "", timeout: !!reply.timeout,
    text: reply.timeout ? "Stopped after 20 seconds. Is there a loop that never ends, or a lock that is never released?\n" : (reply.error || "") + "\n" };
  recordRun(result);
  markActive();
  session.save();
  showPanel("tests");
  layout.apply();
  renderStatus();
  return result;
}

function renderStatus() {
  const run = data.lastRun, bad = failing();
  $("sb-tests").textContent = !run ? "Tests not run" : !run.tests.length ? "Tests could not run"
    : `${bad ? `✕ ${bad} failing` : `✓ ${run.tests.length} passing`}${stale() ? " (code changed since)" : ""}`;
}

/* ------------------------------------------------------------------ clock */
let ticking = false, lastTick = 0;
const clock = (s) => [s / 3600, (s % 3600) / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");

function renderClock() {
  const left = Math.round(project.minutes * 60 - data.elapsedMs / 1000);
  $("timer").textContent = left >= 0 ? clock(left) : "+" + clock(-left);
  $("timer").classList.toggle("over", left < 0);
  $("timer").classList.toggle("low", left >= 0 && left < 300);
}

function startClock() {
  if (ticking) return;
  ticking = true;
  lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    // A laptop that slept for an hour shouldn't use up the hour.
    if (ticking) data.elapsedMs += Math.min(5000, now - lastTick);
    lastTick = now;
    renderClock();
    if (Math.floor(data.elapsedMs / 1000) % 10 === 0) session.save();
  }, 1000);
}

/* Only the clock starts again. The time before that still shows up in the report. */
function resetTimer() {
  const spent = data.elapsedMs;
  setTimer(0, spent);
  toast(`The timer is back at ${clock(project.minutes * 60)}. Your code stays as it is.`, "Undo", () => { setTimer(data.elapsedMs + spent, -spent); $("timer-reset").focus(); });
}

function setTimer(elapsed, earlier) {
  data.elapsedMs = elapsed;
  data.earlierMs = (data.earlierMs || 0) + earlier;
  lastTick = Date.now();
  session.save();
  renderClock();
}

let toastTimer = null;
function toast(text, action, does) {
  const el = $("toast");
  el.innerHTML = `<span>${escapeHtml(text)}</span><button class="link-btn">${action}</button>`;
  el.classList.remove("hidden");
  const hide = () => { clearTimeout(toastTimer); el.classList.add("hidden"); };
  el.querySelector("button").addEventListener("click", () => { hide(); does(); });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, 9000);
}

/* ----------------------------------------------------------------- modals */
const modal = {
  open(html) { $("modal").innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`; $("modal").classList.remove("hidden"); const b = $("modal").querySelector(".primary"); if (b) b.focus({ preventScroll: true }); },
  close() { $("modal").classList.add("hidden"); $("modal").innerHTML = ""; },
};

function intro() {
  const report = loadReport(project.slug);
  if (data.startedAt && !data.submittedAt) return startClock();
  if (data.submittedAt && report) {
    modal.open(`<h2>You submitted this ${kind.word}</h2><p class="muted">Your report gave it ${report.total} out of 100. You can keep improving the code and submit again, or start fresh.</p>
      <div class="modal-actions"><button class="btn" data-act="restart">Start over</button><button class="btn" data-act="resume">Keep working</button><a class="btn primary" href="${address("report", kind, slug)}">See the report</a></div>`);
    return undefined;
  }
  const what = exercise ? `Fix ${plural(project.bugs.length, "bug")}` : project.kind === "debug" ? "Fix a broken project" : "Build from a spec";
  modal.open(`<div class="intro"><div class="intro-head"><span class="pill ${project.difficulty}">${project.difficulty}</span><span class="tag">${what}</span><span class="tag">${project.minutes} min</span></div>
    <h2>${escapeHtml(project.title)}</h2><p>${inline(project.summary)}</p>
    <ul>${kind.intro(project).map((text) => `<li>${inline(text)}</li>`).join("")}</ul>
    <div class="modal-actions">${report ? `<a class="btn" href="${address("report", kind, slug)}">Last report: ${report.total}/100</a>` : ""}<a class="btn" href="${home(kind)}">Back</a><button class="btn primary" data-act="start">Start the clock</button></div></div>`);
  return undefined;
}

function confirmSubmit() {
  const run = data.lastRun, bad = failing();
  const all = (exercise ? project.quiz : secret.questions).length, what = exercise ? "about the code" : "about your design";
  const answered = exercise ? exercise.answered : secret.questions.filter((q, i) => (data.answers[`q${i + 1}`] || "").trim()).length;
  const touched = project.modules.some((m) => session.text(m) !== session.starter[m]);
  const line = (ok, text) => `<li class="${ok ? "ok" : "warn"}">${text}</li>`;
  modal.open(`<h2>Submit your work?</h2><p class="muted">This runs the hidden tests and writes your report. You can come back and improve it.</p>
    <ul class="checks">
      ${touched ? "" : line(false, "You haven't changed any code.")}
      ${!run ? line(false, "You haven't run the tests.") : stale() ? line(false, "The code changed after your last test run.")
        : bad ? line(false, `${plural(bad, "test")} still ${bad === 1 ? "fails" : "fail"}.`) : line(true, "The tests pass on this code.")}
      ${answered === all ? line(true, `Every question ${what} has an answer.`) : line(false, `${answered} of ${plural(all, "question")} ${what} answered.`)}
      ${data.proposal ? line(false, `${NAME} has an edit waiting that you haven't accepted.`) : ""}
    </ul>
    <div class="modal-actions"><button class="btn" data-act="close">Keep working</button><button class="btn primary" data-act="submit">Submit</button></div>`);
}

async function submit() {
  const step = (text) => modal.open(`<div class="grading"><div class="spinner"></div><h2>Grading</h2><p>${text}</p></div>`);
  ticking = false;
  const files = session.files(), starter = session.starter, now = Date.now();
  if (chat.pending() >= 0) chat.settle(chat.pending(), "rejected");
  step("Running the hidden tests…");
  const hidden = await python.call("run_hidden", { slug: project.slug, files, hidden: secret.hidden, visible: exercise ? project.publicTests : [] }, 90000);
  if (hidden.error) {
    startTickingAgain();
    modal.open(`<h2>The tests could not run</h2><pre class="term">${escapeHtml(hidden.error)}</pre><div class="modal-actions"><button class="btn primary" data-act="close">Back to the code</button></div>`);
    return;
  }
  step("Reading the code…");
  const quality = await python.call("quality", { files, starter, modules: project.modules, checks: secret.checks });
  const mine = Object.keys(files).filter((p) => /(^|\/)test_\w+\.py$/.test(p) && !session.isLocked(p) && !/test_client\.py$/.test(p) && files[p] !== starter[p])
    .map(moduleOf);
  let own = [];
  if (mine.length) {
    step("Trying your own tests on the original code…");
    own = (await python.call("own_tests", { slug: project.slug, files, starter, names: mine }, 40000)).value || [];
  }
  step("Reading the session…");
  const report = grade({
    project, secret, files, starter, own, now,
    session: { events: data.events, sessions: data.sessions, answers: data.answers, quiz: data.quiz, hints: data.hints, finalHash: stamp() },
    hidden: hidden.timeout ? { timeout: true, tests: [] } : hidden.value,
    quality: quality.value || { score: 0, notes: [{ kind: "bad", text: "The code could not be read." }], grade: "C", minutes: 0 },
  });
  saveReport(project.slug, {
    v: 1, slug: project.slug, title: project.title, difficulty: project.difficulty, kind: project.kind, minutes: project.minutes,
    python: python.version, submittedAt: now, timeMs: data.elapsedMs, earlierMs: data.earlierMs || 0, approve: data.approve, ...report,
    changes: report.changes.map((c) => ({ ...c, diff: unified(c.path, starter[c.path] || "", files[c.path] || "") })),
    sessions: data.sessions.filter((s) => s.messages.length),
  });
  data.submittedAt = now;
  session.log("submit", { total: report.total });
  session.save();
  markActive();
  location.href = address("report", kind, slug);
}

function startTickingAgain() { ticking = true; lastTick = Date.now(); }

/* ----------------------------------------------------------------- events */
const chat = new Chat({ project, secret, session, python, hooks: { applyFiles, runTests, openFile, changed: () => { renderStatus(); renderPanel(); } } });

$("run").addEventListener("click", runTests);
$("submit").addEventListener("click", confirmSubmit);
$("new-file").addEventListener("click", () => { naming = true; data.folded["/"] = false; renderTree(); });
$("raw-toggle").addEventListener("click", () => { data.raw = !data.raw; session.save(); renderPanel(); });
$("timer-reset").addEventListener("click", resetTimer);
$("restart").addEventListener("click", () => {
  if (!confirm(`Start over? Your code, answers and chat for this ${kind.word} are deleted. Your last report stays.`)) return;
  restart();
});

function restart() {
  ticking = false;
  session.save = () => {};
  session.reset();
  location.reload();
}

$("modal").addEventListener("click", (e) => {
  const act = e.target.closest("[data-act]");
  if (!act) return;
  const what = act.dataset.act;
  if (what === "start") { data.startedAt = Date.now(); session.save(); modal.close(); startClock(); }
  else if (what === "resume") { data.submittedAt = null; session.save(); modal.close(); startClock(); }
  else if (what === "restart") restart();
  else if (what === "submit") submit();
  else { modal.close(); if (!ticking) startTickingAgain(); }
});

groups.drag.watch($("tree"));
groups.drag.watch($("changes"));
$("files").addEventListener("click", (e) => {
  const fold = e.target.closest("[data-fold]"), file = e.target.closest("[data-path]"), diff = e.target.closest("[data-diff]");
  if (fold) { data.folded[fold.dataset.fold] = !data.folded[fold.dataset.fold]; session.save(); renderTree(); }
  else if (file || diff) {
    openFile(file ? file.dataset.path : diff.dataset.diff in groups.documents ? diff.dataset.diff : "diff:" + diff.dataset.diff);
    if (layout.drawer === "files") layout.toggle("files", false);
  }
});
document.addEventListener("click", (e) => {
  const panel = e.target.closest("[data-panel], [data-panel-open]");
  if (panel) return showPanel(panel.dataset.panel || panel.dataset.panelOpen);
  const open = e.target.closest("[data-open]");
  if (open) { e.preventDefault(); return openFile(open.dataset.open, +open.dataset.line || undefined); }
  const test = e.target.closest("[data-test]");
  if (test && session.exists(test.dataset.file)) {
    const at = outline(session.text(test.dataset.file)).find((o) => o.name.split(".").pop() === bare(test.dataset.test));
    return openFile(test.dataset.file, at ? at.line : 1);
  }
  return undefined;
});
$("panel-body").addEventListener("click", (e) => {
  if (data.panel === "terminal" && !e.target.closest("a") && !String(getSelection())) $("cmd").focus();
});
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "enter") { e.preventDefault(); if ($("modal").classList.contains("hidden")) runTests(); }
  else if (key === "b") { e.preventDefault(); layout.toggle("files"); }
  else if (key === "j") { e.preventDefault(); layout.toggle("panel"); }
  else if (key === "l") { e.preventDefault(); layout.toggle("agent"); if (layout.shown("agent")) $("ask").focus(); }
  else if (key === "s") { e.preventDefault(); session.save(); }
  else if (key === "\\") { e.preventDefault(); groups.toggleSplit(); }
});

renderPanel();
renderStatus();
renderClock();
intro();
document.body.classList.add("ready");
