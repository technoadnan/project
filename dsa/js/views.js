/* Draws one variable of a running program as a picture. Every view is a pure function:
   (spec, state, node table, width) -> { els, w, h }. paint() then updates an <svg> in place,
   matching elements by key, so CSS can animate whatever moved. */
import { bare, show } from "./util.js";

const CH = 8.45;                                 // width of one mono character at 14px
const PTR = ["a", "b", "c", "d"];                // pointer colours, in order
const tw = s => String(s).length * CH;
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** "i-1", "right%n", "3" evaluated against the current variables. */
export function calc(expr, st) {
  const m = String(expr).match(/[A-Za-z_]\w*|\d+|[+\-%]/g);
  if (!m) return null;
  let v = null, op = "+";
  for (const t of m) {
    if ("+-%".includes(t)) { op = t; continue; }
    const x = /^\d/.test(t) ? +t : st[t];
    if (typeof x !== "number") return null;
    v = v === null ? x : op === "+" ? v + x : op === "-" ? v - x : ((v % x) + x) % x;
  }
  return v;
}

export function parseViz(src) {
  return (src || "").split(";").map(s => s.trim()).filter(Boolean).map(s => {
    const [kind, ...rest] = s.split(/\s+/);
    const o = { kind, name: rest[0], args: [], opt: {} };
    for (const t of rest.slice(1)) { const [k, v] = t.split("="); v === undefined ? o.args.push(t) : (o.opt[k] = v); }
    if (kind === "tree" || kind === "list" || kind === "trail") { o.args = rest; o.name = ""; }
    return o;
  });
}

const items = v => (typeof v === "string" ? [...v] : Array.isArray(v) ? v : null);

/* ---------- rows of cells: arr, str, dp, hist ---------- */
function row(o, st, _, W, prev) {
  const list = items(st[o.name]);
  if (!list) return null;
  if (o.flow) return chips(o, st, _, W, prev);
  const n = list.length, text = list.map(x => (x === true ? "T" : x === false ? "·" : clip(bare(x), 26)));
  const longest = Math.max(1, ...text.map(t => t.length));
  const ptrs = o.args.map((e, k) => ({ name: e.split("%")[0], at: calc(e, st), k })).filter(p => p.at !== null);
  const rng = s => { if (!s) return null; const [a, b] = s.split(":"); const x = calc(a, st), y = calc(b, st); return x === null || y === null ? null : [x, y]; };
  const win = rng(o.opt.win), keep = rng(o.opt.keep);
  const inside = (r, i) => r && i >= r[0] && i <= r[1] || (r && r[1] >= n && r[0] <= r[1] && i + n <= r[1] && i + n >= r[0]);
  const cls = i => ["cell", win && inside(win, i) && "in", keep && !inside(keep, i) && "out", ptrs[0]?.at === i && "cur",
    prev && prev[o.name] && JSON.stringify(items(prev[o.name])[i]) !== JSON.stringify(list[i]) && "hit"].filter(Boolean).join(" ");
  const pad = 30, avail = W - pad * 2;
  const cw = Math.max(30, Math.min(Math.max(44, longest * CH + 16), avail / Math.max(n, 1)));
  const els = [];

  if (longest * CH + 8 > cw && longest > 3) {                          // long items: one per line
    const rh = 34, x0 = 96, w = Math.min(W - x0 - 4, longest * CH + 24);
    list.forEach((_, i) => {
      els.push({ k: "i" + i, t: "text", x: x0 - 14, y: i * rh + 17, text: i, cls: "idx end" });
      els.push({ k: "c" + i, t: "box", x: x0, y: i * rh + 2, w, h: 30, text: text[i], cls: cls(i) + " left" });
    });
    ptrs.forEach(p => { if (p.at >= -1 && p.at <= n) els.push({ k: "p" + p.name, t: "side", x: x0 - 34, y: Math.min(Math.max(p.at, -0.5), n - .3) * rh + 17, text: p.name, cls: "ptr " + PTR[p.k % 4] }); });
    return { els, w: W, h: n * rh + 6 };
  }
  const tall = o.kind === "hist" ? 110 : 0, y0 = tall + (tall ? 20 : 2), ch = 44;
  const x0 = pad;
  if (tall) {
    const top = Math.max(1, ...list.filter(x => typeof x === "number"));
    list.forEach((v, i) => {
      const h = Math.max(3, (Math.max(0, v) / top) * tall);
      els.push({ k: "c" + i, t: "bar", x: x0 + i * cw + 3, y: y0 - h, w: cw - 6, h, text: text[i], cls: cls(i) });
    });
  } else list.forEach((_, i) => els.push({ k: "c" + i, t: "box", x: x0 + i * cw + 2, y: y0, w: cw - 4, h: ch, text: text[i], cls: cls(i) }));
  const yi = tall ? y0 + 16 : y0 + ch + 15;
  list.forEach((_, i) => els.push({ k: "i" + i, t: "text", x: x0 + i * cw + cw / 2, y: yi, text: i, cls: "idx" }));
  const lane = {};
  ptrs.forEach(p => {
    const at = Math.max(-1, Math.min(n, p.at)), s = (lane[at] = (lane[at] ?? -1) + 1);
    const x = at < 0 ? x0 - 14 : at >= n ? x0 + n * cw + 14 : x0 + at * cw + cw / 2;
    els.push({ k: "p" + p.name + p.k, t: "ptr", x, y: yi + 22 + s * 18, text: p.name, first: s === 0, cls: "ptr " + PTR[p.k % 4] });
  });
  return { els, w: Math.max(W, n * cw + pad * 2), h: yi + 14 + (o.args.length ? 24 + 18 * Math.min(o.args.length - 1, 3) : 0) };
}

