/* One lab for each problem: the sliding window, late scans, an order whose answer gets lost, and two people who type at once. */
import { $, $$, esc, still } from "../util.js";
const seg = (name, L, on, label) => `<div class="seg" role="group" aria-label="${label}">${L.map((x, i) => `<button data-${name}="${i}" aria-pressed="${i === on}">${esc(x)}</button>`).join("")}</div>`;

export function windowLab(el) {
  const A = [["Storm hits the coast", 9, 60, 9], ["Election results", 3, 88, 2.4], ["Cup final tonight", 13, 74, 2.6], ["New phone tested", 6, 34, 7], ["Recipe: lemon cake", 10, 22, 12]], H = 22, WIN = 8;
  const V = A.map(([, c, a, w], k) => Array.from({ length: H }, (_, h) => Math.max(1, Math.round(a * Math.exp(-((h - c) ** 2) / (2 * w * w / 2)) + ((h * 7 + k * 5) % 6))))); const top = Math.max(...V.flat()); let end = 9, timer = 0;
  const sum = (v, e) => v.slice(e - WIN + 1, e + 1).reduce((a, b) => a + b, 0);
  function draw() {
    const R = A.map((a, i) => ({ n: a[0], v: V[i], s: sum(V[i], end), add: V[i][end], sub: V[i][end - WIN], was: sum(V[i], end - 1) })), rank = [...R].sort((a, b) => b.s - a.s);
    el.innerHTML = `<p class="tip">One column is one hour here. Go on by an hour and look at what has to be calculated.</p><div class="tw"><table class="heat"><thead><tr><th>Article</th>${V[0].map((_, h) => `<th class="${h === end ? "new" : h === end - WIN ? "old" : ""}">${h}</th>`).join("")}<th>Total</th><th>Place</th></tr></thead><tbody>${R.map(r => `<tr><th>${r.n}</th>${r.v.map((x, h) => `<td class="${h <= end && h > end - WIN ? "in" : h === end - WIN ? "old" : h > end ? "yet" : ""}" style="--v:${Math.round((x / top) * 100)}%" title="${r.n}, hour ${h}: ${x},000 views">${h > end ? "" : x}</td>`).join("")}<td class="sum">${r.was} <span class="up">+ ${r.add}</span> <span class="down">− ${r.sub ?? 0}</span> = <b>${r.s}</b></td><td><b>${rank.indexOf(r) + 1}</b></td></tr>`).join("")}</tbody></table></div>
    <p class="key"><span>Views in thousands. Darker means more.</span><span><i class="sw old"></i>Just fell out of the window</span></p><div class="row"><button class="btn main" data-go ${end >= H - 1 ? "disabled" : ""}>One hour later</button><button class="btn" data-play>${timer ? "Stop" : "Play"}</button><button class="btn" data-reset>Start over</button><span class="soft">Adding up everything: 8 numbers per article. Sliding: 2, however long the window is.</span></div>`;
  }
  const halt = () => { clearInterval(timer); timer = 0; };
  el.onclick = e => { const b = e.target.closest("button"); if (!b) return; if ("go" in b.dataset) { if (end < H - 1) end++; } else if ("reset" in b.dataset) { halt(); end = 9; } else if (timer) halt(); else { if (end >= H - 1) end = 9; timer = setInterval(() => { if (end >= H - 1) halt(); else end++; draw(); }, 1100); } draw(); };
  draw(); return halt;
}

export function scans(el) {
  const E = [["s1", "Picked up", "Mon 09:10"], ["s2", "In transit", "Mon 21:40"], ["s3", "Out for delivery", "Tue 08:05"], ["s4", "Delivered", "Tue 11:30"]], ORDER = [0, 1, 3, 2, 2]; let rule = 0, uniq = false, n = 0;
  function draw() {
    const got = ORDER.slice(0, n).map(i => ({ i, e: E[i] })), kept = got.filter((g, k) => !uniq || got.findIndex(x => x.i === g.i) === k), hist = rule ? [...kept].sort((a, b) => a.i - b.i) : kept, cur = hist.at(-1), best = Math.max(-1, ...kept.map(g => g.i)), wrong = cur && cur.i !== best, twice = kept.length !== new Set(kept.map(g => g.i)).size;
    el.innerHTML = `${seg("k", ["Last to arrive wins", "Newest scan time wins"], rule, "Rule")}<label class="tick"><input type="checkbox" id="s-uniq" ${uniq ? "checked" : ""}> Scan id is unique</label>
    <div class="two"><section><h4>Arrives at the server</h4><ol class="arr">${ORDER.map((i, k) => `<li class="${k < n ? "" : "yet"}"><b>${E[i][1]}</b><span>scanned ${E[i][2]}${k === 3 ? ", the driver was offline" : k === 4 ? ", sent again" : ""}</span></li>`).join("")}</ol></section>
    <section class="phone"><h4>What the customer sees</h4><p class="big">${cur ? cur.e[1] : "No scan yet"}</p><ul>${[...hist].reverse().map(g => `<li>${g.e[1]}<span>${g.e[2]}</span></li>`).join("")}</ul></section></div>
    <p class="tip" aria-live="polite">${wrong ? `<span class="res bad">The package was delivered, but the page says “${cur.e[1]}”.</span>` : n === ORDER.length ? (twice ? `<span class="res bad">The status is right, but one scan is in the history twice.</span>` : `<span class="res ok">Right status, right history, whatever the order was.</span>`) : "Let the scans arrive one by one. The third and fourth are in the wrong order."}</p><div class="row"><button class="btn main" data-go ${n >= ORDER.length ? "disabled" : ""}>Next scan arrives</button><button class="btn" data-reset>Start over</button></div>`;
  }
  el.onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.k) rule = +b.dataset.k; else if ("go" in b.dataset) n++; else n = 0; draw(); };
  el.onchange = e => { if (e.target.id === "s-uniq") { uniq = e.target.checked; draw(); } }; draw();
}

