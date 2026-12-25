/* One learner's work on one project or exercise: files, chat, and a log of what
 * happened. The log is what the report is written from. Kept in localStorage. */
import { kindOf } from "./kinds.js";
const { load, save, remove, savedKeys } = window.BugBash;
const ESSAY = "REFLECTION.essay";

export function fromBase64(text) {
  return new TextDecoder().decode(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
}

export class Session {
  constructor(project) {
    this.project = project;
    this.kind = kindOf(project);
    this.key = "project:" + project.slug;
    this.starter = Object.fromEntries(project.files.map((f) => [f.path, f.text]));
    this.lockedPaths = new Set(project.files.filter((f) => f.locked).map((f) => f.path));
    const saved = load(this.key, null);
    const data = this.data = Object.assign(this.fresh(), saved && saved.v === 1 ? saved : {});
    // Before the editor could be split, there was only one row of tabs.
    if (data.tabs) data.groups = [{ tabs: data.tabs, open: data.openFile }];
    delete data.tabs;
    delete data.openFile;
    this.data.edits = Object.fromEntries(Object.entries(this.data.edits).filter(([p]) => !this.lockedPaths.has(p)));
    if (project.exercise && !saved) this.takeOver("state:" + project.slug);
  }

  fresh() {
    return {
      v: 1, edits: {}, answers: {}, events: [], memory: null, startedAt: null, elapsedMs: 0,
      sessions: [{ at: null, messages: [] }], groups: [{ tabs: [...this.kind.tabs], open: this.kind.tabs[0] }], focus: 0, split: 0.5, source: {}, folded: {},
      mode: "agent", approve: "manual", panel: "tests", raw: false, lastRun: null, shell: [], history: [],
      open: { files: true, agent: true, panel: true },
      ...(this.project.exercise ? { quiz: {}, hints: {}, fixed: [] } : {}),
    };
  }

  /* Exercises had a page of their own once. What was done there goes on here. */
  takeOver(key) {
    const { data, project } = this, old = load(key, null);
    if (!old || typeof old !== "object") return;
    const { edits, quiz, hints, passing, elapsedMs } = old;
    for (const [path, text] of Object.entries(edits || {})) if (path in this.starter && !this.lockedPaths.has(path) && typeof text === "string") this.setText(path, text);
    project.quiz.forEach((q, i) => {
      const { tried, choice } = (quiz || {})[i] || {};
      const chosen = (Array.isArray(tried) ? tried : [choice]).filter((n) => q.options[n] !== undefined);
      if (chosen.length) data.quiz[`q${i + 1}`] = chosen;
    });
    project.bugs.forEach((bug, i) => {
      if (+(hints || {})[i] > 0) data.hints[bug.id] = Math.min(2, +hints[i]);
      if ((passing || {})[bug.test]) data.fixed.push(bug.id);
    });
    data.elapsedMs = +elapsedMs || 0;
    if (save(this.key, data)) remove(key);
  }

  save() {
    const d = this.data;
    if (d.events.length > 1500) d.events = d.events.slice(-1500);
    if (d.shell.length > 120) d.shell = d.shell.slice(-120);
    // Long output is only interesting while it is new.
    d.shell.slice(0, -10).forEach((s) => { if (s.out.length > 2000) s.out = `…${s.out.slice(-1500)}`; });
    this.kept = save(this.key, d) || (makeRoom(this.key), save(this.key, d));
    this.onSave(this.kept);
  }

  /* Set by the workspace, which warns when nothing is kept. */
  onSave() {}

  reset() { remove(this.key); }

  /* Every file as it is now, essay included. */
  files() {
    return { ...this.starter, ...this.data.edits, ...(ESSAY in this.starter ? { [ESSAY]: this.essay() } : {}) };
  }

  text(path) { return path === ESSAY ? this.essay() : path in this.data.edits ? this.data.edits[path] : this.starter[path]; }
  exists(path) { return path in this.starter || path in this.data.edits; }
  isLocked(path) { return this.lockedPaths.has(path); }
  isNew(path) { return !(path in this.starter); }
  editable() { return Object.keys(this.files()).filter((p) => !this.isLocked(p) && p !== this.kind.sheet); }

  changed() {
    const files = this.files();
    return Object.keys(files).filter((p) => files[p] !== this.starter[p]).sort((a, b) => a.localeCompare(b));
  }

  setText(path, text) {
    if (text === null || text === undefined) delete this.data.edits[path];
    else if (this.starter[path] === text) delete this.data.edits[path];
    else this.data.edits[path] = text;
  }

  essay() {
    const base = JSON.parse(this.starter[ESSAY]);
    base.questions.forEach((q) => { q.answer = this.data.answers[q.id] || ""; });
    return JSON.stringify(base, null, 2) + "\n";
  }

  log(kind, more = {}) {
    const now = Date.now();
    const last = this.data.events[this.data.events.length - 1];
    // Typing in one file is one step until something else happens.
    if (kind === "edit" && last && last.k === "edit" && last.path === more.path) { last.t2 = now; return last; }
    const event = { t: now, k: kind, ...more };
    this.data.events.push(event);
    return event;
  }

  get chat() { return this.data.sessions[this.data.sessions.length - 1]; }

  /* The file in front, in the half of the editor that was used last. */
  get openFile() {
    const { open } = this.data.groups[this.data.focus] || {};
    return open ? open.replace(/^diff:/, "") : null;
  }
}

/* The browser gives a site about 5 MB. When they are used up, other projects
 * lose what can be made again: old output, undo steps, and the chats of
 * submitted projects, which are also in their reports. Never code or answers. */
function makeRoom(except) {
  for (const key of savedKeys("project:").filter((k) => k !== except)) {
    const d = load(key, null);
    if (!d || d.v !== 1) continue;
    save(key, { ...d, shell: [], undo: [], lastRun: null, sessions: d.submittedAt ? [{ at: null, messages: [] }] : d.sessions });
  }
}

/* Finished reports: the last one in full, plus a short score history. */
export function saveReport(slug, report) {
  const history = load("report-history:" + slug, []);
  const { bugs } = report.behaviour, fixed = bugs && { fixed: bugs.filter((b) => b.state === "fixed").length };
  history.push({ at: report.submittedAt, total: report.total, grade: report.fluency.grade, timeMs: report.timeMs, ...fixed });
  save("report-history:" + slug, history.slice(-20));
  if (save("report:" + slug, report)) return;
  makeRoom("project:" + slug);
  if (save("report:" + slug, report)) return;
  // Drop the transcript, which is the bulk of a report, rather than all of it.
  remove("report:" + slug);
  save("report:" + slug, { ...report, sessions: report.sessions.map((s) => ({ ...s, messages: [] })), trimmed: true });
}

export const loadReport = (slug) => load("report:" + slug, null);
export const loadHistory = (slug) => load("report-history:" + slug, []);
