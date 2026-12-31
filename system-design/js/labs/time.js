/* Things that go wrong over time: a queue, a rate limit, a lease, and a waiting room. Each one runs on a clock that you can stop. */
import { $, $$, esc, clamp } from "../util.js";
const seg = (name, L, on, label) => `<div class="seg" role="group" aria-label="${label}">${L.map((x, i) => `<button data-${name}="${i}" aria-pressed="${i === on}">${esc(x)}</button>`).join("")}</div>`;

/** Calls f about every ms while the lab is on the screen. */
function ticker(el, ms, f) { let seen = true; const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting)); io.observe(el); const t = setInterval(() => { if (seen && !document.hidden) f(); }, ms); return () => { clearInterval(t); io.disconnect(); }; }

/* ---------- a queue and its workers ---------- */
export function queue(el) {
  let J, W, sent, n, now, safe = false, WAIT = 6, log;
  const reset = () => { J = []; n = 0; now = 0; sent = {}; W = [{ i: 1 }, { i: 2 }]; log = []; for (let i = 0; i < 4; i++) add(); draw(); };
  const add = bad => J.push({ id: `m${++n}`, tries: 0, at: "queue", bad });
  const note = (t, k = "") => { log.unshift([t, k]); log.length = Math.min(log.length, 5); };
  function tick() {
    now++;
    for (const j of J) if (j.at === "taken" && now >= j.until) { if (j.tries >= 3) { j.at = "dead"; note(`${j.id} failed 3 times and goes to the dead letters.`, "bad"); } else { j.at = "queue"; note(`Nobody confirmed ${j.id} in ${WAIT} seconds. It goes back to the queue.`); } }
    for (const w of W) {
      if (w.dead) { if (now >= w.dead) { w.dead = 0; note(`Worker ${w.i} is back.`); } continue; }
      if (!w.j) { const j = J.find(x => x.at === "queue"); if (j) { j.at = "taken"; j.tries++; j.until = now + WAIT; w.j = j; w.left = 3; w.lock = j.until; w.did = false; } continue; }
      w.left--; if (w.left === 1 && !w.did) { w.did = true; if (w.j.bad) { note(`${w.j.id} can't be done. Worker ${w.i} gives up.`, "bad"); w.j = null; continue; } if (safe && sent[w.j.id]) note(`${w.j.id} was done before. Skipped.`, "ok"); else { sent[w.j.id] = (sent[w.j.id] || 0) + 1; note(sent[w.j.id] > 1 ? `The mail of ${w.j.id} went out again.` : `Mail of ${w.j.id} sent.`, sent[w.j.id] > 1 ? "bad" : ""); } }
      if (w.left <= 0) { if (w.j.at !== "dead") w.j.at = "done"; w.j = null; }
    }
    draw();
  }
  function draw() {
    const chip = j => `<i class="chip${j.bad ? " bad" : ""}">${j.id}${j.tries ? `<small>try ${j.tries}</small>` : ""}</i>`, twice = Object.values(sent).filter(x => x > 1).length;
    const html = `<div class="lanes"><section><h4>Queue</h4><div class="chips">${J.filter(j => j.at === "queue").map(chip).join("") || `<span class="soft">empty</span>`}</div></section>
    <section class="works">${W.map(w => `<div class="work${w.dead ? " dead" : ""}"><h4>Worker ${w.i}</h4><p>${w.dead ? "Crashed" : w.j ? `${w.j.id}: ${w.did ? "mail sent, not confirmed yet" : w.slow ? "very slow" : "working"}` : "Waiting for work"}</p><div class="row"><button class="btn small" data-kill="${w.i}" ${w.dead ? "disabled" : ""}>Crash</button><button class="btn small" data-slow="${w.i}" ${w.dead || !w.j || w.left > 4 ? "disabled" : ""}>Block for 9 s</button></div></div>`).join("")}</section>
    <section><h4>Mails sent${twice ? ` <span class="res bad">${twice} twice</span>` : ""}</h4><div class="chips">${Object.entries(sent).map(([k, x]) => `<i class="chip ${x > 1 ? "bad" : "ok"}">${k}${x > 1 ? `<small>${x} times</small>` : ""}</i>`).join("") || `<span class="soft">none</span>`}</div>${J.some(j => j.at === "dead") ? `<h4>Dead letters</h4><div class="chips">${J.filter(j => j.at === "dead").map(chip).join("")}</div>` : ""}</section></div>
    <ul class="news" aria-live="off">${log.map(([t, k]) => `<li class="${k}">${esc(t)}</li>`).join("") || "<li>What happens shows up here.</li>"}</ul>`;
    let box = $(".q-live", el);
    if (!box) { el.innerHTML = `<p class="tip">Crash a worker right after “mail sent, not confirmed yet”. What happens to that mail?</p><div class="q-live"></div><div class="row"><button class="btn main" data-add>Add 3 messages</button><button class="btn" data-bad>Add one that always fails</button><label class="tick"><input type="checkbox" id="q-safe"> Worker checks if it was done before</label><button class="btn" data-reset>Start over</button></div>`; box = $(".q-live", el); }
    if (box.dataset.h !== html) { const f = document.activeElement?.closest?.(".q-live button"), k = f && Object.entries(f.dataset)[0]; box.innerHTML = html; box.dataset.h = html; if (k) $(`[data-${k[0]}="${k[1]}"]`, box)?.focus({ preventScroll: true }); }
  }
  el.onclick = e => {
    const b = e.target.closest("button"); if (!b) return; const D = b.dataset;
    if ("add" in D) for (let i = 0; i < 3; i++) add(); else if ("bad" in D) add(true); else if ("reset" in D) return reset();
    else if (D.kill) { const w = W[D.kill - 1]; note(`Worker ${w.i} crashed${w.j ? ` with ${w.j.id}` : ""}.`, "bad"); w.dead = now + 5; w.j = null; } else if (D.slow) { const w = W[D.slow - 1]; w.left += 9; note(`Worker ${w.i} is blocked by heavy computing and can't renew its lock on ${w.j.id}.`); }
    draw();
  };
  el.onchange = e => { if (e.target.id === "q-safe") safe = e.target.checked; };
  reset(); return ticker(el, 1100, tick);
}

