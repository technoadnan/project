/* A small Redis and a small MongoDB, made for these tasks. They answer as the real ones do for the commands they know. */
import { $, esc, icon } from "../util.js";
import { put, S } from "../store.js";

export function terminal(el, { id, prompt, tasks, make, run, hello }) {
  let db = make(), past = [], pos = 0, done = new Set(S.tasks?.[id] || []);
  el.innerHTML = `<div class="term"><ol class="tasks"></ol><div class="screen"><div class="log" role="log" aria-label="Output"><p class="dim">${hello}</p></div><form><label for="cmd-${id}">${esc(prompt)}</label><input id="cmd-${id}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Command"><button class="btn small">Run</button></form></div></div>`;
  const log = $(".log", el), input = $("input", el), list = $(".tasks", el);
  const now = () => tasks.findIndex((_, i) => !done.has(i));
  const draw = () => {
    const n = now();
    list.innerHTML = tasks.map((t, i) => `<li class="${done.has(i) ? "done" : i === n ? "now" : ""}"><span class="tk">${done.has(i) ? icon("check", 14) : i + 1}</span><div><p>${t.q}</p>${i === n ? `<button class="link" data-show="${i}">Show me the command</button>` : done.has(i) && t.why ? `<p class="soft">${t.why}</p>` : ""}</div></li>`).join("") + (n < 0 ? `<li class="now"><span class="tk">${icon("check", 14)}</span><div><p>All done. Try your own commands, or <button class="link" data-reset>start over</button>.</p></div></li>` : "");
  };
  $("form", el).onsubmit = e => {
    e.preventDefault(); const line = input.value.trim(); if (!line) return; past.push(line); pos = past.length; input.value = "";
    let out, bad = false; try { out = run(db, line); } catch (x) { out = x.message; bad = true; }
    if (out === "\f") { db = make(); out = "OK"; }
    log.insertAdjacentHTML("beforeend", `<p><b>${esc(prompt)}</b> ${esc(line)}</p><pre class="${bad ? "bad" : ""}">${esc(typeof out === "string" ? out : out.text)}</pre>`);
    const n = now(); if (n >= 0) { let ok = false; try { ok = tasks[n].ok(db, line, out, bad); } catch { /* not yet */ } if (ok) { done.add(n); put(s => { s.tasks = { ...s.tasks, [id]: [...done] }; }); draw(); } }
    log.scrollTop = log.scrollHeight;
  };
  input.onkeydown = e => { if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return; e.preventDefault(); pos = Math.max(0, Math.min(past.length, pos + (e.key === "ArrowUp" ? -1 : 1))); input.value = past[pos] || ""; };
  el.onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.show) { const a = tasks[+b.dataset.show].a; input.value = typeof a === "function" ? a(db) : a; input.focus(); } if ("reset" in b.dataset) { done.clear(); db = make(); put(s => { s.tasks = { ...s.tasks, [id]: [] }; }); draw(); } };
  draw();
}