/* ---------- chips that flow: map, set, stack, queue ---------- */
function chips(o, st, nodes, W, prev) {
  const v = st[o.name], put = x => (typeof x === "string" ? x : x && nodes?.[x.$n] ? bare(nodes[x.$n][0]) : show(x, nodes));
  if (v === undefined || v === null) return null;
  const isMap = !!v.$m, list = isMap ? v.$m.map(([k, x]) => [put(k), put(x)]) : (v.$s || (Array.isArray(v) ? v : [])).map(x => [put(x)]);
  const old = prev && prev[o.name] ? show(prev[o.name]) : null;
  const els = []; let x = 0, y = 2; const seen = {};
  if (!list.length) els.push({ k: "none", t: "text", x: 2, y: 20, text: "empty", cls: "note start" });
  list.forEach((p, i) => {
    const a = clip(p[0], 22), b = p[1] === undefined ? null : clip(p[1], 26), wa = Math.max(34, tw(a) + 18), wb = b === null ? 0 : Math.max(32, tw(b) + 18);
    if (x + wa + wb > W && x > 0) { x = 0; y += 44; }
    const base = o.kind === "arr" ? i : o.kind === "map" || o.kind === "set" ? p[0] : (o.kind === "queue" ? p[0] : i + p[0]);
    const k = base + "#" + (seen[base] = (seen[base] || 0) + 1);
    const end = (o.kind === "stack" && i === list.length - 1) || (o.kind === "queue" && i === 0);
    els.push({ k: "k" + k, t: "box", x, y, w: wa, h: 36, text: a, cls: "cell " + (isMap ? "key" : end ? "cur" : "") });
    if (b !== null) els.push({ k: "v" + k, t: "box", x: x + wa - 1, y, w: wb, h: 36, text: b, cls: "cell val" + (old && !old.includes(show(v.$m[i][0]) + ": " + show(v.$m[i][1])) ? " hit" : "") });
    if (end) els.push({ k: "end", t: "text", x: x + wa / 2, y: y + 51, text: o.kind === "stack" ? "top" : "next", cls: "note" });
    x += wa + wb + 8;
  });
  return { els, w: W, h: y + (o.kind === "stack" || o.kind === "queue" ? 60 : 42) };
}