/* ---------- a rate limiter ---------- */
export function bucket(el) {
  const ALG = ["Token bucket", "Fixed window", "Sliding log"], SPAN = 24, WIN = 10, TIP = ["Holds up to the capacity, and fills at a steady rate. Send a burst, then wait and look at the tokens.", "10 requests in each window of 10 seconds. Press “Burst at the edge”: ten just before the line, ten just after.", "Looks at the last 10 seconds from now, always. Exact, but it has to remember the time of every request."];
  let alg = 0, cap = 10, rate = 1, tokens = 10, last = performance.now() / 1000, L = [], steady = false, plan = [], next = 0;
  const t0 = last, now = () => performance.now() / 1000;
  function ask(t) {
    let ok; if (alg === 0) { tokens = Math.min(cap, tokens + (t - last) * rate); last = t; ok = tokens >= 1; if (ok) tokens--; } else { const from = alg === 1 ? t0 + Math.floor((t - t0) / WIN) * WIN : t - WIN; ok = L.filter(x => x.ok && x.t >= from).length < 10; }
    L.push({ t, ok }); if (L.length > 400) L.shift();
  }
  el.innerHTML = `${seg("k", ALG, 0, "Algorithm")}<p class="tip"></p><div class="rl"><div class="pot"><svg viewBox="0 0 120 130" role="img" aria-label="Bucket"></svg><p></p></div><div class="rl-r"><div class="tape-box"><svg class="tape" role="img" aria-label="Requests of the last 24 seconds"></svg></div><p class="key"><span><i class="sw got"></i>200, let through</span><span><i class="sw x"></i>429, refused</span></p></div></div>
  <div class="row knobs"><label>Capacity <input type="range" id="b-cap" min="1" max="20" value="10"><output>10</output></label><label>New tokens a second <input type="range" id="b-rate" min="0.5" max="5" step="0.5" value="1"><output>1</output></label></div>
  <div class="row"><button class="btn main" data-n="1">Send 1</button><button class="btn" data-n="10">Send 10 at once</button><button class="btn" data-edge>Burst at the edge</button><label class="tick"><input type="checkbox" id="b-go"> Send 3 a second</label></div><dl class="nums"><div><dt>Most let through in any 2 seconds</dt><dd data-peak>0</dd></div><div><dt>Last answer</dt><dd class="txt" data-last>None yet</dd></div></dl>`;
  const pot = $(".pot svg", el), pt = $(".pot p", el), tape = $(".tape", el);
  const face = () => { $(".tip", el).textContent = TIP[alg]; $$("[data-k]", el).forEach((b, i) => b.setAttribute("aria-pressed", i === alg)); $(".knobs", el).hidden = alg !== 0; $("[data-edge]", el).hidden = alg === 0; };
  function draw() {
    const t = now(); while (plan.length && plan[0] <= t) { plan.shift(); ask(t); } if (steady && t >= next) { next = t + 1 / 3; ask(t); }
    const w = tape.clientWidth || 400, h = 110, X = s => w - ((t - s) / SPAN) * w, seen = L.filter(x => t - x.t < SPAN); tape.setAttribute("viewBox", `0 0 ${w} ${h}`);
    let g = ""; if (alg === 1) for (let k = Math.floor((t - t0) / WIN); k >= 0 && t - (t0 + k * WIN) < SPAN; k--) g += `<line x1="${X(t0 + k * WIN)}" x2="${X(t0 + k * WIN)}" y1="6" y2="${h - 18}" class="edge"/>`; if (alg === 2) g += `<rect x="${X(t - WIN)}" y="6" width="${w - X(t - WIN)}" height="${h - 24}" class="win"/>`;
    const pile = {}; g += seen.map(x => { const k = Math.round(x.t * 5), n = (pile[k] = (pile[k] || 0) + 1); return x.ok ? `<circle cx="${X(x.t)}" cy="${h - 24 - (n - 1) * 8}" r="3.6" class="y"/>` : `<path d="M${X(x.t) - 3} ${h - 27 - (n - 1) * 8}l6 6m0-6l-6 6" class="n"/>`; }).join("");
    tape.innerHTML = `${g}<line x1="0" x2="${w}" y1="${h - 18}" y2="${h - 18}" class="base"/><text x="${w}" y="${h - 3}" text-anchor="end">now</text><text x="${X(t - 10)}" y="${h - 3}" text-anchor="middle">10 s ago</text><text x="${X(t - 20)}" y="${h - 3}" text-anchor="middle">20 s ago</text>`;
    const have = alg === 0 ? Math.min(cap, tokens + (t - last) * rate) : 10 - L.filter(x => x.ok && x.t >= (alg === 1 ? t0 + Math.floor((t - t0) / WIN) * WIN : t - WIN)).length, top = alg === 0 ? cap : 10, full = Math.floor(have + 1e-6);
    pot.innerHTML = `<path d="M18 12h84l-9 108a6 6 0 0 1-6 6H33a6 6 0 0 1-6-6Z" class="pail"/>${Array.from({ length: top }, (_, i) => `<circle cx="${36 + (i % 4) * 16}" cy="${114 - Math.floor(i / 4) * 17}" r="6.5" class="${i < full ? "tok" : "tok no"}"/>`).join("")}`;
    pt.textContent = `${full} of ${top} left`;
    const ok = L.filter(x => x.ok).map(x => x.t); let peak = 0; for (let i = 0, j = 0; j < ok.length; j++) { while (ok[j] - ok[i] > 2) i++; peak = Math.max(peak, j - i + 1); } $("[data-peak]", el).textContent = peak;
    const z = L.at(-1); if (z) $("[data-last]", el).textContent = z.ok ? "200 OK" : `429, Retry-After: ${Math.max(1, Math.ceil(alg === 0 ? (1 - have) / rate : alg === 1 ? WIN - ((t - t0) % WIN) : WIN - (t - (L.find(x => x.ok && x.t >= t - WIN)?.t ?? t))))}`;
  }
  el.onclick = e => {
    const b = e.target.closest("button"); if (!b) return; if (b.dataset.k) { alg = +b.dataset.k; L = []; tokens = cap; last = now(); plan = []; face(); } else if (b.dataset.n) for (let i = 0; i < +b.dataset.n; i++) ask(now());
    else { let edge = t0 + (Math.floor((now() - t0) / WIN) + 1) * WIN; if (edge - now() < .5) edge += WIN; plan = [...Array(10).fill(edge - .35), ...Array(10).fill(edge + .1)]; $(".tip", el).textContent = `Wait for it: ten requests just before the line, ten right after it, in ${Math.ceil(edge - now())} seconds.`; }
    draw();
  };
  el.oninput = e => { if (e.target.id === "b-cap") { tokens = Math.min(cap, tokens + (now() - last) * rate); last = now(); cap = +e.target.value; tokens = Math.min(cap, tokens); } if (e.target.id === "b-rate") { tokens = Math.min(cap, tokens + (now() - last) * rate); last = now(); rate = +e.target.value; } if (e.target.id === "b-go") steady = e.target.checked; e.target.nextElementSibling && (e.target.nextElementSibling.textContent = e.target.value); };
  face(); draw(); return ticker(el, 90, draw);
}