/* ---------- Redis ---------- */
const words = l => [...l.matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]);
const num = s => { if (!/^-?\d+(\.\d+)?$/.test(s ?? "")) throw new Error("(error) ERR value is not an integer or out of range"); return +s; };
const str = v => (v == null ? "(nil)" : `"${v}"`), int = n => `(integer) ${n}`, arr = a => (a.length ? a.map((x, i) => `${i + 1}) "${x}"`).join("\n") : "(empty array)");
function redisRun(R, line) {
  const w = words(line), c = w[0].toUpperCase(), k = w[1], a = w.slice(2), need = n => { if (w.length < n) throw new Error(`(error) ERR wrong number of arguments for '${c.toLowerCase()}' command`); };
  for (const [key, v] of R) if (v.end && v.end <= Date.now()) R.delete(key);
  const at = (type, fresh) => { let v = R.get(k); if (v && v.type !== type) throw new Error("(error) WRONGTYPE Operation against a key holding the wrong kind of value"); if (!v && fresh) R.set(k, (v = { type, v: fresh() })); return v; };
  const tidy = () => { const v = R.get(k); if (v && v.type !== "string" && !(v.v.size ?? v.v.length)) R.delete(k); };
  const rank = () => [...(at("zset")?.v || [])].sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : 1));
  const cut = (L, s, e) => { s = num(s); e = num(e); if (s < 0) s += L.length; if (e < 0) e += L.length; return L.slice(Math.max(0, s), e + 1); };
  const range = (L, s, e, f) => { const r = cut(L, s, e); return arr(f ? r.flatMap(x => [x[0], x[1]]) : r.map(x => x[0])); };
  const edge = s => (s === "-inf" ? -Infinity : s === "+inf" || s === "inf" ? Infinity : +s.replace("(", ""));
  const add = by => { const v = at("string", () => "0"); if (!/^-?\d+$/.test(v.v)) throw new Error("(error) ERR value is not an integer or out of range"); v.v = String(+v.v + by); return int(v.v); };
  switch (c) {
    case "PING": return "PONG"; case "FLUSHALL": return "\f"; case "HELP": return "SET GET DEL EXISTS INCR INCRBY DECR EXPIRE TTL TYPE KEYS\nHSET HGET HGETALL HINCRBY · SADD SISMEMBER SMEMBERS SCARD\nZADD ZINCRBY ZSCORE ZRANGE ZREVRANGE ZREVRANK ZCOUNT ZCARD ZREMRANGEBYSCORE\nLPUSH RPUSH LPOP RPOP LRANGE LLEN · FLUSHALL";
    case "KEYS": return arr([...R.keys()]);
    case "SET": {
      need(3); const o = a.slice(1).map(x => x.toUpperCase()), nx = o.includes("NX"), xx = o.includes("XX"), ex = o.indexOf("EX"), px = o.indexOf("PX"); if ((nx && R.has(k)) || (xx && !R.has(k))) return "(nil)";
      if (o.some((x, i) => !["NX", "XX", "EX", "PX", "KEEPTTL"].includes(x) && !["EX", "PX"].includes(o[i - 1]))) throw new Error("(error) ERR syntax error");
      R.set(k, { type: "string", v: a[0], end: ex >= 0 ? Date.now() + num(o[ex + 1]) * 1000 : px >= 0 ? Date.now() + num(o[px + 1]) : 0 }); return "OK";
    }
    case "SETNX": need(3); if (R.has(k)) return int(0); R.set(k, { type: "string", v: a[0] }); return int(1);
    case "GET": need(2); return str(at("string")?.v); case "DEL": need(2); return int(w.slice(1).filter(x => R.delete(x)).length); case "EXISTS": need(2); return int(+R.has(k)); case "TYPE": need(2); return R.get(k)?.type || "none";
    case "INCR": need(2); return add(1); case "DECR": need(2); return add(-1); case "INCRBY": need(3); return add(num(a[0]));
    case "EXPIRE": need(3); if (!R.has(k)) return int(0); R.get(k).end = Date.now() + num(a[0]) * 1000; return int(1); case "TTL": need(2); return int(!R.has(k) ? -2 : R.get(k).end ? Math.ceil((R.get(k).end - Date.now()) / 1000) : -1);
    case "HSET": { need(4); const h = at("hash", () => new Map()).v; let n = 0; for (let i = 0; i + 1 < a.length; i += 2) { n += !h.has(a[i]); h.set(a[i], a[i + 1]); } return int(n); }
    case "HGET": need(3); return str(at("hash")?.v.get(a[0])); case "HGETALL": need(2); return arr([...(at("hash")?.v || [])].flat()); case "HINCRBY": { need(4); const h = at("hash", () => new Map()).v; h.set(a[0], String(num(h.get(a[0]) ?? "0") + num(a[1]))); return int(h.get(a[0])); }
    case "SADD": { need(3); const s = at("set", () => new Set()).v, n = s.size; a.forEach(x => s.add(x)); return int(s.size - n); } case "SISMEMBER": need(3); return int(+!!at("set")?.v.has(a[0])); case "SMEMBERS": need(2); return arr([...(at("set")?.v || [])]); case "SCARD": need(2); return int(at("set")?.v.size || 0);
    case "ZADD": { need(4); const z = at("zset", () => new Map()).v; let n = 0; for (let i = 0; i + 1 < a.length; i += 2) { const s = num(a[i]); n += !z.has(a[i + 1]); z.set(a[i + 1], s); } return int(n); }
    case "ZINCRBY": { need(4); const z = at("zset", () => new Map()).v; z.set(a[1], (z.get(a[1]) || 0) + num(a[0])); return str(z.get(a[1])); }
    case "ZSCORE": need(3); return str(at("zset")?.v.get(a[0])); case "ZCARD": need(2); return int(at("zset")?.v.size || 0); case "ZREVRANK": { need(3); const i = rank().reverse().findIndex(x => x[0] === a[0]); return i < 0 ? "(nil)" : int(i); }
    case "ZRANGE": case "ZREVRANGE": { need(4); const o = a.slice(2).map(x => x.toUpperCase()), L = rank(); if (c === "ZREVRANGE" || o.includes("REV")) L.reverse(); return range(L, a[0], a[1], o.includes("WITHSCORES")); }
    case "ZCOUNT": need(4); return int(rank().filter(x => x[1] >= edge(a[0]) && x[1] <= edge(a[1])).length);
    case "ZREMRANGEBYSCORE": { need(4); const L = rank().filter(x => (a[0][0] === "(" ? x[1] > edge(a[0]) : x[1] >= edge(a[0])) && (a[1][0] === "(" ? x[1] < edge(a[1]) : x[1] <= edge(a[1]))); L.forEach(x => R.get(k).v.delete(x[0])); tidy(); return int(L.length); }
    case "LPUSH": case "RPUSH": { need(3); const l = at("list", () => []).v; a.forEach(x => (c === "LPUSH" ? l.unshift(x) : l.push(x))); return int(l.length); }
    case "LPOP": case "RPOP": { need(2); const l = at("list")?.v, x = l && (c === "LPOP" ? l.shift() : l.pop()); tidy(); return str(x); } case "LRANGE": need(4); return arr(cut(at("list")?.v || [], a[0], a[1])); case "LLEN": need(2); return int(at("list")?.v.length || 0);
    default: throw new Error(`(error) ERR unknown command '${w[0]}'. This small Redis knows what HELP lists.`);
  }
}
export function redis(el) {
  const val = (R, k) => R.get(k)?.v, cmd = l => l.trim().split(/\s+/)[0].toUpperCase();
  terminal(el, {
    id: "redis", prompt: "redis>", hello: "A small Redis in your browser. HELP lists the commands.", run: redisRun,
    make: () => new Map([["hits:ana", { type: "zset", v: new Map([["r1", 40], ["r2", 55], ["r3", 98], ["r4", 120], ["r5", 131]]) }]]),
    tasks: [
      { q: "Somebody reads article 17. Count it in <code>views:17</code>, without reading the number first.", a: "INCR views:17", ok: (R, l) => /^INCR/i.test(l) && val(R, "views:17") >= 1, why: "Creating, adding and saving in one step." },
      { q: "Take the lock <code>lock:42</code> for 30 seconds, only if it's free. One command.", a: "SET lock:42 worker-1 NX EX 30", ok: (R, l, o) => cmd(l) === "SET" && /\bNX\b/i.test(l) && o === "OK" && R.get("lock:42")?.end > 0, why: "NX: only if it's free. EX: it ends by itself if you crash." },
      { q: "Now you're worker 2. Try to take the same lock.", a: "SET lock:42 worker-2 NX EX 30", ok: (R, l, o) => cmd(l) === "SET" && /\bNX\b/i.test(l) && /lock:42/.test(l) && o === "(nil)", why: "<code>(nil)</code> means that someone else has it." },
      { q: "A login limit: count a try in <code>login:ana</code>, then let the counter disappear after 60 seconds.", a: R => (R.has("login:ana") ? "EXPIRE login:ana 60" : "INCR login:ana"), ok: R => val(R, "login:ana") >= 1 && R.get("login:ana").end > 0, why: "INCR, then EXPIRE. If you crash between the two, the counter stays for ever. That's why both go in a Lua script." },
      { q: "Give Ana 50, Ben 80 and Cleo 65 points in <code>board</code>.", a: "ZADD board 50 ana 80 ben 65 cleo", ok: R => { const z = val(R, "board"); return z?.size >= 3 && [...z.values()].includes(80); }, why: "A sorted set is in order at all times." },
      { q: "Get the best two, with their points.", a: "ZREVRANGE board 0 1 WITHSCORES", ok: (R, l, o) => /^ZREV|REV/i.test(l) && /WITHSCORES/i.test(l) && /ben/i.test(o) && /cleo/i.test(o) && !/ana/i.test(o) },
      { q: "<code>hits:ana</code> holds the times of Ana's requests, as scores. It's second 150, and the window is 60 seconds. Remove what is older than second 90.", a: "ZREMRANGEBYSCORE hits:ana 0 90", ok: R => { const z = val(R, "hits:ana"); return z && z.size === 3; }, why: "Then ZCARD counts what is left. That's the sliding log." },
    ],
  });
}