/* ---------- heap as a small tree ---------- */
function heap(o, st, _, W) {
  const list = st[o.name];
  if (!Array.isArray(list)) return null;
  const text = list.map(x => clip(Array.isArray(x) ? x.map(bare).join(", ") : bare(x), 18)), els = [];
  if (!list.length) return { els: [{ k: "none", t: "text", x: 2, y: 20, text: "empty", cls: "note start" }], w: W, h: 44 };
  const deep = Math.floor(Math.log2(list.length)), pos = [], seen = {};
  text.forEach((t, i) => {
    const d = Math.floor(Math.log2(i + 1)), slots = 2 ** d, w = Math.max(38, tw(t) + 16);
    pos.push({ x: ((i + 1 - slots) + .5) * (W / slots), y: d * 54 + 4, w: Math.min(w, W / slots - 4) });
    if (i) { const p = pos[(i - 1) >> 1]; els.push({ k: "e" + i, t: "line", x1: p.x, y1: p.y + 32, x2: pos[i].x, y2: pos[i].y, cls: "edge" }); }
  });
  text.forEach((t, i) => { const k = t + "#" + (seen[t] = (seen[t] || 0) + 1); els.push({ k, t: "box", x: pos[i].x - pos[i].w / 2, y: pos[i].y, w: pos[i].w, h: 32, text: t, cls: "cell round" + (i ? "" : " cur") }); });
  els.push({ k: "next", t: "text", x: pos[0].x + pos[0].w / 2 + 10, y: 24, text: "comes out next", cls: "note start" });
  return { els, w: W, h: deep * 54 + 42 };
}

/* ---------- table ---------- */
function grid(o, st, _, W, prev) {
  let g = st[o.name];
  if (!Array.isArray(g)) return null;
  g = g.map(r => items(r) || []);
  const old = prev && Array.isArray(prev[o.name]) ? prev[o.name].map(r => items(r) || []) : null;
  const cols = Math.max(1, ...g.map(r => r.length)), r = calc(o.args[0] || "", st), c = calc(o.args[1] || "", st);
  const text = g.map(row => row.map(x => clip(x === true ? "T" : x === false ? "·" : bare(x), 8)));
  const longest = Math.max(1, ...text.flat().map(t => t.length));
  const cw = Math.max(30, Math.min(Math.max(40, longest * CH + 12), (W - 30) / cols)), ch = 34, els = [];
  for (let j = 0; j < cols; j++) els.push({ k: "x" + j, t: "text", x: 28 + j * cw + cw / 2, y: 11, text: j, cls: "idx" + (j === c ? " on" : "") });
  g.forEach((row, i) => {
    els.push({ k: "y" + i, t: "text", x: 14, y: 22 + i * ch + ch / 2, text: i, cls: "idx" + (i === r ? " on" : "") });
    row.forEach((_, j) => els.push({ k: i + "," + j, t: "box", x: 28 + j * cw + 1.5, y: 22 + i * ch + 1.5, w: cw - 3, h: ch - 3, text: text[i][j],
      cls: "cell" + (i === r && j === c ? " cur" : "") + (old && old[i] && old[i][j] !== undefined && JSON.stringify(old[i][j]) !== JSON.stringify(row[j]) ? " hit" : "") }));
  });
  return { els, w: Math.max(W, 30 + cols * cw), h: 24 + g.length * ch };
}

