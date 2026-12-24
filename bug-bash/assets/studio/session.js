/* One learner's work on one project: files, chat, and a log of what happened.
 * The log is what the report is written from. Kept in localStorage. */
const { load, save, remove } = window.BugBash;

export function fromBase64(text) {
  return new TextDecoder().decode(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
}

export class Session {
  constructor(project) {
    this.project = project;
    this.key = "project:" + project.slug;
    this.starter = Object.fromEntries(project.files.map((f) => [f.path, f.text]));
    this.lockedPaths = new Set(project.files.filter((f) => f.locked).map((f) => f.path));
    const saved = load(this.key, null);
    this.data = Object.assign(this.fresh(), saved && saved.v === 1 ? saved : {});
    this.data.edits = Object.fromEntries(Object.entries(this.data.edits).filter(([p]) => !this.lockedPaths.has(p)));
  }

  fresh() {
    return {
      v: 1, edits: {}, answers: {}, events: [], memory: null, startedAt: null, elapsedMs: 0,
      sessions: [{ at: null, messages: [] }], tabs: ["OVERVIEW.md"], openFile: "OVERVIEW.md", source: {}, folded: {},
      mode: "agent", approve: "manual", panel: "tests", raw: false, lastRun: null, shell: [], history: [],
      open: { files: true, agent: true, panel: true },
    };
  }

  save() {
    // Diffs of old edits are the only thing here that can grow large.
    const d = this.data;
    if (d.events.length > 1500) d.events = d.events.slice(-1500);
    if (d.shell.length > 120) d.shell = d.shell.slice(-120);
    save(this.key, d);
  }

  reset() { remove(this.key); }

  /* Every file as it is now, essay included. */
  files() {
    return { ...this.starter, ...this.data.edits, "REFLECTION.essay": this.essay() };
  }

  text(path) { return path === "REFLECTION.essay" ? this.essay() : path in this.data.edits ? this.data.edits[path] : this.starter[path]; }
  exists(path) { return path in this.starter || path in this.data.edits; }
  isLocked(path) { return this.lockedPaths.has(path); }
  isNew(path) { return !(path in this.starter); }
  editable() { return Object.keys(this.files()).filter((p) => !this.isLocked(p) && p !== "REFLECTION.essay"); }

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
    const base = JSON.parse(this.starter["REFLECTION.essay"]);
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
}

/* Finished reports: one full report per project, plus a short score history. */
export function saveReport(slug, report) {
  const history = load("report-history:" + slug, []);
  history.push({ at: report.submittedAt, total: report.total, grade: report.fluency.grade, timeMs: report.timeMs });
  save("report-history:" + slug, history.slice(-20));
  save("report:" + slug, report);
  const stored = load("report:" + slug, null);
  if (!stored || stored.submittedAt !== report.submittedAt) {
    // Storage is full. Drop the transcripts, which are the bulk of a report.
    save("report:" + slug, { ...report, sessions: report.sessions.map((s) => ({ ...s, messages: [] })), trimmed: true });
  }
}

export const loadReport = (slug) => load("report:" + slug, null);
export const loadHistory = (slug) => load("report-history:" + slug, []);