/* ---------- MongoDB ---------- */
/** Reads values as the shell writes them: { name: 'Ana', $inc: { n: 1 } }, [1, 2], ObjectId isn't needed. */
function values(t) {
  let i = 0; const ws = () => { while (/\s/.test(t[i] || "")) i++; }, fail = () => { throw new Error(`SyntaxError: something is wrong near “${t.slice(Math.max(0, i - 8), i + 6)}”`); };
  function val() {
    ws(); const c = t[i];
    if (c === "{") { i++; const o = {}; for (;;) { ws(); if (t[i] === "}") { i++; return o; } let k; if (/["']/.test(t[i])) k = val(); else { const m = /^[\w$.]+/.exec(t.slice(i)); if (!m) fail(); k = m[0]; i += k.length; } ws(); if (t[i++] !== ":") fail(); o[k] = val(); ws(); if (t[i] === ",") i++; else if (t[i] !== "}") fail(); } }
    if (c === "[") { i++; const a = []; for (;;) { ws(); if (t[i] === "]") { i++; return a; } a.push(val()); ws(); if (t[i] === ",") i++; else if (t[i] !== "]") fail(); } }
    if (/["']/.test(c)) { const e = t.indexOf(c, i + 1); if (e < 0) fail(); const s = t.slice(i + 1, e); i = e + 1; return s; }
    const m = /^(-?\d+(\.\d+)?|true|false|null)/.exec(t.slice(i)); if (!m) fail(); i += m[0].length; return JSON.parse(m[0]);
  }
  const out = []; ws(); while (i < t.length) { out.push(val()); ws(); if (t[i] === ",") i++; else if (i < t.length) fail(); ws(); } return out;
}
const get = (d, p) => p.split(".").reduce((o, k) => o?.[k], d), same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const OPS = { $gt: (a, b) => a > b, $gte: (a, b) => a >= b, $lt: (a, b) => a < b, $lte: (a, b) => a <= b, $ne: (a, b) => !same(a, b), $in: (a, b) => b.some(x => same(a, x)), $exists: (a, b) => (a !== undefined) === b };
const fits = (d, f = {}) => Object.entries(f).every(([k, v]) => { const x = get(d, k); if (v && typeof v === "object" && Object.keys(v)[0]?.[0] === "$") return Object.entries(v).every(([o, y]) => { if (!OPS[o]) throw new Error(`MongoServerError: unknown operator: ${o}`); return OPS[o](x, y); }); return Array.isArray(x) && !Array.isArray(v) ? x.some(y => same(y, v)) : same(x, v); });
const show = v => JSON.stringify(v, null, 1).replace(/\n\s*/g, " ").replace(/"([\w$]+)":/g, "$1:");
function mongoRun(M, line) {
  const t = line.replace(/;\s*$/, ""), m = /^db\.(\w+)\.(\w+)\(([\s\S]*?)\)((?:\.\w+\([^()]*\))*)$/.exec(t);
  if (/^show\s+(collections|tables)$/i.test(t)) return Object.keys(M).join("\n"); if (/^help$/i.test(t)) return "db.<collection>. insertOne insertMany find findOne updateOne updateMany\nfindOneAndUpdate deleteOne deleteMany countDocuments createIndex getIndexes\nfind() can be followed by .sort({…}) and .limit(n) · show collections";
  if (!m) throw new Error("Write it as db.users.find({ name: \"Ana\" }). HELP lists what this small shell knows.");
  const [, name, fn, inside, more] = m, C = (M[name] ||= { docs: [], idx: [], next: 1 }), a = values(inside);
  const unique = (d, self) => { for (const x of C.idx) if (x.unique) { const K = Object.keys(x.key), hit = C.docs.find(o => o !== self && K.every(k => same(get(o, k), get(d, k)))); if (hit) throw new Error(`MongoServerError: E11000 duplicate key error collection: test.${name} index: ${x.name} dup key: ${show(Object.fromEntries(K.map(k => [k, get(d, k) ?? null])))}`); } };
  const insert = d => { if (!d || Array.isArray(d) || typeof d !== "object") throw new Error("MongoInvalidArgumentError: Document must be a valid object"); const x = { _id: d._id ?? `id${C.next++}`, ...d }; if (C.docs.some(o => same(o._id, x._id))) throw new Error(`MongoServerError: E11000 duplicate key error collection: test.${name} index: _id_ dup key: { _id: ${JSON.stringify(x._id)} }`); unique(x); C.docs.push(x); return x; };
  const change = (d, u, fresh) => { const o = structuredClone(d); if (!u || Object.keys(u).some(k => k[0] !== "$")) throw new Error("MongoInvalidArgumentError: Update document requires atomic operators, such as $set"); for (const [op, f] of Object.entries(u)) for (const [k, v] of Object.entries(f)) { if (op === "$set" || (op === "$setOnInsert" && fresh)) o[k] = v; else if (op === "$inc") o[k] = (o[k] || 0) + v; else if (op === "$unset") delete o[k]; else if (op === "$push") (o[k] ||= []).push(v); else if (op !== "$setOnInsert") throw new Error(`MongoServerError: Unknown modifier: ${op}`); } return o; };
  const update = (all, back) => {
    const L = C.docs.filter(d => fits(d, a[0])), hit = all ? L : L.slice(0, 1);
    if (!hit.length && a[2]?.upsert) { const base = Object.fromEntries(Object.entries(a[0]).filter(([, v]) => !(v && typeof v === "object"))); const x = insert(change(base, a[1], true)); return back ? (a[2].returnDocument === "after" ? show(x) : "null") : `{ matchedCount: 0, modifiedCount: 0, upsertedId: ${JSON.stringify(x._id)} }`; }
    let was = null, now = null, n = 0; for (const d of hit) { const o = change(d, a[1]); unique(o, d); was = structuredClone(d); if (!same(o, d)) n++; for (const k of Object.keys(d)) delete d[k]; now = Object.assign(d, o); }
    return back ? (now ? show(a[2]?.returnDocument === "after" ? now : was) : "null") : `{ matchedCount: ${hit.length}, modifiedCount: ${n} }`;
  };
  switch (fn) {
    case "insertOne": return `{ acknowledged: true, insertedId: ${JSON.stringify(insert(a[0])._id)} }`; case "insertMany": return `{ acknowledged: true, insertedIds: ${show(a[0].map(d => insert(d)._id))} }`;
    case "find": case "findOne": {
      let L = C.docs.filter(d => fits(d, a[0])); for (const [, f, x] of more.matchAll(/\.(\w+)\(([^()]*)\)/g)) { const [v] = values(x); if (f === "sort") L = [...L].sort((p, q) => { for (const [k, w] of Object.entries(v)) { const s = get(p, k), r = get(q, k); if (!same(s, r)) return (s < r ? -1 : 1) * w; } return 0; }); else if (f === "limit") L = L.slice(0, v); }
      return fn === "findOne" ? (L[0] ? show(L[0]) : "null") : L.map(show).join("\n") || "(nothing)";
    }
    case "countDocuments": return String(C.docs.filter(d => fits(d, a[0])).length); case "updateOne": return update(false); case "updateMany": return update(true); case "findOneAndUpdate": return update(false, true);
    case "deleteOne": case "deleteMany": { const L = C.docs.filter(d => fits(d, a[0])).slice(0, fn === "deleteOne" ? 1 : undefined); C.docs = C.docs.filter(d => !L.includes(d)); return `{ acknowledged: true, deletedCount: ${L.length} }`; }
    case "createIndex": { const key = a[0], x = { key, unique: !!a[1]?.unique, name: Object.entries(key).flat().join("_") }; if (x.unique) { const seen = new Set(); for (const d of C.docs) { const s = JSON.stringify(Object.keys(key).map(k => get(d, k) ?? null)); if (seen.has(s)) throw new Error(`MongoServerError: Index build failed: E11000 duplicate key error collection: test.${name} index: ${x.name}`); seen.add(s); } } C.idx.push(x); return x.name; }
    case "getIndexes": return [{ key: { _id: 1 }, name: "_id_" }, ...C.idx].map(show).join("\n");
    default: throw new Error(`TypeError: db.${name}.${fn} is not a function here. HELP lists what this small shell knows.`);
  }
}
export function mongo(el) {
  const uniq = (M, c, keys) => M[c]?.idx.some(x => x.unique && keys.every(k => k in x.key) && Object.keys(x.key).length === keys.length);
  terminal(el, {
    id: "mongo", prompt: ">", hello: "A small MongoDB shell with users, jobs and posts. HELP lists the commands.", run: mongoRun,
    make: () => ({ users: { docs: [{ _id: 1, name: "Ana", email: "ana@mail.com" }, { _id: 2, name: "Ben", email: "ben@mail.com" }], idx: [], next: 3 }, jobs: { docs: [1, 2, 3].map(i => ({ _id: i, type: "resize", status: "waiting" })), idx: [], next: 4 }, posts: { docs: [{ _id: 1, title: "Hello", likes: 4 }], idx: [], next: 2 } }),
    tasks: [
      { q: "Make sure that no two <code>users</code> have the same <code>email</code>.", a: "db.users.createIndex({ email: 1 }, { unique: true })", ok: M => uniq(M, "users", ["email"]), why: "Now the database refuses it, whatever your code does." },
      { q: "Add another user with <code>ana@mail.com</code> and read the error.", a: "db.users.insertOne({ name: \"Eve\", email: \"ana@mail.com\" })", ok: (M, l, o, bad) => bad && /E11000/.test(o), why: "E11000. Your code catches it and says “already registered”." },
      { q: "Claim one waiting job for worker <code>w1</code>: check and change in one step.", a: "db.jobs.findOneAndUpdate({ status: \"waiting\" }, { $set: { status: \"active\", worker: \"w1\" } })", ok: (M, l) => /findOneAndUpdate/.test(l) && /waiting/.test(l) && M.jobs.docs.some(d => d.status === "active"), why: "The status is in the filter, so a second worker gets another job." },
      { q: "Post 1 gets a like. Don't read the number first.", a: "db.posts.updateOne({ _id: 1 }, { $inc: { likes: 1 } })", ok: M => M.posts.docs[0]?.likes > 4, why: "<code>$inc</code> can't lose a like." },
      { q: "Count a visit of page <code>home</code> in <code>visits</code>. The document may not exist yet.", a: "db.visits.updateOne({ page: \"home\" }, { $inc: { n: 1 } }, { upsert: true })", ok: M => M.visits?.docs.some(d => d.page === "home" && Object.values(d).some(x => typeof x === "number" && x > 0)), why: "Upsert: change it, or make it if it isn't there. With a unique index on page, two at once don't make two." },
      { q: "In <code>likes</code>, a <code>user</code> may like a <code>post</code> only once.", a: "db.likes.createIndex({ user: 1, post: 1 }, { unique: true })", ok: M => uniq(M, "likes", ["user", "post"]), why: "A compound unique index: the pair has to be unique, not each part." },
    ],
  });
}