/* ---------- a lease ---------- */
export function lease(el, { set }) {
  const fence = set === "fence", LEN = 44; let ttl = 6, guard = false, N, lock, store, t, tape, gap, longest, log, hurt;
  const note = (x, k = "") => { log.unshift([t, x, k]); log.length = Math.min(log.length, 5); };
  const reset = () => { t = 0; tape = []; gap = longest = 0; hurt = 0; log = []; N = ["A", "B", "C"].map(id => ({ id, lead: false, tok: 0, state: "ok" })); lock = { who: null, tok: 32, end: 0 }; store = { by: "nobody", high: 0 }; for (let i = 0; i < 4; i++) step(); draw(); };
  const every = () => Math.max(1, Math.round(ttl / 3));
  function step() {
    t++;
    for (const n of N) {
      if (n.state === "paused" || n.state === "dead") continue; const net = n.state !== "cut";
      if (n.lead) {
        if (t % 2 === 0 || n.woke) { if (guard && n.tok < store.high) { note(`Storage refuses ${n.id}: ${n.tok} is older than ${store.high}. ${n.id} knows now and steps down.`, "ok"); n.lead = false; } else { if (n.tok < store.high) { hurt++; note(`${n.id} writes with the old lease ${n.tok}, and overwrites the work of the new leader.`, "bad"); } store.by = n.id; store.high = Math.max(store.high, n.tok); } }
        if (n.lead && net && !n.woke && t % every() === 0) { if (lock.who === n.id && lock.end > t && lock.tok === n.tok) lock.end = t + ttl; else { note(`${n.id} wants to renew, but the lease isn't ${n.id}'s any more. It steps down.`); n.lead = false; } } n.woke = false;
      } else if (net && lock.end <= t) { lock = { who: n.id, tok: lock.tok + 1, end: t + ttl }; n.lead = true; n.tok = lock.tok; note(`${n.id} takes the lease, number ${lock.tok}${gap ? `, after ${gap} seconds without a leader` : ""}.`, "ok"); }
    }
    const L = N.filter(n => n.lead && n.state !== "paused" && n.state !== "dead"); if (L.length) gap = 0; else longest = Math.max(longest, ++gap);
    tape.push(N.map(n => (n.state === "dead" ? "dead" : n.state === "paused" ? "paused" : n.lead ? (L.length > 1 ? "two" : "lead") : "idle"))); if (tape.length > LEN) tape.shift();
  }
  const WORD = { ok: n => (n.lead ? "Leads" : "Waits"), paused: () => "Paused", dead: () => "Crashed", cut: n => (n.lead ? "Thinks it leads, without network" : "Without network") };
  function draw() {
    const two = tape.filter(x => x.includes("two")).length;
    const html = `<div class="nodes">${N.map(n => `<div class="work ${n.state !== "ok" ? "dead" : n.lead ? "lead" : ""}"><h4>Node ${n.id}</h4><p>${WORD[n.state](n)}${n.lead && n.state !== "dead" ? `, lease ${n.tok}` : ""}</p><div class="row">${n.state === "ok" ? `${fence ? `<button class="btn small" data-do="paused ${n.id}">Pause</button><button class="btn small" data-do="cut ${n.id}">Cut network</button>` : `<button class="btn small" data-do="dead ${n.id}">Crash</button>`}` : `<button class="btn small main" data-do="ok ${n.id}">${n.state === "paused" ? "Wake up" : n.state === "cut" ? "Repair" : "Restart"}</button>`}</div></div>`).join("")}
      <div class="work store"><h4>Lease</h4><p>${lock.end > t ? `Node ${lock.who}, number ${lock.tok}, ${lock.end - t} s left` : "Free"}</p>${fence ? `<h4>Storage</h4><p>Last write by ${store.by}${guard ? `. Highest number: ${store.high}` : ""}</p>` : ""}</div></div>
    <div class="tl" role="img" aria-label="Who led in the last ${tape.length} seconds">${N.map((n, i) => `<div><b>${n.id}</b>${tape.map(x => `<i class="${x[i]}" title="${{ lead: "leads", two: "one of two leaders", paused: "paused", dead: "crashed", idle: "waits" }[x[i]]}"></i>`).join("")}</div>`).join("")}</div>
    <p class="key"><span><i class="sw got"></i>Leads</span>${fence ? `<span><i class="sw x"></i>Two leaders at once</span><span><i class="sw pz"></i>Paused</span>` : `<span><i class="sw pz"></i>Crashed</span>`}<span><i class="sw"></i>Waits</span></p>
    <dl class="nums">${fence ? `<div><dt>Seconds with two leaders</dt><dd>${two}</dd></div><div><dt>Writes that did harm</dt><dd>${hurt}</dd></div>` : `<div><dt>Longest time without a leader</dt><dd>${longest} s</dd></div>`}</dl><ul class="news">${log.map(([s, x, k]) => `<li class="${k}"><small>${s} s</small> ${esc(x)}</li>`).join("") || "<li>What happens shows up here.</li>"}</ul>`;
    const box = $(".l-live", el), f = document.activeElement?.closest?.(".l-live [data-do]")?.dataset.do.split(" ")[1]; box.innerHTML = html; if (f) $(`[data-do$=" ${f}"]`, box)?.focus({ preventScroll: true });
  }
  el.innerHTML = `<p class="tip">${fence ? "Pause the leader, wait until another node takes over, then wake it up. Watch the storage. Then turn on fencing and do it again." : "Crash the leader. How long does it take until another one leads? Try a shorter and a longer lease."}</p><div class="l-live"></div><div class="row knobs"><label>Length of the lease <input type="range" id="l-ttl" min="3" max="15" value="6"><output>6 s</output></label>${fence ? `<label class="tick"><input type="checkbox" id="l-guard"> Storage checks the number (fencing)</label>` : ""}<button class="btn" data-reset>Start over</button></div>`;
  el.onclick = e => {
    const b = e.target.closest("button"); if (!b) return; if ("reset" in b.dataset) return reset(); const [s, id] = b.dataset.do.split(" "), n = N.find(x => x.id === id);
    if (s === "ok") { if (n.state === "paused") { n.woke = n.lead; note(`${id} wakes up${n.lead ? " and thinks that it still leads" : ""}.`); } else { if (n.state === "dead") n.lead = false; note(`${id} is back.`); } } else note(`${id} ${{ paused: "is paused", dead: "crashed", cut: "lost its network, except to the storage" }[s]}.`, "bad"); n.state = s; draw();
  };
  el.oninput = e => { if (e.target.id === "l-ttl") { ttl = +e.target.value; e.target.nextElementSibling.textContent = `${ttl} s`; } if (e.target.id === "l-guard") { guard = e.target.checked; store.high = Math.max(store.high, lock.tok); } };
  reset(); return ticker(el, 900, () => { step(); draw(); });
}