/* ---------- linked list: nodes stay put, only arrows change ---------- */
function list(o, st, nodes, W) {
  if (!nodes || !nodes.length) return null;
  const lead = o.lead ?? -1, per = Math.max(3, Math.floor((W - 24) / 66)), els = [], slot = i => (lead < 0 ? i : i === lead ? 0 : i < lead ? i + 1 : i), at = j => { const i = slot(j); return { x: 14 + (i % per) * 66, y: 40 + Math.floor(i / per) * 104 }; };
  nodes.forEach((nd, i) => {
    const p = at(i), n = nd[1];
    els.push({ k: "c" + i, t: "box", x: p.x, y: p.y, w: 42, h: 38, text: clip(bare(nd[0]), 5), cls: "cell round" });
    if (n === null) els.push({ k: "a" + i, t: "path", d: `M${p.x + 42},${p.y + 19}h10m0,-6v12`, cls: "edge" });
    else {
      const q = at(n), same = q.y === p.y;
      const d = same && slot(n) === slot(i) + 1 ? `M${p.x + 42},${p.y + 19}L${q.x - 3},${q.y + 19}`
        : same ? `M${p.x + 21},${p.y}C${p.x + 21},${p.y - 30} ${q.x + 21},${q.y - 30} ${q.x + 21},${q.y - 3}`
          : `M${p.x + 42},${p.y + 19}C${p.x + 70},${p.y + 40} ${q.x - 24},${q.y - 30} ${q.x - 3},${q.y + 14}`;
      els.push({ k: "a" + i, t: "path", d, cls: "edge arrow" + (same && slot(n) < slot(i) ? " back" : "") });
    }
  });
  const lane = {};
  o.args.forEach((name, k) => {
    const v = st[name]; if (!v || typeof v !== "object" || !("$n" in v)) return;
    const p = at(v.$n), s = (lane[v.$n] = (lane[v.$n] ?? -1) + 1);
    els.push({ k: "p" + name, t: "ptr", x: p.x + 21, y: p.y + 52 + s * 17, text: name, first: s === 0, cls: "ptr " + (k ? PTR[(k - 1) % 4] : "d") });
  });
  return { els, w: W, h: 104 * Math.ceil(nodes.length / per) + 22 };
}

/* ---------- tree ---------- */
function tree(o, st, nodes, W) {
  if (!nodes || !nodes.length) return null;
  const kid = new Set(nodes.flatMap(n => [n[1], n[2]]).filter(x => x !== null)), pos = {}; let col = 0, deep = 0;
  const walk = (i, d) => { if (i === null || i === undefined || pos[i]) return; pos[i] = { d }; walk(nodes[i][1], d + 1); pos[i].c = col++; walk(nodes[i][2], d + 1); deep = Math.max(deep, d); };
  nodes.forEach((_, i) => { if (!kid.has(i)) { walk(i, 0); col += .6; } });
  const dx = Math.min(58, (W - 40) / Math.max(1, col)), x0 = (W - dx * (col - .6)) / 2 + dx / 2, els = [];
  const X = i => x0 + pos[i].c * dx, Y = i => 24 + pos[i].d * 62;
  nodes.forEach((n, i) => [n[1], n[2]].forEach((c, s) => c !== null && els.push({ k: "e" + i + (s ? "r" : "l"), t: "line", x1: X(i), y1: Y(i), x2: X(c), y2: Y(c), cls: "edge" })));
  const marks = {};
  o.args.forEach((name, k) => {
    const v = st[name]; if (v === undefined || v === null || name === "root") return;
    const hits = typeof v === "object" && "$n" in v ? [v.$n] : typeof v !== "object" ? nodes.map((n, i) => (n[0] === v ? i : -1)).filter(i => i >= 0) : [];
    hits.forEach(i => (marks[i] ??= []).push([name, k]));
  });
  nodes.forEach((n, i) => {
    const m = marks[i];
    els.push({ k: "n" + i, t: "circle", x: X(i), y: Y(i), r: Math.min(19, dx / 2 + 4), text: clip(bare(n[0]), 4), cls: "cell" + (m ? " " + (m.some(([x]) => x === "node") ? "cur" : "mark") : "") });
  });
  const lane = {};
  o.args.forEach((name, k) => Object.entries(marks).forEach(([i, m]) => m.forEach(([x]) => {
    if (x !== name) return; const s = (lane[i] = (lane[i] ?? -1) + 1);
    els.push({ k: "p" + name, t: "text", x: X(i), y: Y(i) + 32 + s * 15, text: name, cls: "ptr " + PTR[Math.max(0, k - (o.args[0] === "root" ? 1 : 0)) % 4] });
  })));
  return { els, w: W, h: 24 + deep * 62 + 56 };
}

