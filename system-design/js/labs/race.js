/* Two clients, one database. You decide who goes next. */
import { $, esc } from "../util.js";

const TICKET = {
  names: ["Ana", "Ben"], start: () => ({ owner: null, version: 7, lock: null }),
  view: d => [["tickets", `<b>id</b> 1`, `<b>owner</b> ${d.owner ? esc(d.owner) : "null"}`, `<b>version</b> ${d.version}`, d.lock ? `<em>locked by ${d.lock}</em>` : ""]],
  judge: (d, A) => { const n = A.filter(a => a.end === "yes").length; return n === 2 ? ["bad", `Sold twice. Both have a ticket, and the table only knows ${d.owner}.`] : n === 1 ? ["ok", "Sold once. The other one was told that it's gone."] : ["bad", "Nobody got it."]; },
  plans: [
    { name: "Read, then write", tip: "Let both read before either of them writes.", steps: [
      ["SELECT owner FROM tickets\nWHERE id = 1", (d, m) => { m.saw = d.owner; return `${m.saw ?? "null"}`; }],
      ["if owner is not null: stop", (d, m) => (m.saw ? { end: "no", say: "gone" } : "it's free")],
      ["UPDATE tickets SET owner = me\nWHERE id = 1", (d, m) => { d.owner = m.name; d.version++; return "1 row"; }],
      ["tell the user “It's yours”", () => ({ end: "yes", say: "“It's yours”" })],
    ] },
    { name: "One conditional update", tip: "Try any order you like. The check and the change are one step now.", steps: [
      ["UPDATE tickets SET owner = me\nWHERE id = 1 AND owner IS NULL", (d, m) => { m.n = d.owner ? 0 : 1; if (m.n) { d.owner = m.name; d.version++; } return `${m.n} row${m.n === 1 ? "" : "s"}`; }],
      ["0 rows? then it's gone,\notherwise “It's yours”", (d, m) => (m.n ? { end: "yes", say: "“It's yours”" } : { end: "no", say: "gone" })],
    ] },
    { name: "Row lock", tip: "Let Ana read, then try to let Ben read as well.", steps: [
      ["BEGIN;\nSELECT owner … FOR UPDATE", (d, m) => { if (d.lock && d.lock !== m.name) return { wait: true, say: `waits for ${d.lock}` }; d.lock = m.name; m.saw = d.owner; return `${m.saw ?? "null"}, locked`; }],
      ["if owner is not null: ROLLBACK", (d, m) => { if (m.saw) { d.lock = null; return { end: "no", say: "gone" }; } return "it's free"; }],
      ["UPDATE tickets SET owner = me", (d, m) => { d.owner = m.name; d.version++; return "1 row"; }],
      ["COMMIT;", (d, m) => { d.lock = null; return { end: "yes", say: "“It's yours”" }; }],
    ] },
    { name: "Version number", tip: "Let both read version 7, then let both write.", steps: [
      ["SELECT owner, version\nFROM tickets WHERE id = 1", (d, m) => { m.saw = d.owner; m.v = d.version; return `${m.saw ?? "null"}, version ${m.v}`; }],
      ["if owner is not null: stop", (d, m) => (m.saw ? { end: "no", say: "gone" } : "it's free")],
      ["UPDATE … SET owner = me,\nversion = version + 1\nWHERE id = 1 AND version = {v}", (d, m) => { if (d.version !== m.v) return { go: 0, say: "0 rows, start again" }; d.owner = m.name; d.version++; return "1 row"; }],
      ["tell the user “It's yours”", () => ({ end: "yes", say: "“It's yours”" })],
    ] },
  ],
};
const votes = [["ok", "7 votes. Both were counted."], ["bad", "6 votes. One of them is lost, and nobody saw an error."]];
const paid = d => (d.balance === 60 ? ["ok", "The balance went up by 10, once."] : d.balance === 70 ? ["bad", "The balance went up by 20. The same payment counted twice."] : ["bad", "The payment was lost."]);
const pay = d => [["events", ...(d.events.length ? d.events.map(e => `<b>event_id</b> ${e}`) : ["empty"])], ["accounts", `<b>id</b> 7`, `<b>balance</b> ${d.balance}`]];
const COUNT = {
  names: ["Server A", "Server B"],
  plans: [
    { name: "Read, add, write", tip: "Two people vote at once. Let both servers read before either of them writes.", start: () => ({ votes: 5 }), view: d => [["Redis", `<b>votes</b> ${d.votes}`]], judge: d => votes[d.votes === 7 ? 0 : 1], steps: [
      ["n = GET votes", (d, m) => { m.n = d.votes; return `n = ${m.n}`; }], ["n = n + 1", (d, m) => `n = ${++m.n}`], ["SET votes n", (d, m) => { d.votes = m.n; return { end: "yes", say: "OK" }; }]] },
    { name: "INCR", tip: "One command, and Redis runs commands one after the other. Try to lose a vote.", start: () => ({ votes: 5 }), view: d => [["Redis", `<b>votes</b> ${d.votes}`]], judge: d => votes[d.votes === 7 ? 0 : 1], steps: [["INCR votes", d => ({ end: "yes", say: `${++d.votes}` })]] },
    { name: "Find, then insert", tip: "The queue delivered payment ev_91 twice. Let both servers look first.", start: () => ({ events: [], balance: 50 }), view: pay, judge: paid, steps: [
      ["SELECT … FROM events\nWHERE event_id = 'ev_91'", (d, m) => { m.seen = d.events.length > 0; return m.seen ? "found" : "nothing found"; }], ["found? then stop", (d, m) => (m.seen ? { end: "no", say: "done before" } : "go on")],
      ["INSERT INTO events ('ev_91')", d => { d.events.push("ev_91"); return "1 row"; }], ["balance = balance + 10", d => { d.balance += 10; return { end: "yes", say: "paid" }; }]] },
    { name: "Unique index", tip: "The same payment twice, but now event_id is unique. Try any order.", start: () => ({ events: [], balance: 50 }), view: pay, judge: paid, steps: [
      ["INSERT INTO events ('ev_91')\n-- event_id is UNIQUE", d => { if (d.events.length) return { end: "no", say: "duplicate key: done before" }; d.events.push("ev_91"); return "1 row"; }], ["balance = balance + 10\n-- same transaction", d => { d.balance += 10; return { end: "yes", say: "paid" }; }]] },
  ],
};

