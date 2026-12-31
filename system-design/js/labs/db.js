/* Keys: how inserts land in an index, what a foreign key allows, what an index lets you skip, and where a partition key sends the load. */
import { $, $$, esc, many } from "../util.js";
const seg = (name, L, on, label) => `<div class="seg" role="group" aria-label="${label}">${L.map((x, i) => `<button data-${name}="${i}" aria-pressed="${i === on}">${esc(x)}</button>`).join("")}</div>`;
const rng = s => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- primary keys ---------- */
export function pages(el) {
  const KIND = ["Auto-increment", "Random (UUID v4)", "Time first (UUID v7)"], CAP = 8;
  const NOTE = ["Every new row goes to the last page. One page has to be in memory, and pages end up full.", "Every new row goes to a random page. All of them have to be in memory, and full pages split into two half-empty ones.", "Several machines make ids at once, so rows arrive slightly mixed. Still, only the last pages are touched."];
  let kind = 1, P, n, hit, splits, r;
  const key = () => { n++; return kind === 0 ? n : kind === 1 ? r() * 1e6 : n + (r() - .5) * 5; };
  function add() {
    const k = key(); let i = P.findIndex(p => p.at(-1) >= k); if (i < 0) i = P.length - 1; const p = P[i], last = i === P.length - 1 && k > (p.at(-1) ?? -1);
    if (p.length < CAP) { p.push(k); p.sort((a, b) => a - b); hit.add(p); return; }
    splits++; if (last) { const q = [k]; P.push(q); hit.add(q); return; }
    const q = p.splice(CAP / 2); P.splice(i + 1, 0, q); const t = k < q[0] ? p : q; t.push(k); t.sort((a, b) => a - b); hit.add(p).add(q);
  }
  const reset = () => { r = rng(7); P = [[]]; n = 0; hit = new Set(); splits = 0; for (let i = 0; i < 180; i++) add(); run(24); };
  const run = m => { hit = new Set(); splits = 0; for (let i = 0; i < m; i++) add(); if (P.length > 90) return reset(); draw(m); };
  function draw(m) {
    const all = P.reduce((a, p) => a + p.length, 0);
    el.innerHTML = `${seg("k", KIND, kind, "Kind of key")}<p class="tip">${NOTE[kind]}</p><div class="pages" role="img" aria-label="${P.length} pages of the index, ${hit.size} of them touched">${P.map(p => `<i class="${hit.has(p) ? "hit" : ""}" style="--f:${p.length / CAP}"></i>`).join("")}</div>
    <p class="key"><span><i class="sw hit"></i>Page touched by the last ${m} rows</span><span><i class="sw"></i>Other pages, filled as far as they're full</span></p>
    <dl class="nums"><div><dt>Pages touched</dt><dd>${hit.size} <small>of ${P.length}</small></dd></div><div><dt>Page splits</dt><dd>${splits}</dd></div><div><dt>How full pages are</dt><dd>${Math.round((all / P.length / CAP) * 100)}%</dd></div></dl><div class="row"><button class="btn main" data-n="24">Insert 24 rows</button><button class="btn" data-n="1">Insert 1</button><button class="btn" data-reset>Start over</button></div>`;
  }
  el.onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.k) { kind = +b.dataset.k; reset(); } else if (b.dataset.n) run(+b.dataset.n); else reset(); };
  reset();
}