/* ---------- graph ---------- */
const layouts = new Map();
function edgesOf(adj) {
  const rows = Array.isArray(adj) ? adj.map((r, i) => [i, r]) : adj?.$m || [], out = [];
  rows.forEach(([a, r]) => (Array.isArray(r) ? r : []).forEach(x => out.push(Array.isArray(x) ? [a, x[0], x.length === 2 ? x[1] : null] : [a, x, null])));
  return { ids: rows.map(r => r[0]), out };
}
function place(full, W) {
  const key = show(full) + Math.round(W / 40); if (layouts.has(key)) return layouts.get(key);
  const { ids, out } = edgesOf(full), H = Math.max(190, Math.min(250, W * .62)), n = ids.length;
  const p = ids.map((_, i) => ({ x: W / 2 + Math.cos(i / n * 6.283 - 2.4) * W * .3, y: H / 2 + Math.sin(i / n * 6.283 - 2.4) * H * .32 }));
  const ix = new Map(ids.map((d, i) => [String(d), i]));
  for (let s = 0; s < 260; s++) {
    const f = p.map(q => ({ x: (W / 2 - q.x) * .006, y: (H / 2 - q.y) * .012 }));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dx = p[i].x - p[j].x || .1, dy = p[i].y - p[j].y || .1, d2 = dx * dx + dy * dy, k = 2600 / d2; f[i].x += dx * k * .1; f[i].y += dy * k * .1; f[j].x -= dx * k * .1; f[j].y -= dy * k * .1; }
    out.forEach(([a, b]) => { const i = ix.get(String(a)), j = ix.get(String(b)); if (j === undefined || i === j) return; const dx = p[j].x - p[i].x, dy = p[j].y - p[i].y, d = Math.hypot(dx, dy) || 1, k = (d - 100) * .03; f[i].x += dx / d * k; f[i].y += dy / d * k; f[j].x -= dx / d * k; f[j].y -= dy / d * k; });
    p.forEach((q, i) => { q.x = Math.max(28, Math.min(W - 28, q.x + f[i].x)); q.y = Math.max(24, Math.min(H - 34, q.y + f[i].y)); });
  }
  const L = { pos: new Map(ids.map((d, i) => [String(d), p[i]])), H }; layouts.set(key, L); return L;
}
function graph(o, st, _, W, prev, full) {
  const adj = st[o.name]; if (!adj) return null;
  const { pos, H } = place(full?.[o.name] || adj, W), { ids, out } = edgesOf(adj), els = [];
  const pair = new Map(out.map(([a, b, w]) => [a + ">" + b, w]));
  const cur = st[o.args[0]], extra = o.args[1] && st[o.args[1]];
  const info = id => {
    if (!extra) return null;
    if (extra.$m) { const e = extra.$m.find(([k]) => String(k) === String(id)); return e ? bare(e[1]) : null; }
    if (extra.$s) return extra.$s.some(x => String(x) === String(id)) ? "" : null;
    if (Array.isArray(extra)) return extra[id] === undefined ? null : bare(extra[id]);
    return null;
  };
  out.forEach(([a, b, w]) => {
    const p = pos.get(String(a)), q = pos.get(String(b)); if (!p || !q) return;
    const both = pair.has(b + ">" + a) && pair.get(b + ">" + a) === w; if (both && String(a) > String(b)) return;
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1, ux = (q.x - p.x) / d, uy = (q.y - p.y) / d, bend = !both && pair.has(b + ">" + a) ? 14 : 0;
    const sx = p.x + ux * 18, sy = p.y + uy * 18, ex = q.x - ux * (both ? 18 : 22), ey = q.y - uy * (both ? 18 : 22), mx = (sx + ex) / 2 - uy * bend, my = (sy + ey) / 2 + ux * bend;
    els.push({ k: "e" + a + ">" + b, t: "path", d: `M${sx},${sy}Q${mx},${my} ${ex},${ey}`, cls: "edge" + (both ? "" : " arrow") + (String(a) === String(cur) || (both && String(b) === String(cur)) ? " lit" : "") });
    if (w !== null) els.push({ k: "w" + a + ">" + b, t: "text", x: mx - uy * 11, y: my + ux * 11, text: bare(w), cls: "note weight" });
  });
  ids.forEach(id => {
    const p = pos.get(String(id)), v = info(id), cls = "cell" + (v !== null && !["∞", "-1", "0"].includes(v) || (v === "0" && !!extra?.$m) ? " mark" : "") + (String(id) === String(cur) && typeof cur !== "object" ? " cur" : "");
    els.push({ k: "n" + id, t: "circle", x: p.x, y: p.y, r: 17, text: clip(bare(id), 4), cls });
    if (v) els.push({ k: "v" + id, t: "text", x: p.x, y: p.y + 31, text: clip(v, 8), cls: "note value" });
  });
  return { els, w: W, h: H };
}