export function race(el, { set }) {
  const D = set === "ticket" ? TICKET : COUNT; let k = 0, d, A, last;
  const P = () => D.plans[k], of = f => P()[f] || D[f];
  const reset = () => { d = of("start")(); A = D.names.map(name => ({ name, at: 0, out: [], end: null })); last = null; draw(); };
  function draw() {
    const over = A.every(a => a.end), res = over && of("judge")(d, A);
    el.innerHTML = `<div class="seg" role="group" aria-label="Way to do it">${D.plans.map((p, i) => `<button data-k="${i}" aria-pressed="${i === k}">${esc(p.name)}</button>`).join("")}</div>
    <p class="tip">${res ? `<span class="res ${res[0]}">${esc(res[1])}</span>` : esc(P().tip)}</p>
    <div class="race">${A.map((a, i) => `<section class="prog${last === i ? " last" : ""}"><h4>${a.name}</h4><ol>${P().steps.map(([c], n) => `<li class="${!a.end && a.at === n ? "now" : ""}${a.wait && a.at === n ? " wait" : ""}"><code>${esc(c.replace("{v}", a.v ?? "?"))}</code>${a.out[n] ? `<span>${esc(a.out[n])}</span>` : ""}</li>`).join("")}</ol><button class="btn ${a.end ? "" : "main"}" data-a="${i}" ${a.end ? "disabled" : ""}>${a.end ? "Finished" : a.wait ? "Try again" : `${a.name}: next step`}</button></section>`).join(`<section class="data"><h4>Database</h4>${of("view")(d).map(([n, ...r]) => `<div class="tbl"><h5>${n}</h5>${r.filter(Boolean).map(x => `<p>${x}</p>`).join("")}</div>`).join("")}<button class="btn" data-reset>Start over</button></section>`)}</div>`;
  }
  el.onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.k) { k = +b.dataset.k; return reset(); } if ("reset" in b.dataset) return reset();
    const i = +b.dataset.a, a = A[i]; if (!a || a.end) return;
    const r = P().steps[a.at][1](d, a), o = typeof r === "string" ? { say: r } : r; a.wait = !!o.wait; a.out[a.at] = o.say; last = i;
    if (o.end) a.end = o.end; else if (o.go != null) { a.out = []; a.out[a.at] = o.say; a.at = o.go; } else if (!o.wait) a.at++;
    draw(); $(`[data-a="${i}"]:not(:disabled)`, el)?.focus({ preventScroll: true });
  };
  reset();
}