/* ---------- finding opponents ---------- */
export function match(el) {
  const rng = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const V = { start: 50, grow: 0, max: 0 }, PRE = [["Narrow, ±50 only", 50, 0, 0], ["Anyone, at once", 3000, 0, 0], ["Wider every second", 25, 8, 0]]; let on = 0;
  const people = (() => { const r = rng(42), g = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(6.2832 * r()); let t = 0; return Array.from({ length: 700 }, () => ({ t: (t += -Math.log(r() || 1e-9) * .6), s: clamp(Math.round(1200 + g() * 330), 300, 2900) })); })();
  function sim() {
    let Q = []; const out = [], end = people.at(-1).t; let i = 0; const width = (p, t) => (V.max && t - p.t >= V.max ? 9999 : V.start + V.grow * (t - p.t));
    for (let t = 0; t <= end + .5; t += .5) {
      while (i < people.length && people[i].t <= t) Q.push(people[i++]); const gone = new Set();
      for (const p of Q) { if (gone.has(p)) continue; let best = null, d = Infinity; for (const q of Q) { if (q === p || gone.has(q)) continue; const x = Math.abs(p.s - q.s); if (x < d && x <= width(p, t)) { d = x; best = q; } } if (best) { gone.add(p).add(best); out.push({ s: p.s, w: t - p.t, d }, { s: best.s, w: t - best.t, d }); } }
      Q = Q.filter(p => !gone.has(p));
    }
    Q.forEach(p => out.push({ s: p.s, w: end - p.t, left: true })); return out;
  }
  function draw() {
    const R = sim(), W = R.map(x => x.w).sort((a, b) => a - b), at = q => W[Math.min(W.length - 1, Math.floor(q * W.length))], left = R.filter(x => x.left).length, D = R.filter(x => !x.left), gap = D.reduce((a, x) => a + x.d, 0) / D.length, avg = W.reduce((a, b) => a + b, 0) / W.length, s = x => `${x < 10 ? x.toFixed(1) : Math.round(x)} s`, won = at(.99) < 20 && gap < 80;
    $(".nums", el).innerHTML = [["Average wait", s(avg)], ["p50", s(at(.5))], ["p95", s(at(.95))], ["p99", s(at(.99))], ["Average rating gap", Math.round(gap)], ["Still waiting at the end", left]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("");
    $(".goal", el).innerHTML = won ? `<span class="res ok">Done: p99 is ${s(at(.99))} with an average gap of ${Math.round(gap)}.</span>` : `Your task: p99 under 20 seconds <b>and</b> an average rating gap under 80. ${at(.99) >= 20 ? "Somebody waits too long." : "Waits are fine, but the games are uneven."}`;
    const c = $(".dots-plot", el), w = c.clientWidth || 600, h = 220, top = Math.max(30, Math.min(420, W.at(-1))), X = r => 44 + ((r - 300) / 2600) * (w - 56), Y = v => h - 26 - (Math.min(v, top) / top) * (h - 42), tick = [0, Math.round(top / 2), Math.round(top)];
    c.setAttribute("viewBox", `0 0 ${w} ${h}`); c.innerHTML = `${tick.map(v => `<line x1="44" x2="${w - 8}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="38" y="${Y(v) + 4}" text-anchor="end">${v} s</text>`).join("")}${[500, 1000, 1500, 2000, 2500].map(r => `<text x="${X(r)}" y="${h - 8}" text-anchor="middle">${r}</text>`).join("")}${R.map(x => `<circle cx="${X(x.s).toFixed(1)}" cy="${Y(x.w).toFixed(1)}" r="4" class="${x.left ? "left" : x.w > 20 ? "long" : ""}"><title>Rating ${x.s}: ${x.left ? "still waiting after" : "waited"} ${s(x.w)}${x.left ? "" : `, opponent ${x.d} apart`}</title></circle>`).join("")}`;
    $$("[data-k]", el).forEach((b, i) => b.setAttribute("aria-pressed", i === on));
  }
  const RANGE = [["start", "Range at first", 10, 400, 5, v => (v > 400 ? "anyone" : `±${v}`)], ["grow", "Wider each second by", 0, 40, 1, v => v], ["max", "Take anyone after", 0, 60, 5, v => (v ? `${v} s` : "never")]];
  el.innerHTML = `<p class="tip goal" aria-live="polite"></p>${seg("k", PRE.map(p => p[0]), 0, "Rule")}<div class="row knobs">${RANGE.map(([k, n, a, b, st]) => `<label>${n} <input type="range" id="m-${k}" min="${a}" max="${b}" step="${st}"><output></output></label>`).join("")}</div><h4 class="plot-t">How long each player waited, by rating</h4><svg class="dots-plot" role="img" aria-label="Waiting time by rating"></svg><p class="key"><span><i class="sw dot"></i>Up to 20 s</span><span><i class="sw dot long"></i>Longer than 20 s</span><span><i class="sw dot left"></i>Never found anyone</span></p><dl class="nums"></dl><p class="fine">Simulated: 700 players come in over about seven minutes. Few of them have very high or very low ratings.</p>`;
  const put = () => RANGE.forEach(([k, , , , , f]) => { const i = $(`#m-${k}`, el); i.value = V[k]; i.nextElementSibling.textContent = f(V[k]); });
  el.onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; on = +b.dataset.k; [, V.start, V.grow, V.max] = PRE[on]; put(); draw(); };
  el.oninput = e => { const k = e.target.id.slice(2); V[k] = +e.target.value; on = -1; put(); draw(); };
  put(); draw(); const ro = new ResizeObserver(() => draw()); ro.observe($(".dots-plot", el)); return () => ro.disconnect();
}