/* ---------- intervals on one time axis ---------- */
function intervals(o, st, _, W, prev, full, scale) {
  const list = st[o.name]; if (!Array.isArray(list)) return null;
  const [lo, hi] = scale, x = v => 8 + (Math.max(lo, Math.min(hi, v)) - lo) / Math.max(1, hi - lo) * (W - 86), els = [], i = calc(o.args[0] || "", st);
  list.forEach((v, k) => {
    if (!Array.isArray(v)) return;
    const a = v[0], b = v[1], w = Math.max(6, x(b) - x(a));
    els.push({ k: "b" + k, t: "box", x: x(a), y: k * 28 + 2, w, h: 20, text: "", cls: "cell span" + (k === i ? " cur" : "") });
    els.push({ k: "t" + k, t: "text", x: x(a) + w + 8, y: k * 28 + 12, text: bare(a) + "–" + bare(b) + v.slice(2).map(z => " · " + bare(z)).join(""), cls: "note start" });
  });
  if (!list.length) els.push({ k: "none", t: "text", x: 2, y: 14, text: "empty", cls: "note start" });
  return { els, w: W, h: Math.max(1, list.length) * 28 + 4 };
}

function bits(o, st, _, W, prev) {
  const v = st[o.name]; if (typeof v !== "number") return null;
  const n = v > 255 ? 16 : 8, u = v < 0 ? v + 2 ** n : v, cw = Math.min(38, (W - 70) / n), els = [];
  for (let i = 0; i < n; i++) {
    const b = Math.floor(u / 2 ** (n - 1 - i)) % 2, was = prev && typeof prev[o.name] === "number" ? Math.floor((prev[o.name] < 0 ? prev[o.name] + 2 ** n : prev[o.name]) / 2 ** (n - 1 - i)) % 2 : b;
    els.push({ k: "b" + i, t: "box", x: i * cw + 1, y: 2, w: cw - 3, h: 36, text: b, cls: "cell" + (b ? " in" : " zero") + (was !== b ? " hit" : "") });
    if (n === 8) els.push({ k: "i" + i, t: "text", x: i * cw + cw / 2, y: 52, text: 2 ** (n - 1 - i), cls: "idx" });
  }
  els.push({ k: "dec", t: "text", x: n * cw + 12, y: 21, text: "= " + v, cls: "note start value" });
  return { els, w: W, h: 60 };
}

/* ---------- every value a variable has had ---------- */
function trail(o, st, _, W, prev, full, scale, f) {
  const els = []; let y = 2;
  o.args.forEach((name, k) => {
    const v = f.trails?.[name] || []; let x = 62, y0 = y;
    els.push({ k: "n" + name, t: "text", x: 0, y: y + 17, text: name, cls: "ptr start " + PTR[k % 4] });
    v.forEach((t, i) => { const w = Math.max(38, tw(t) + 14); if (x + w > W) { x = 62; y += 40; } els.push({ k: name + i, t: "box", x, y, w, h: 34, text: t, cls: "cell" + (i === v.length - 1 ? " cur" : " old") }); x += w + 5; });
    y += 46;
  });
  return { els, w: W, h: y };
}