export function order(el) {
  const PLAN = ["Call, save, retry with a new id", "Save first, timeout means failed", "Save first, then ask by our id"], CUT = ["On the way to the exchange", "On the way back", "Our server crashes after the call"];
  /* what happens, then: our table, the exchange, good or bad, and why */
  const R = [
    [[["Send the order", "!The connection breaks. The exchange has nothing", "Timeout. Send it again with a new id", "Save it as placed"], "placed", 1, "ok", "It worked, but only by luck: nothing had arrived the first time."],
      [["Send the order", "The exchange takes it", "!The answer gets lost", "Timeout. Send it again with a new id", "The exchange takes that one, too", "Save it as placed"], "placed", 2, "bad", "The user bought twice, and our table shows one order."],
      [["Send the order", "The exchange takes it", "!Our server crashes before it saves"], "nothing", 1, "bad", "The user owns stocks that we know nothing about."]],
    [[["Save it as pending", "Send the order", "!The connection breaks. The exchange has nothing", "Timeout. Mark it as failed"], "failed", 0, "ok", "Both sides agree. The user has to order again, which is annoying but correct."],
      [["Save it as pending", "Send the order", "The exchange takes it", "!The answer gets lost", "Timeout. Mark it as failed"], "failed", 1, "bad", "We say failed, and the user owns the stocks. They will order again."],
      [["Save it as pending", "Send the order", "The exchange takes it", "!Our server crashes"], "pending", 1, "bad", "It stays pending for ever, because nobody asks."]],
    [[["Save it as pending, with our id", "Send the order", "!The connection breaks. The exchange has nothing", "Timeout. It stays pending", "The worker asks: do you have this id? No", "Send it again with the same id", "Save it as placed"], "placed", 1, "ok", "One order on both sides."],
      [["Save it as pending, with our id", "Send the order", "The exchange takes it", "!The answer gets lost", "Timeout. It stays pending", "The worker asks: do you have this id? Yes", "Save it as placed"], "placed", 1, "ok", "One order on both sides. We asked, and didn't guess."],
      [["Save it as pending, with our id", "Send the order", "The exchange takes it", "!Our server crashes", "It restarts and finds a pending order", "The worker asks: do you have this id? Yes", "Save it as placed"], "placed", 1, "ok", "One order on both sides, even after a crash."]],
  ];
  let p = 0, c = 1, shown = 0, timer = 0;
  function draw() {
    const [L, ours, ex, k, why] = R[p][c], end = shown >= L.length;
    el.innerHTML = `<div class="lab-row"><span>Our code</span>${seg("p", PLAN, p, "Our code")}</div><div class="lab-row"><span>It breaks</span>${seg("c", CUT, c, "Where it breaks")}</div>
    <div class="two"><ol class="arr">${L.map((x, i) => `<li class="${i < shown ? "" : "yet"}${x[0] === "!" ? " cut" : ""}"><b>${esc(x.replace("!", ""))}</b></li>`).join("")}</ol><dl class="nums col"><div><dt>Our table says</dt><dd class="txt">${end ? ours : "…"}</dd></div><div><dt>Orders at the exchange</dt><dd>${end ? ex : "…"}</dd></div></dl></div>
    <p class="tip" aria-live="polite">${end ? `<span class="res ${k}">${why}</span>` : "The user bought 10 shares, once."}</p>`;
  }
  const go = () => { clearInterval(timer); shown = still() ? 99 : 0; draw(); if (!still()) timer = setInterval(() => { shown++; draw(); if (shown >= R[p][c][0].length) clearInterval(timer); }, 650); };
  el.onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.p) p = +b.dataset.p; if (b.dataset.c) c = +b.dataset.c; const sel = b.dataset.p ? `[data-p="${p}"]` : `[data-c="${c}"]`; go(); $(sel, el).focus({ preventScroll: true }); };
  go(); return () => clearInterval(timer);
}