/* ---------- foreign keys ---------- */
export function parent(el) {
  const RULES = ["No foreign key", "RESTRICT", "CASCADE", "SET NULL"]; let rule = 0, C, O, log;
  const reset = () => { C = [[1, "Ana"], [2, "Ben"], [3, "Cleo"]]; O = [[101, 1, 40], [102, 1, 15], [103, 2, 70], [104, 3, 9]]; log = ["", rule ? "Delete a customer, or add an order for a customer who doesn't exist." : "Nothing protects you here. Try to make an order that belongs to nobody."]; draw(); };
  const lost = o => o[1] != null && !C.some(c => c[0] === o[1]);
  function draw() {
    const bad = O.filter(lost).length;
    el.innerHTML = `${seg("k", RULES, rule, "Rule")}<div class="two"><div class="tw"><table><caption>customers</caption><thead><tr><th>id</th><th>name</th><th></th></tr></thead><tbody>${C.map(c => `<tr><td>${c[0]}</td><td>${c[1]}</td><td><button class="btn small" data-del="${c[0]}">Delete</button></td></tr>`).join("") || `<tr><td colspan="3">empty</td></tr>`}</tbody></table></div>
    <div class="tw"><table><caption>orders</caption><thead><tr><th>id</th><th>customer_id</th><th>total</th></tr></thead><tbody>${O.map(o => `<tr class="${lost(o) ? "bad" : ""}"><td>${o[0]}</td><td>${o[1] ?? "null"}${lost(o) ? " <small>nobody</small>" : ""}</td><td>$${o[2]}</td></tr>`).join("") || `<tr><td colspan="3">empty</td></tr>`}</tbody></table></div></div>
    <p class="tip" aria-live="polite">${log[0] ? `<span class="res ${log[0]}">${esc(log[1])}</span>` : esc(log[1])}${bad ? ` <span class="soft">${many(bad, "order points", "orders point")} at a customer who is gone.</span>` : ""}</p><div class="row"><button class="btn" data-add>Add an order for customer 9</button><button class="btn" data-reset>Start over</button></div>`;
  }
  el.onclick = e => {
    const b = e.target.closest("button"); if (!b) return; if (b.dataset.k) { rule = +b.dataset.k; return reset(); } if ("reset" in b.dataset) return reset();
    if ("add" in b.dataset) { if (rule) log = ["ok", "Refused: customer 9 doesn't exist. No code can get around this."]; else { O.push([105 + O.length, 9, 25]); log = ["bad", "Saved. Now there's an order without a customer."]; } return draw(); }
    const id = +b.dataset.del, mine = O.filter(o => o[1] === id), who = C.find(c => c[0] === id)[1];
    if (rule === 1 && mine.length) log = ["ok", `Refused: ${who} still has ${many(mine.length, "order")}.`];
    else { C = C.filter(c => c[0] !== id); if (rule === 2) { O = O.filter(o => o[1] !== id); log = ["", `${who} is gone, and so ${mine.length === 1 ? "is 1 order" : `are ${mine.length} orders`}. Would you want that for money?`]; } else if (rule === 3) { O.forEach(o => { if (o[1] === id) o[1] = null; }); log = ["", `The orders stay, but you can't tell any more that they were ${who}'s.`]; } else log = rule || !mine.length ? ["ok", `${who} had no orders, so this is fine.`] : ["bad", `${who} is gone, and the orders point at nothing.`]; }
    draw();
  };
  reset();
}

/* ---------- composite keys ---------- */
export function index(el) {
  const r = rng(11), ROWS = []; for (let u = 1; u <= 4; u++) for (let i = 0; i < 6; i++) ROWS.push({ u, d: 1 + Math.floor(r() * 9) }); ROWS.push();
  const IDX = ["(user_id, created_at)", "(created_at, user_id)"];
  const Q = [
    ["WHERE user_id = 2", x => x.u === 2, 0], ["WHERE user_id = 2\nORDER BY created_at DESC LIMIT 3", x => x.u === 2, 3], ["WHERE user_id = 2\nAND created_at >= day 6", x => x.u === 2 && x.d >= 6, 0], ["WHERE created_at >= day 6", x => x.d >= 6, 0],
  ];
  let ix = 0, q = 0;
  function draw() {
    const L = [...ROWS].sort((a, b) => (ix ? a.d - b.d || a.u - b.u : a.u - b.u || a.d - b.d)), [, hit, lim] = Q[q]; let seen, got;
    if (lim) { const S = [], G = []; for (const x of [...L].reverse()) { if (ix === 0 && x.u !== 2) continue; S.push(x); if (hit(x)) G.push(x); if (G.length === lim) break; } seen = new Set(S); got = new Set(G); }
    else { got = new Set(L.filter(hit)); seen = new Set(L.filter(x => (ix === 0 ? (q === 3 ? true : hit(x)) : q === 0 ? true : x.d >= 6))); }
    const waste = seen.size - got.size;
    const why = waste === 0 ? "All the rows it needs stand together, so it reads nothing else." : ix === 0 ? "The index is sorted by user first. Days are mixed all over it, so the whole index is read." : q === 0 ? "The index is sorted by day first. User 2 is on every day, so the whole index is read." : lim ? "It walks back from the newest day and throws away the other users until it has three." : "The days stand together, but it has to throw away the other users.";
    el.innerHTML = `<div class="lab-row"><span>Index on</span>${seg("k", IDX, ix, "Index")}</div><div class="qs" role="group" aria-label="Query">${Q.map((x, i) => `<button class="pick" data-q="${i}" aria-pressed="${i === q}"><code>${esc(x[0])}</code></button>`).join("")}</div>
    <div class="leafs" role="img" aria-label="${seen.size} of ${L.length} entries read, ${got.size} needed">${L.map(x => `<i class="${got.has(x) ? "got" : seen.has(x) ? "seen" : ""}">${ix ? `<b>day ${x.d}</b><span>user ${x.u}</span>` : `<b>user ${x.u}</b><span>day ${x.d}</span>`}</i>`).join("")}</div>
    <p class="key"><span><i class="sw got"></i>Read and needed</span><span><i class="sw seen"></i>Read for nothing</span><span><i class="sw"></i>Not touched</span></p><p class="tip"><span class="res ${waste ? "bad" : "ok"}">Reads ${seen.size} of ${L.length}, needs ${got.size}.</span> ${why}</p>`;
  }
  el.onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.k) ix = +b.dataset.k; else q = +b.dataset.q; draw(); };
  draw();
}