/* ---------- the calls of a recursion as a tree ---------- */
export const splitArgs = s => { const out = []; let d = 0, q = "", cur = ""; for (const c of s) { if (q) { if (c === q) q = ""; } else if (c === "'" || c === '"') q = c; else if ("([{".includes(c)) d++; else if (")]}".includes(c)) d--; if (c === "," && !d && !q) { out.push(cur.trim()); cur = ""; } else cur += c; } if (cur.trim()) out.push(cur.trim()); return out; };
export function callTree(frames, W) {
  const all = []; let open = [], prev = [];
  frames.forEach((f, i) => {
    let k = 0; while (k < prev.length && k < f.calls.length && prev[k] === f.calls[k]) k++;
    if (f.calls !== prev) { open = open.slice(0, k); for (; k < f.calls.length; k++) { const n = { label: f.calls[k], up: open[k - 1] ?? null, born: i, kids: [], d: k }; if (n.up !== null) all[n.up].kids.push(all.length); open.push(all.length); all.push(n); } prev = f.calls; }
    f.at = open[open.length - 1];
    if (f.at !== undefined && /^return /.test(f.t || "")) { all[f.at].ret = f.t.slice(7); all[f.at].end = i; }
  });
  const name = l => l.split("(")[0], groups = {};
  all.forEach(n => (groups[name(n.label)] ??= []).push(n));
  for (const g of Object.values(groups)) { const A = g.map(n => splitArgs(n.label.slice(n.label.indexOf("(") + 1, -1))), same = A[0].map((x, j) => g.length > 1 && A.every(a => a[j] === x)); g.forEach((n, i) => (n.text = n.up === null && g.length === 1 && all.length > 1 ? name(n.label) : clip(name(n.label) + "(" + A[i].filter((_, j) => !same[j]).join(", ") + ")", 16))); }
  const deep = Math.max(0, ...all.map(n => n.d)); let leaf = 0;
  const cell = Math.max(44, ...all.map(n => tw(n.text) * .93 + 14)), place = i => { const n = all[i]; if (!n.kids.length) n.c = leaf++; else { n.kids.forEach(place); n.c = (all[n.kids[0]].c + all[n.kids.at(-1)].c) / 2; } };
  all.forEach((n, i) => n.up === null && place(i));
  const step = Math.max(cell + 6, Math.min(130, W / Math.max(1, leaf)));
  if (deep < 1 || deep > 6 || all.length > 26 || leaf * step > W * 2.1) return null;
  const w = Math.max(W, leaf * step), x0 = (w - leaf * step) / 2, X = n => x0 + (n.c + .5) * step, Y = n => 2 + n.d * 62;
  return { spec: { kind: "calls", name: "", args: [] }, w, h: deep * 62 + 52, draw: f => {
    const els = [], on = new Set(); for (let j = f.at; j !== undefined && j !== null; j = all[j].up) on.add(j);
    all.forEach((n, i) => {
      if (n.born > f.i) return;
      if (n.up !== null) els.push({ k: "e" + i, t: "line", x1: X(all[n.up]), y1: Y(all[n.up]) + 28, x2: X(n), y2: Y(n), cls: "edge" + (on.has(i) ? " lit" : "") });
      els.push({ k: "c" + i, t: "box", x: X(n) - cell / 2, y: Y(n), w: cell, h: 28, text: n.text, cls: "cell call" + (i === f.at ? " cur" : on.has(i) ? " wait" : " old") });
      if (n.end <= f.i && n.ret !== "None") els.push({ k: "r" + i, t: "text", x: X(n), y: Y(n) + 39, text: clip(n.ret, Math.max(5, Math.floor(step / CH))), cls: "note value ret" });
    });
    return { els, w, h: deep * 62 + 52 };
  } };
}

const KIND = { trail, arr: row, str: row, dp: row, hist: row, map: chips, set: chips, stack: chips, queue: chips, heap, grid, list, tree, graph, intervals, bits };

