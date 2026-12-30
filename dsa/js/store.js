/* Your progress. One small document per problem: { solved, again[], note, "code:2026-12-30", slips, ok, no }.
   What you write is kept for each day of its own. `code` without a day is from before there were days.
   Saved in this browser at once, and to your private space of the artifact's database when it answers. */
const KEY = "pattern-map:v1";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
let { local = {}, pending = {} } = read(), cloud = null, col = null, busy = new Set();
const subs = new Set();
export const status = { where: "browser" };                       // browser | account
/** Another tab saved something: take it over, or the next save here would erase it. */
const merge = d => { if (d) { local = { ...local, ...d }; tell(); } };
addEventListener("storage", e => { if (e.key === KEY && e.newValue) try { merge(JSON.parse(e.newValue).local); } catch { /* not ours */ } });
addEventListener("pageshow", e => { if (e.persisted) merge(read().local); });
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ local, pending })); } catch { /* private mode */ } };
export const tell = () => subs.forEach(f => f());

export const on = f => (subs.add(f), () => subs.delete(f));
export const get = id => local[id] || {};
export const all = () => local;
export const dump = () => ({ local, pending });
export function restore(d) { if (d?.local) { local = { ...d.local, ...local }; pending = { ...d.pending, ...pending }; } }

let timer = 0;
export function set(id, patch, quiet) {
  local[id] = { ...local[id], ...patch };
  pending[id] = { ...pending[id], ...patch };
  keep(); if (!quiet) tell();
  clearTimeout(timer); timer = setTimeout(flush, quiet ? 900 : 60);
}

async function flush() {
  if (!cloud) return;                                             // never write before the first real answer
  for (const id of Object.keys(pending)) {
    if (busy.has(id)) continue;
    busy.add(id);
    const patch = pending[id], next = { ...cloud[id], ...patch };
    try {
      await col.doc(id).set(next); cloud[id] = next;
      if (pending[id] === patch) delete pending[id];
      else for (const k in patch) if (pending[id][k] === patch[k]) delete pending[id][k];
      status.where = "account";
    } catch { status.where = "browser"; busy.delete(id); continue; }
    busy.delete(id);
  }
  keep();
}

export async function connect() {
  try {
    const [db, user] = await Promise.all([window.claude?.use("db"), window.claude?.use("user")]);
    const me = user && await user.id();
    if (!db || !me) return;
    col = db.collection("data/users/" + me);
    col.onSnapshot(s => {
      if (s.metadata?.fromCache) return;
      const first = !cloud; cloud = {};
      s.docs.forEach(d => (cloud[d.id] = { ...d.data() }));
      const next = first ? { ...local } : {};
      for (const id in cloud) next[id] = cloud[id];
      for (const id in pending) next[id] = { ...next[id], ...pending[id] };
      if (first) for (const id in local) if (!cloud[id] && !pending[id]) pending[id] = local[id];
      local = next; status.where = "account"; keep(); tell(); flush();
    }, () => { status.where = "browser"; tell(); });
  } catch { /* stays in this browser */ }
}

/** The texts you wrote, newest day first. */
export const pages = s => Object.keys(s).filter(k => /^code(:\d{4}-\d\d-\d\d)?$/.test(k) && s[k]).sort().reverse();

/* ---- the 1d / 3d / 1w / 2w / 1m plan ---- */
import { plusDays, day } from "./util.js";
export const GAPS = [1, 2, 4, 7, 16], NAMES = ["1 day", "3 days", "1 week", "2 weeks", "1 month"];
export const nextDue = s => { if (!s?.solved) return null; const n = (s.again || []).length; return n >= GAPS.length ? null : plusDays(n ? s.again[n - 1] : s.solved, GAPS[n]); };
/** The day it was last solved, and taking that back: the last repeat, or the first time. */
export const last = s => (s.again || []).at(-1) || s.solved;
export const undo = id => { const a = get(id).again || []; set(id, a.length ? { again: a.slice(0, -1) } : { solved: null, again: [] }); };
export const plan = s => { const out = []; let d = s.solved; GAPS.forEach((g, i) => { const done = (s.again || [])[i]; d = done || plusDays(d, g); out.push({ name: NAMES[i], date: d, done: !!done }); }); return out; };
export const due = (t = day()) => Object.entries(local).filter(([, s]) => { const d = nextDue(s); return d && d <= t; }).map(([id]) => id);