/* ---------- partition keys ---------- */
export function shards(el) {
  const N = 8, hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) % N; };
  const KEYS = ["country", "date", "message_id", "channel_id", "channel_id + number 0–9 if it's huge"];
  let k = 0, big = false;
  const NOTE = [
    "Few values, and most people live in a few of them. More machines wouldn't help.", "All of today's messages go to one machine. Tomorrow it's another one's turn.", "Perfectly even. But the messages of one channel are now everywhere, so opening it asks every machine.",
    b => (b ? "Even, except for the huge channel. Its machine is on fire, and no second machine can help it." : "Even enough, and one channel is on one machine. This is the usual choice."), b => (b ? "The huge channel is split into ten parts. Its readers ask for all parts, everyone else still asks one machine." : "The same as channel_id, as long as no channel is huge."),
  ];
  function draw() {
    const r = rng(3), load = Array(N).fill(0), T = 12000, C = ["US", "US", "US", "US", "IN", "IN", "IN", "BR", "UK", "DE"];
    for (let i = 0; i < T; i++) { const hot = big && r() < .4, ch = hot ? "huge" : "c" + Math.floor(r() * 900); load[hash([C[Math.floor(r() * 10)], "2026-12-31", "m" + i, ch, hot ? ch + "#" + Math.floor(r() * 10) : ch][k])]++; }
    const pc = load.map(x => (x / T) * 100), top = Math.max(...pc), note = NOTE[k], asks = k === 3 ? "1" : k === 4 ? (big ? "1, or up to 8 for the huge one" : "1") : k === 1 ? "one for each day" : "8";
    el.innerHTML = `<p class="soft">A chat app stores messages. The main query is “the newest messages of this channel”. Which column picks the machine?</p>${seg("k", KEYS, k, "Partition key")}<label class="tick"><input type="checkbox" id="huge" ${big ? "checked" : ""}> One channel is huge and gets 40% of all messages</label>
    <div class="bars">${pc.map((p, i) => `<div title="Machine ${i + 1}: ${p.toFixed(1)}% of the writes"><span>Machine ${i + 1}</span><i class="${p > 25 ? "hot" : ""}" style="width:${Math.max(p, .4)}%"></i><b>${p.toFixed(0)}%${p > 25 ? " hot" : ""}</b></div>`).join("")}</div>
    <dl class="nums"><div><dt>Busiest machine</dt><dd>${(top / 12.5).toFixed(1)}× <small>its fair share</small></dd></div><div><dt>Machines asked to open a channel</dt><dd class="${asks.length > 1 ? "txt" : ""}">${asks}</dd></div></dl><p class="tip">${typeof note === "string" ? note : note(big)}</p><p class="fine">Simulated with 12,000 messages.</p>`;
  }
  el.onclick = e => { const b = e.target.closest("[data-k]"); if (b) { k = +b.dataset.k; draw(); } }; el.onchange = e => { if (e.target.id === "huge") { big = e.target.checked; draw(); } };
  draw();
}