/** Prepare every view of a run: fixed heights, shared scales, final graph shape. */
export function stage(specs, frames, W) {
  const full = {}, nums = [];
  for (const f of frames) for (const s of specs) {
    if (s.kind === "graph" && f.st[s.name]) full[s.name] = f.st[s.name];
    if (s.kind === "intervals" && Array.isArray(f.st[s.name])) f.st[s.name].forEach(v => Array.isArray(v) && v.slice(0, 2).forEach(x => typeof x === "number" && nums.push(x)));
  }
  specs.forEach(s => {
    if (s.kind === "list") { const last = frames.findLast(f => f.nodes)?.nodes || []; s.lead = last.findIndex(n => n[0] === "•"); }          // the dummy node goes first
    if (s.kind === "arr" && !s.args.length && !s.opt.win) s.flow = frames.some(f => (items(f.st[s.name]) || []).some(x => bare(x).length > 5));
  });
  const T = specs.filter(s => s.kind === "trail").flatMap(s => s.args);
  if (T.length) { let tr = {}; frames.forEach(f => { for (const n of T) { const v = f.st[n]; if (v !== undefined && f.d.includes(n) && tr[n]?.at(-1) !== bare(v)) tr = { ...tr, [n]: [...(tr[n] || []), bare(v)] }; } f.trails = tr; }); }
  const scale = nums.length ? [Math.min(...nums), Math.max(...nums)] : [0, 1];
  return specs.map(s => {
    const draw = (f, prev) => KIND[s.kind]?.(s, f.st, f.nodes, W, prev?.st, full, scale, f) || null;
    let h = 0, w = W;
    frames.forEach(f => { const r = draw(f); if (r) { h = Math.max(h, r.h); w = Math.max(w, r.w); } });
    return { spec: s, draw, h, w, used: h > 0 };
  }).filter(v => v.used);
}

const NS = "http://www.w3.org/2000/svg", mk = (t, c) => { const e = document.createElementNS(NS, t); if (c) e.setAttribute("class", c); return e; };
export function paint(svg, out) {
  const have = svg._k ||= new Map(), keep = new Set();
  for (const e of out?.els || []) {
    let g = have.get(e.k);
    if (g && g._t !== e.t) { g.remove(); g = null; }
    if (!g) {
      g = mk("g"); g._t = e.t;
      if (e.t === "line" || e.t === "path") g.append(mk(e.t));
      else { if (e.t === "box" || e.t === "bar") g.append(mk("rect")); if (e.t === "circle") g.append(mk("circle")); if (e.t === "ptr") g.append(mk("path")); g.append(mk("text")); }
      have.set(e.k, g); (e.t === "line" || e.t === "path" ? svg.prepend(g) : svg.append(g));
    }
    keep.add(e.k);
    if (g._c !== e.cls) { g.setAttribute("class", e.cls + " " + e.t); g._c = e.cls; }
    const a = g.firstChild, t = g.lastChild;
    if (e.t === "line") { for (const n of ["x1", "y1", "x2", "y2"]) a.setAttribute(n, e[n]); continue; }
    if (e.t === "path") { a.setAttribute("d", e.d); continue; }
    g.style.transform = `translate(${e.x.toFixed(1)}px,${e.y.toFixed(1)}px)`;
    if (e.t === "box" || e.t === "bar") {
      a.setAttribute("width", Math.max(0, e.w)); a.setAttribute("height", e.h); a.setAttribute("rx", Math.min(7, e.h / 4));
      t.setAttribute("x", e.cls.includes("left") ? 10 : e.w / 2); t.setAttribute("y", e.t === "bar" ? -10 : e.h / 2);
    } else if (e.t === "circle") a.setAttribute("r", e.r);
    else if (e.t === "ptr") { a.setAttribute("d", e.first ? "M-5,-4L0,-10L5,-4Z" : ""); t.setAttribute("y", 5); }
    if (t.textContent !== String(e.text)) t.textContent = e.text;
  }
  for (const [k, g] of have) if (!keep.has(k)) { g.remove(); have.delete(k); }
}