/* ---------- two people type at once ---------- */
/** What changed between two texts: one place, some letters gone, some new. */
const diff = (a, b) => { let i = 0, j = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return { at: i, del: a.length - i - j, ins: b.slice(i, b.length - j) }; };
const apply = (t, o) => t.slice(0, o.at) + o.ins + t.slice(o.at + o.del);
const words = o => [o.del ? `delete ${o.del} at ${o.at}` : "", o.ins ? `insert “${o.ins}” at ${o.at}` : ""].filter(Boolean).join(", ") || "nothing";
/** Moves the place of o to where it is after p was done. first: o stays in front when both insert at the same place. */
const shift = (o, p, first) => { let at = o.at; if (p.at < o.at || (p.at === o.at && !first)) at = o.at >= p.at + p.del ? o.at - p.del + p.ins.length : p.at + (first ? 0 : p.ins.length); return { ...o, at }; };
/** Both changes together: a letter is gone if one of them deleted it, and everything new stays. */
function both(base, a, b) { let out = ""; for (let i = 0; i <= base.length; i++) { if (a.at === i) out += a.ins; if (b.at === i) out += b.ins; const gone = (i >= a.at && i < a.at + a.del) || (i >= b.at && i < b.at + b.del); if (i < base.length && !gone) out += base[i]; } return out; }
/** The change that brings a screen to the common text. Written as the moved original if that does it, otherwise as what is still missing. */
const adapt = (text, o, p, first, all) => { const s = shift(o, p, first); return apply(text, s) === all ? s : diff(text, all); };
export function ot(el) {
  let base = "cat", A = "cats", B = "at", how = 0, sent = false;
  el.innerHTML = `${seg("k", ["Apply as it is", "Adapt it first"], 0, "How a change is applied")}<p class="tip">Both start with the same text and are offline for a moment. Type in both boxes, then exchange the changes.</p><div class="two"><label class="ed-box">Ana's screen<textarea id="ot-a" rows="2" spellcheck="false"></textarea><small></small></label><label class="ed-box">Ben's screen<textarea id="ot-b" rows="2" spellcheck="false"></textarea><small></small></label></div><p class="tip" data-res aria-live="polite"></p><div class="row"><button class="btn main" data-send>Exchange the changes</button><button class="btn" data-ex="cat|cats|at">cat</button><button class="btn" data-ex="The dog barks|The big dog barks|The dog barks loudly">The dog</button><button class="btn" data-ex="Hello|Hello Ana|Hello Ben">Same place</button></div>`;
  const a = $("#ot-a", el), b = $("#ot-b", el), res = $("[data-res]", el), sa = $$(".ed-box small", el);
  function draw() {
    $$("[data-k]", el).forEach((x, i) => x.setAttribute("aria-pressed", i === how)); $("[data-send]", el).textContent = sent ? "Type again from here" : "Exchange the changes"; a.readOnly = b.readOnly = sent;
    const p = diff(base, A), q = diff(base, B);
    if (!sent) { a.value = A; b.value = B; sa[0].textContent = `Ana sends: ${words(p)}`; sa[1].textContent = `Ben sends: ${words(q)}`; res.innerHTML = `<span class="soft">Both started with “${esc(base)}”.</span>`; return; }
    const all = both(base, p, q), q2 = adapt(A, q, p, false, all), p2 = adapt(B, p, q, true, all); a.value = apply(A, how ? q2 : q); b.value = apply(B, how ? p2 : p);
    sa[0].textContent = `Ana gets: ${words(how ? q2 : q)}${how && q2.at !== q.at ? `, it was ${q.at}` : ""}`; sa[1].textContent = `Ben gets: ${words(how ? p2 : p)}${how && p2.at !== p.at ? `, it was ${p.at}` : ""}`;
    const same = a.value === b.value; res.innerHTML = `<span class="res ${same ? "ok" : "bad"}">${same ? (how ? "Both screens show the same text, and nobody's change is lost." : "The same text this time. The changes didn't get in each other's way.") : "Two different documents. They will never be the same again."}</span>`;
  }
  a.oninput = () => { A = a.value; draw(); }; b.oninput = () => { B = b.value; draw(); };
  el.onclick = e => { const x = e.target.closest("button"); if (!x) return; if (x.dataset.k) how = +x.dataset.k; else if (x.dataset.ex) { [base, A, B] = x.dataset.ex.split("|"); sent = false; } else if (sent) { base = A = B = a.value; sent = false; } else sent = true; draw(); };
  draw();
}
