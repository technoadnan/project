/* What you did stays in this browser: small things in local storage, drawings, voice and your PDF in IndexedDB. */
import { day, addDays } from "./util.js";

const KEY = "sd:v1", FRESH = { topics: {}, cards: {}, read: {}, tries: [], live: null, book: null, days: {} };
function load() { try { return { ...structuredClone(FRESH), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return structuredClone(FRESH); } }
export let S = load(); let full = false;
const ears = new Set(); export const onChange = f => { ears.add(f); return () => ears.delete(f); };

/** Reads the newest state, changes it and writes it back, so two open tabs don't erase each other's work. */
export function put(change) {
  if (!full) S = load(); change(S);
  try { localStorage.setItem(KEY, JSON.stringify(S)); full = false; } catch { full = true; /* storage is off or full: it still works until the page closes */ }
  ears.forEach(f => f());
}
addEventListener("storage", e => { if (e.key === KEY) { S = load(); ears.forEach(f => f()); } });
export const mark = () => put(s => { s.days[day()] = (s.days[day()] || 0) + 1; });

/* ---------- questions: a miss comes back tomorrow, a hit after 1, 3, 7, 16 and 35 days ---------- */
const GAPS = [1, 3, 7, 16, 35];
export function grade(id, knew) {
  put(s => { const c = s.cards[id] || { n: 0 }; c.n = knew ? Math.min(c.n + 1, GAPS.length) : 0; c.due = addDays(day(), knew ? GAPS[c.n - 1] : 1); c.ok = knew; s.cards[id] = c; s.days[day()] = (s.days[day()] || 0) + 1; });
}
export const due = id => { const c = S.cards[id]; return !!c && c.due <= day(); };

/* ---------- interviews ---------- */
export const triesOf = p => S.tries.filter(t => t.p === p);
export const REDO_AFTER = 3, PASS = 0.8;
export const scoreOf = t => { const v = Object.values(t.got || {}); return v.length ? v.filter(Boolean).length / v.length : 0; };
/** Where you are with a problem: new, live, review, wait, redo or done. */
export function stateOf(p) {
  if (S.live?.p === p) return { k: "live" };
  const t = triesOf(p).at(-1); if (!t) return { k: "new" };
  if (!t.reviewed) return { k: "review", t };
  if (!t.redo) return { k: "done", t };
  return { k: t.redo <= day() ? "redo" : "wait", t };
}

/* ---------- the big things ---------- */
let base = null;
const open = () => (base ||= new Promise((ok, no) => { const r = indexedDB.open("system-design", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => ok(r.result); r.onerror = () => { base = null; no(r.error); }; }));
const run = async (mode, f) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction("files", mode), r = f(t.objectStore("files")); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error || new Error("storage")); }); };
export const file = {
  get: k => run("readonly", s => s.get(k)), set: (k, v) => run("readwrite", s => s.put(v, k)), del: k => run("readwrite", s => s.delete(k)),
  keys: p => run("readonly", s => s.getAllKeys(IDBKeyRange.bound(p, p + "\uffff"))),
  all: p => run("readonly", s => s.getAll(IDBKeyRange.bound(p, p + "\uffff"))),
};
