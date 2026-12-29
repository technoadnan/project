import { $, $$, esc, rich, svg, show, day, nice, plusDays, daysBetween, shuffle, calm } from "./util.js";
import * as D from "./data.js";
import * as store from "./store.js";
import { Graph, FAMILY } from "./graph.js";
import { warm } from "./python.js";
import { Player, paintCode, codeHTML, unpack } from "./player.js";
import { parseViz, stage, paint, splitArgs } from "./views.js";

const fam = i => FAMILY[D.by.get(i.pat).family];
const A = (i, cls = "") => `<a href="${D.href(i)}"${cls ? ` class="${cls}"` : ""}>${esc(i.name)}</a>`;
const dot = i => `<i class="dot" style="--c:${fam(i).c}"></i>`;
const solved = i => (i.kind === "drill" ? store.get(i.id).solved || store.get(i.id).passed : store.get(i.id).solved);
const O = s => (/^[\d\wⁿ²³√ ·+()/]+$/.test(s) && s.length < 34 && !/ (to|once|at|as|on|for|with) /.test(s) ? `O(${s})` : s);
const cost = i => `<p class="cost"><span>Time</span> ${esc(O(i.cost[0]))} <span>Extra space</span> ${esc(O(i.cost[1]))}</p>`;
const links = i => (i.see || []).map(D.ref).filter(r => r.item);
const back = i => D.items.filter(o => (o.see || []).some(s => D.ref(s).item === i));
const why = (a, b) => [...(a.not || []), ...(a.see || [])].map(D.ref).find(r => r.item === b)?.why || [...(b.not || []), ...(b.see || [])].map(D.ref).find(r => r.item === a)?.why || (a.pat === b.pat ? b.diff || a.diff : "") || "";
const nextUp = () => { for (const p of D.patterns()) { const q = D.of(p.id, "problem").find(q => !solved(q)); if (q) return q; } return null; };
/** Right and wrong pattern guesses, per pattern. */
const guesses = () => { const t = {}; D.items.forEach(i => { const s = store.get(i.id); if (i.kind === "drill" && (s.ok || s.no)) { const x = (t[i.pat] ||= [0, 0]); x[0] += s.ok || 0; x[1] += s.no || 0; } }); return t; };
const weakest = () => Object.entries(guesses()).filter(g => g[1][1]).sort((a, b) => a[1][0] / (a[1][0] + a[1][1]) - b[1][0] / (b[1][0] + b[1][1]) || b[1][1] - a[1][1]);

function graphData(drills) {
  const nodes = D.items.filter(i => drills || i.kind !== "drill").map(i => ({ id: i.id, name: i.name, kind: i.kind, pat: i.pat, family: D.by.get(i.pat).family, done: !!solved(i) }));
  const has = new Set(nodes.map(n => n.id)), out = [], seen = new Set();
  const add = (s, t, kind) => { const k = [s, t].sort().join(); if (!has.has(s) || !has.has(t) || seen.has(k)) return; seen.add(k); out.push({ s, t, kind }); };
  D.items.forEach(i => { if (i.kind !== "pattern") add(i.pat, i.id, "has"); });
  D.items.forEach(i => { (i.not || []).map(D.ref).forEach(r => r.item && add(i.id, r.item.id, "not")); (i.see || []).map(D.ref).forEach(r => r.item && add(i.id, r.item.id, "see")); });
  return [nodes, out];
}
const share = nodes => { const p = {}; nodes.forEach(n => { if (n.kind === "problem") { const x = (p[n.pat] ||= [0, 0]); x[0] += n.done; x[1]++; } }); nodes.forEach(n => { if (n.kind === "pattern" && p[n.id]) n.share = p[n.id][0] / p[n.id][1]; }); return nodes; };

/* ---------- typing words finds patterns: used on Home and on the map ---------- */
const TRY = ["sorted array", "longest substring", "k closest", "all combinations", "fewest steps", "next bigger", "negative numbers", "minimise the maximum", "depends on"];
const mark = (text, q) => { const W = q.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 || /^[kn\d]$/.test(w)); return rich(text).replace(/(<[^>]+>)|([A-Za-z0-9]+)/g, (m, tag, w) => (tag || !W.some(x => w.toLowerCase() === x || (x.length > 3 && w.toLowerCase().startsWith(x.replace(/(ing|ed|es|s)$/, "")))) ? m : `<mark>${m}</mark>`)); };
const hitList = (q, n) => (q.trim() ? D.match(q).slice(0, n).map(({ p, line }) => `<li><button data-id="${p.id}"><b>${esc(p.name)}</b><span>${line ? mark(line.said ? `${line.said}: ${line.text}` : line.text, q) : ""}</span>${svg("next", 18)}</button></li>`).join("") || `<li class="none">No match. Use the words of the question: sorted, longest, all, fewest.</li>` : "");

/* ---------- home ---------- */
const NOTE = "sliding-window";
function demo(el, item, run) {                                    // the tilted window: a real run, playing on its own
  const F = unpack(run.frames), lines = item.code.split("\n");
  el.innerHTML = `<div class="p-top"><span class="lights"><i></i><i></i><i></i></span><span class="tab">${esc(item.run.split("(")[0])}.py</span></div>
    <div class="stage" style="--c:56%"><div class="pane"><ol class="code">${lines.map((l, n) => `<li data-l="${n + 1}"><i class="g"></i><span class="t">${paintCode(l) || " "}</span></li>`).join("")}</ol></div><div class="scene"><div class="views"></div><p class="says"></p></div></div>`;
  const V = stage(parseViz(item.viz), F, 330); $(".views", el).innerHTML = V.map(v => `<figure><svg width="${v.w}" height="${v.h}"></svg></figure>`).join("");
  const S = $$(".views svg", el), L = $$(".code li", el); let i = Math.min(14, F.length - 1);
  const go = () => { const f = F[i]; V.forEach((v, k) => paint(S[k], v.draw(f, F[i - 1]))); L.forEach((x, n) => { x.classList.toggle("on", n === f.l - 1); x.classList.toggle("same", item.at[n] && item.at[n] === item.at[f.l - 1]); }); $(".says", el).innerHTML = rich(item.step[item.at[f.l - 1] - 1] || "Set up the window."); };
  if (calm.matches) { i = Math.floor(F.length * .6); go(); return () => {}; }
  go(); const t = setInterval(() => { if (document.hidden) return; i = (i + 1) % F.length; go(); }, 850); return () => clearInterval(t);
}
/** This week: what was solved so far (solid), what comes back (dotted). */
function week() {
  const t = day(), [y, m, d] = t.split("-").map(Number), mon = plusDays(t, -((new Date(y, m - 1, d).getDay() + 6) % 7)), days = Array.from({ length: 7 }, (_, k) => plusDays(mon, k));
  const n = Object.fromEntries(days.map(x => [x, 0])); let done = 0;
  Object.entries(store.all()).forEach(([id, s]) => { if (!s.solved || !D.by.has(id)) return; [s.solved, ...(s.again || [])].forEach(x => { if (x in n) { n[x]++; done++; } }); const due = store.nextDue(s); if (due) { const x = due < t ? t : due; if (x in n && x > t) n[x]++; } });
  const v = days.map(x => n[x]), top = Math.max(3, ...v), X = k => 50 + k * 100, Y = k => 90 - v[k] / top * 80, now = days.indexOf(t);
  const line = (a, b) => { let p = `M${X(a)},${Y(a)}`; for (let k = a; k < b; k++) p += `C${X(k) + 45},${Y(k)} ${X(k + 1) - 45},${Y(k + 1)} ${X(k + 1)},${Y(k + 1)}`; return p; };
  return { done, svg: `<div class="week" role="img" aria-label="${done} solved this week"><svg viewBox="0 0 700 100" preserveAspectRatio="none">${now < 6 ? `<path class="later" d="${line(now, 6)}"/>` : ""}${now > 0 ? `<path class="past" d="${line(0, now)}"/>` : ""}</svg><i style="left:${X(now) / 7}%;top:${Y(now)}px"></i>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w, k) => `<span${k === now ? ` class="on"` : ""}>${w}</span>`).join("")}</div>` };
}
export function home(el) {
  el.innerHTML = `<section class="home"><div class="hero"><div class="say"><h1>Which pattern is&nbsp;it?</h1><p>Type the words from the question.</p>
      <div class="ask-box"><label class="sr" for="hunt">Words from the question</label>${svg("search")}<input id="hunt" type="search" placeholder="longest substring, k closest…" autocomplete="off" spellcheck="false"></div>
      <div class="chips">${TRY.slice(0, 6).map(t => `<button>${t}</button>`).join("")}</div><ol class="hits"></ol></div>
      <a class="tilt" href="#p-${NOTE}" aria-label="Open the sliding window pattern"><div class="player win" aria-hidden="true"></div></a></div>
    <div class="dash"></div></section>`;
  const hunt = $("#hunt", el), find = () => { $(".hits", el).innerHTML = hitList(hunt.value, 3); $(".chips", el).hidden = !!hunt.value.trim(); };
  hunt.oninput = find; hunt.onkeydown = e => { if (e.key === "Enter") $(".hits button", el)?.click(); };
  $(".chips", el).onclick = e => { if (e.target.tagName === "BUTTON") { hunt.value = e.target.textContent; find(); hunt.focus(); } };
  $(".hits", el).onclick = e => { const b = e.target.closest("[data-id]"); if (b) location.hash = "p-" + b.dataset.id; };
  let stop = () => {}, gone = false; const item = D.by.get(NOTE); if (innerWidth > 900) D.runOf(item).then(r => { if (!gone) stop = demo($(".win", el), item, r); }).catch(() => {});
  const draw = () => {
    const P = D.items.filter(i => i.kind === "problem"), n = P.filter(solved).length, due = store.due().filter(id => D.by.has(id)), w = week(), nx = nextUp(), weak = weakest(), g = Object.values(guesses()).reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]);
    $(".dash", el).innerHTML = `
      <a class="box lime" href="${due.length ? "#review" : nx ? D.href(nx) : "#spot"}"><h2>${due.length ? "Due today" : "Next up"}</h2>${due.length ? `<p class="num">${due.length}</p><p>${due.slice(0, 2).map(id => esc(D.by.get(id).name)).join(", ")}${due.length > 2 ? ` and ${due.length - 2} more` : ""}</p>` : `<p class="next">${esc(nx?.name || "A round of Spot it")}</p><p>${nx ? esc(D.by.get(nx.pat).name) : "Everything is solved"}</p>`}<span class="go">${svg("out", 18)}</span></a>
      <section class="box glow"><h2>Solved</h2><p class="num">${n}<small>of ${P.length}</small></p>${w.svg}</section>
      <a class="box" href="#spot"><h2>Spot it</h2><p class="num">${g[0] + g[1] ? Math.round(g[0] / (g[0] + g[1]) * 100) + "%" : "–"}</p>${weak.length ? `<ul>${weak.slice(0, 3).map(([p, [a, b]]) => `<li>${dot(D.by.get(p))}${esc(D.by.get(p).name)}<span>${a}/${a + b}</span></li>`).join("")}</ul>` : `<p>10 stories. Name the pattern, no code.</p>`}<span class="go">${svg("out", 18)}</span></a>
      <section class="box bars"><h2>By topic</h2><div>${Object.entries(FAMILY).map(([k, f]) => { const m = P.filter(i => D.by.get(i.pat).family === k), a = m.filter(solved).length; return `<a href="#patterns" style="--c:${f.c};--h:${Math.round(a / m.length * 100)}%"><span class="n">${a}/${m.length}</span><i></i><span>${f.short}</span></a>`; }).join("")}</div></section>`;
  };
  draw(); const off = store.on(draw); return () => { gone = true; off(); stop(); };
}

/* ---------- map ---------- */
export function map(el) {
  el.innerHTML = `<section class="map">
    <canvas role="img" aria-label="Map of patterns and problems. The same content is on the Patterns page as a list."></canvas>
    <div class="hunt"><div class="ask-box"><label class="sr" for="hunt">Words from the question</label>${svg("search")}<input id="hunt" type="search" placeholder="Words from the question" autocomplete="off" spellcheck="false"></div>
      <div class="chips">${TRY.map(t => `<button>${t}</button>`).join("")}</div><ol class="hits"></ol></div>
    <aside class="peek" hidden></aside>
    <div class="zoom"><button data-z="-" aria-label="Zoom out">${svg("minus", 18)}</button><output>100%</output><button data-z="+" aria-label="Zoom in">${svg("plus", 18)}</button><button data-z="0" aria-label="Show everything">${svg("fit", 18)}</button></div>
    <div class="foot"><div class="fams">${Object.entries(FAMILY).map(([k, f]) => `<button data-f="${k}" aria-pressed="false">${f.name}</button>`).join("")}</div><label class="check"><input type="checkbox" id="drills"> Original problems</label></div>
    <div class="trail" hidden></div></section>`;
  const box = $(".map", el), peek = $(".peek", el), hunt = $("#hunt", el), hits = $(".hits", el), trail = $(".trail", el), foot = $(".foot", el); let g, path = [];
  const wide = () => box.clientWidth > 900;
  const inset = () => (wide() ? { l: 330, r: peek.hidden ? 0 : 380, t: 74, b: peek.hidden ? 66 : 112 } : { t: peek.hidden ? (hits.children.length ? 320 : 180) : 130, b: peek.hidden ? 150 : box.clientHeight * .5 + 70 });
  const start = drills => { g?.destroy(); const c = $("canvas", el), d = c.cloneNode(); c.replaceWith(d); const [N, L] = graphData(drills); g = new Graph(d, share(N), L, { onPick: open, onOpen: id => (location.hash = D.href(D.by.get(id))), onZoom: k => ($(".zoom output", el).textContent = Math.round(k * 100) + "%") }); g.inset = inset(); g.size(); };
  const open = id => {
    const i = id && D.by.get(id); peek.hidden = !i; g.inset = inset();
    const last = path[path.length - 1]; if (!i) path = []; else if (path.includes(id)) path = path.slice(0, path.indexOf(id) + 1); else path = last && g.near.get(last)?.has(id) ? [...path, id].slice(-5) : [id];
    g.path = path; g.pick(id || null); trail.hidden = !i; foot.hidden = !!i;
    if (!i) { g.fit(); return; }
    const reason = path.length > 1 ? why(D.by.get(path[path.length - 2]), i) : "";
    trail.innerHTML = `<div><span>${path.length > 1 ? "Your path" : "Click a connected node to follow the idea"}</span><p>${path.map((x, n) => `<button data-id="${x}"${n === path.length - 1 ? ` class="on"` : ""}>${esc(D.by.get(x).name)}</button>`).join("<i>»</i>")}</p>${reason ? `<p class="reason">${rich(reason)}</p>` : ""}</div><button class="btn" data-clear>Clear</button>`;
    peek.innerHTML = `<button class="ib x" aria-label="Close">${svg("close")}</button><p class="from">${dot(i)}${i.kind === "pattern" ? FAMILY[i.family].name : A(D.by.get(i.pat))}</p><h2>${esc(i.name)}</h2>` + (i.kind === "pattern"
      ? `<p>${rich(i.idea)}</p><h3>Use it when</h3><ul>${i.when.map(w => `<li>${rich(w)}</li>`).join("")}</ul><h3>Templates</h3><ul class="uses">${i.tpl.map(t => `<li><a href="${D.href(i)}:${t.id}">${esc(t.name)}</a> ${rich(t.use)}</li>`).join("")}</ul>`
      : i.kind === "problem" ? `<p>${rich(i.ask)}</p><h3>The catch</h3><p>${rich(i.catch)}</p>` : `<p>${rich(i.story)}</p>`) + `<a class="btn main wide" href="${D.href(i)}">Open</a>`;
    peek.scrollTop = 0; $(".x", peek).onclick = () => open(null);
    g.fit(wide() ? g.near.get(id) : new Set([...g.near.get(id)].filter(x => D.by.get(x).pat === i.pat)), g.inset, true); g.moved = true;
  };
  const search = q => { $$(".fams button", el).forEach(x => x.setAttribute("aria-pressed", false)); $(".chips", el).hidden = !!q.trim(); hits.innerHTML = hitList(q, 4); const ids = $$("[data-id]", hits).map(b => b.dataset.id); g.lit = ids.length ? new Set(ids) : null; g.ask(); };
  hunt.oninput = () => { if (!peek.hidden) open(null); search(hunt.value); };
  hunt.onkeydown = e => { if (e.key === "Enter") $("button", hits)?.click(); };
  $(".chips", el).onclick = e => { if (e.target.tagName === "BUTTON") { hunt.value = e.target.textContent; search(hunt.value); } };
  hits.onclick = e => { const b = e.target.closest("[data-id]"); if (b) { path = []; open(b.dataset.id); } };
  trail.onclick = e => { const b = e.target.closest("button"); if (b) open(b.dataset.id || null); };
  $(".zoom", el).onclick = e => { const z = e.target.closest("[data-z]")?.dataset.z; if (z === "0") { g.moved = false; g.fit(); } else if (z) g.zoom(g.w / 2, g.h / 2, z === "+" ? 1.3 : 1 / 1.3); };
  const topic = () => { const f = $(".fams [aria-pressed=true]", el)?.dataset.f; g.lit = f ? new Set(g.nodes.filter(n => n.family === f).map(n => n.id)) : null; g.picked = null; g.ask(); };
  $(".fams", el).onclick = e => { const b = e.target.closest("button"); if (!b) return; const on = b.getAttribute("aria-pressed") !== "true"; $$(".fams button", el).forEach(x => x.setAttribute("aria-pressed", x === b && on)); topic(); };
  $("#drills", el).onchange = e => { peek.hidden = trail.hidden = true; path = []; start(e.target.checked); $(".fams [aria-pressed=true]", el) ? topic() : search(hunt.value); };
  start(false);
  const off = store.on(() => { g.nodes.forEach(n => (n.done = !!solved(D.by.get(n.id)))); share(g.nodes); g.ask(); });
  document.fonts?.ready.then(() => g.ask());
  return { off: () => { off(); g.destroy(); }, key: e => { if (e.key === "Escape" && !peek.hidden) { open(null); return true; } } };
}

/* ---------- patterns ---------- */
const SIZES = [["n ≤ 20", "2ⁿ", "Try everything", ["backtracking", "bit-manipulation"]], ["n ≤ 500", "n³", "Every piece from i to j", ["dp-2d"]], ["n ≤ 5,000", "n²", "Every pair, or a table", ["dp-2d", "dp-knapsack", "dp-1d"]],
  ["n ≤ 1,000,000", "n or n log n", "One pass, a sort or a heap", ["sliding-window", "prefix-sum", "two-pointers", "monotonic-stack", "heap-top-k", "greedy"]], ["n ≥ 1,000,000,000", "log n", "Halve it every time", ["binary-search", "binary-search-answer"]]];
export function patterns(el) {
  const all = D.items.filter(i => i.kind === "problem"), G = guesses();
  el.innerHTML = `<section class="wrap"><header class="head"><h1>Patterns</h1><p>${all.filter(solved).length} of ${all.length} problems solved. The grey lines are what the question will say.</p></header>
    ${Object.entries(FAMILY).map(([k, f]) => `<section class="fam"><h2>${f.name}</h2><ul class="cards" style="--n:${{ 7: 4, 5: 3 }[D.patterns().filter(p => p.family === k).length] || D.patterns().filter(p => p.family === k).length}">${D.patterns().filter(p => p.family === k).map((p, n0, a) => { const m = D.of(p.id, "problem"), n = m.filter(solved).length, s = G[p.id];
      return `<li><a href="${D.href(p)}" style="--c:${f.c};--i:${a.length > 1 ? n0 / (a.length - 1) : 0}"><b>${esc(p.name)}</b><span class="sig">${p.when.slice(0, 3).map(w => `<span>${rich(w)}</span>`).join("")}</span><span class="tally"><span class="bar" style="--p:${n / m.length * 100}%"></span>${n}/${m.length}${s ? `<span class="ok">${svg("check", 13)}${s[0]}</span><span class="no">${svg("close", 13)}${s[1]}</span>` : ""}</span></a></li>`; }).join("")}</ul></section>`).join("")}
    <section class="fam"><h2>What the size of n tells you</h2><p class="lead">The limits in the question give away how fast you must be. About 100 million simple steps fit into a second.</p><div class="sizes">${SIZES.map(([n, t, w, p]) => `<div><b>${n}</b><span class="t">${t}</span><span>${w}</span><span class="tags">${p.map(x => A(D.by.get(x))).join("")}</span></div>`).join("")}</div></section></section>`;
}

/* ---------- shared bits ---------- */
/** The explorer on the left: every pattern is a folder. The one you are in opens by itself; the arrow folds any of them, and the whole list can be put away. */
const LIST = "pattern-map:list", byHand = new Set(); let folded = null, wasIn = null;
/** `secret`: the pattern isn't named yet, so the list stays as it was. The function that comes back ends the page; its `tell` opens the right folder. */
function shell(el, i, html, secret) {
  const enter = () => { if (wasIn !== i.pat) { wasIn = i.pat; folded = null; } }; if (!secret) enter();
  const isOpen = p => byHand.has(p) || (p === wasIn && folded !== p);
  const flip = p => { if (isOpen(p)) { byHand.delete(p); if (p === wasIn) folded = p; } else if (p === wasIn) folded = null; else byHand.add(p); };
  const file = o => `<a href="${D.href(o)}" title="${esc(o.name)}" class="f${o === i ? " on" : ""}"${o === i ? ` aria-current="page"` : ""}>${svg(o.kind === "drill" ? "star" : "file", 16)}<span>${esc(o.name)}</span>${solved(o) ? `<i class="ok">${svg("check", 13)}</i>` : ""}</a>`;
  const tree = () => Object.entries(FAMILY).map(([k, f]) => `<p>${f.name}</p>` + D.patterns().filter(p => p.family === k).map(p => { const open = isOpen(p.id); return `<div class="d${open ? " open" : ""}${p === i ? " on" : ""}"><button data-fold="${p.id}" aria-expanded="${open}" aria-label="Problems in ${esc(p.name)}">${svg("next", 14)}</button><a href="${D.href(p)}">${svg("folder", 16)}<span>${esc(p.name)}</span></a></div><div class="in"><div>${D.of(p.id, "problem").map(file).join("")}${D.of(p.id, "drill").map(file).join("")}</div></div>`; }).join("")).join("");
  el.innerHTML = `<div class="study"><nav class="explorer" aria-label="All patterns"><div class="ex-top"><b>All patterns</b><button class="ib" data-all aria-label="Fold all" title="Fold all">${svg("fold", 17)}</button><button class="ib" data-side>${svg("side", 18)}</button></div><div class="tree"></div></nav><article class="wrap">${html}</article></div>`;
  const nav = $(".explorer", el), ex = $(".tree", nav), draw = () => (ex.innerHTML = tree()), find = () => { const on = $(".on", ex); if (on && isOpen(i.pat)) ex.scrollTop = Math.max(0, on.offsetTop - ex.clientHeight / 3); }; draw(); find();
  const show = () => $$(".d", ex).forEach(d => { const b = $("button", d), o = isOpen(b.dataset.fold); d.classList.toggle("open", o); b.setAttribute("aria-expanded", o); });
  const side = $("[data-side]", nav), away = hide => { $(".study", el).classList.toggle("slim", hide); const t = hide ? "Show the list" : "Hide the list"; side.title = t; side.setAttribute("aria-label", t); side.setAttribute("aria-expanded", !hide); };
  let hide = false; try { hide = localStorage.getItem(LIST) === "off"; } catch { /* private mode */ } away(hide);
  nav.onclick = e => {
    const b = e.target.closest("[data-fold]"), here = e.target.closest(".d.on a");
    if (b || here) { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); flip(b ? b.dataset.fold : i.pat); show(); }                // on its own page, the name folds too
    if (e.target.closest("[data-all]")) { byHand.clear(); folded = wasIn; show(); }
    if (e.target.closest("[data-side]")) { away(hide = !hide); try { localStorage.setItem(LIST, hide ? "off" : "on"); } catch { /* private mode */ } }
  };
  const off = store.on(() => { const y = ex.scrollTop; draw(); ex.scrollTop = y; }); off.tell = () => { enter(); draw(); find(); }; return off;
}
const pager = (a, b) => `<nav class="pager" aria-label="Previous and next">${[[a, "prev"], [b, "next"]].map(([o, k]) => { const [to, name] = o ? (o.id ? [D.href(o), o.name] : o) : []; return !to ? "<span></span>" : `<a href="${to}">${k === "prev" ? svg(k, 16) : ""}<span>${esc(name)}</span>${k === "next" ? svg(k, 16) : ""}</a>`; }).join("")}</nav>`;
/** In the order of the list on the left. From a pattern to the next pattern; from a problem to the next problem. */
const beside = i => { const O = Object.keys(FAMILY).flatMap(f => D.patterns().filter(p => p.family === f)), L = i.kind === "pattern" ? O : O.flatMap(p => [p, ...D.of(p.id, "problem"), ...D.of(p.id, "drill")]), k = L.indexOf(i); return pager(L[k - 1] || ["#patterns", "All patterns"], L[k + 1] || ["#spot", "Spot it"]); };
const crumbs = i => { const p = D.by.get(i.pat); return `<p class="crumbs"><a href="#patterns">${fam(i).name}</a>${svg("next", 14)}${i === p ? esc(p.name) : A(p) + svg("next", 14) + (i.kind === "drill" ? "Original problem" : esc(i.name))}</p>`; };
async function player(slot, item, opt, got) {
  try { const run = await D.runOf(item); if (slot.isConnected) { warm(1500); got(new Player(slot, item, run, { ask: task(item), ...opt })); } }
  catch { slot.innerHTML = `<p class="oops">The recorded run didn't load. <button class="btn small">Try again</button></p>`; $("button", slot).onclick = () => { slot.innerHTML = ""; player(slot, item, opt, got); }; }
}
/** Memory over time: it fades, every repeat lifts it, and it fades slower each time. */
function curve(s) {
  const P = s ? store.plan(s) : store.NAMES.map(name => ({ name })), done = s ? P.filter(d => d.done).length : 5, x = k => 16 + k * 62, top = 14, low = [66, 56, 46, 38, 32], late = s && store.nextDue(s) <= day();
  const seg = k => `C${x(k) + 14},${low[k]} ${x(k) + 40},${low[k] + 8} ${x(k + 1)},${top}`, path = (a, b) => { let p = `M${x(a)},${top}`; for (let k = a; k < b; k++) p += seg(k); return p; };
  return `<svg class="curve" viewBox="0 0 352 ${s ? 124 : 108}" role="img" aria-label="Repeat after 1 day, 3 days, 1 week, 2 weeks and 1 month"><path class="axis" d="M8,6V78H346"/>${done < 5 ? `<path class="later" d="${path(done, 5)}"/>` : ""}${done ? `<path class="past" d="${path(0, done)}"/>` : ""}${P.map((d, k) => `<g class="${k < done ? "done" : k === done && s ? (late ? "late" : "next") : ""}" transform="translate(${x(k + 1)},78)"><circle r="9"/>${k < done ? `<path d="M-4,.5L-1,3.5L4,-3"/>` : ""}<text y="25">${d.name}</text>${d.date ? `<text class="date" y="41">${nice(d.date)}</text>` : ""}</g>`).join("")}</svg>`;
}
const solveBox = i => { const s = store.get(i.id); if (!s.solved) return `<button class="btn main" data-solve>${svg("check", 18)} Mark as solved</button>`;
  return `<div class="plan"><p>${s.again?.length ? "Repeated" : "Solved"} ${nice(store.last(s))} <button class="link" data-unsolve>Undo</button></p>${curve(s)}${store.nextDue(s) ? store.last(s) >= day() ? "" : `<button class="btn${store.nextDue(s) <= day() ? " main" : ""} wide" data-again>Solved it again today</button>` : `<p>All five repeats done.</p>`}</div>`; };
function wireSolve(el, i) {
  const slot = $(".solve", el), draw = () => { slot.innerHTML = solveBox(i); slot.classList.toggle("has", !!store.get(i.id).solved); }; draw();
  slot.onclick = e => { const b = e.target.closest("button"); if (!b) return; const s = store.get(i.id);
    if ("solve" in b.dataset) store.set(i.id, { solved: day(), again: [] });
    if ("unsolve" in b.dataset) store.undo(i.id);
    if ("again" in b.dataset) store.set(i.id, { again: [...(s.again || []), day()] }); };
  return store.on(draw);
}
const noteBox = i => `<section class="card tint note"><h2><label for="note-${i.id}">My notes</label></h2><textarea id="note-${i.id}" placeholder="The bug or wrong turn."></textarea></section>`;
function wireNote(el, i) { const t = $("#note-" + i.id, el); t.value = store.get(i.id).note || ""; t.oninput = () => store.set(i.id, { note: t.value }, true); return store.on(() => { const v = store.get(i.id).note || ""; if (document.activeElement !== t && t.value !== v) t.value = v; }); }
const row = (i, text) => `<li><a href="${D.href(i)}"><span class="tick${solved(i) ? " on" : ""}">${solved(i) ? svg("check", 14) : ""}</span><b>${esc(i.name)}</b><span class="what">${text}</span>${svg("next", 16)}</a></li>`;
/** A tip as headline and explanation. "Lead: rest" splits at the colon, everything else after its first sentence. Two leads in one tip ("First yes: … Last yes: …") become two. */
function tip(t) {
  const L = [], up = s => s.replace(/^(?!(?:slow|low|high|fast|a)\b)[a-z]+(?=[ ,])/, w => w[0].toUpperCase() + w.slice(1)); let pairs = false;
  t.split(/(?<=[.?!]"?) (?=[^a-z])/).forEach((s, k) => {
    const m = (!k || pairs) && s.match(/^((?:`[^`]*`|[^:{"`]){2,34}): (.+)$/);
    if (m) { pairs = true; L.push([m[1], up(m[2])]); } else if (!k) L.push([s.replace(/(?<!\.)\.$/, ""), ""]); else L[L.length - 1][1] += " " + s;
  });
  return L.map(([a, b]) => `<b>${rich(a)}</b>${b.trim() ? `<span>${rich(b.trim())}</span>` : ""}`).join("");
}
const connected = i => { const own = links(i), L = [...own, ...back(i).filter(o => !own.some(r => r.item === o)).map(o => ({ item: o, why: "builds on this" }))]; return L.length ? `<section class="card tint conn2"><h2>Connected</h2><ul class="conn">${L.map(r => `<li>${dot(r.item)}${A(r.item)}<span>${rich(r.why)}</span></li>`).join("")}</ul></section>` : ""; };

/* ---------- blank templates ---------- */
/** Code with gaps: words to replace when blank, the code of a real problem when filled in. */
const gaps = full => l => l.split(/⟦(.*?)⟧/).map((s, n) => (n % 2 ? `<span class="gap">${full ? paintCode(s) : esc(s)}</span>` : paintCode(s))).join("");
const tplName = (i, id) => D.by.get(i.pat).tpl.find(t => t.id === id);
function templates(box, i, part) {
  let at = Math.max(0, i.tpl.findIndex(t => t.id === part)), full = false;
  box.innerHTML = `<div class="pick" role="tablist" aria-label="Templates" aria-orientation="vertical">${i.tpl.map((t, n) => `<button role="tab" id="tpl-${n}" aria-controls="tpl" data-t="${n}"><b>${esc(t.name)}</b><span>${rich(t.use)}</span></button>`).join("")}</div>
    <div class="tpl" id="tpl" role="tabpanel"><div class="t-top"><div class="seg"><button data-full="">Blank</button><button data-full="1">Filled in</button></div><p></p></div><div class="pane"><ol class="code"></ol></div><p class="fits"></p></div>`;
  const draw = () => {
    const t = i.tpl[at], q = D.by.get(t.fill), used = D.of(i.id, "problem").filter(p => p.fits.includes(t.id));
    $$("[data-t]", box).forEach((b, n) => { b.setAttribute("aria-selected", n === at); b.tabIndex = n === at ? 0 : -1; });
    $$("[data-full]", box).forEach(b => b.setAttribute("aria-pressed", !!b.dataset.full === full));
    $(".tpl", box).setAttribute("aria-labelledby", "tpl-" + at); $(".tpl", box).classList.toggle("full", full);
    $(".t-top p", box).innerHTML = full ? `with ${q ? A(q) : esc(t.fill)}` : t.code.includes("⟦") ? "Replace the coloured parts." : "Nothing to replace. Learn it as it is.";
    $(".code", box).innerHTML = codeHTML((full ? t.full : t.code).split("\n"), null, gaps(full)); $(".pane", box).scrollLeft = 0;
    $(".fits", box).innerHTML = used.length ? `<span>Problems</span>${used.map(p => A(p)).join("")}` : `<span>Example</span>${esc(t.fill)}`;
  };
  box.onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.t) { at = +b.dataset.t; if (innerWidth < 900) $(".tpl", box).scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" }); } else full = !!b.dataset.full; draw(); };
  $(".pick", box).onkeydown = e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); at = (at + d + i.tpl.length) % i.tpl.length; draw(); $$("[data-t]", box)[at].focus(); };
  draw(); return id => { at = Math.max(0, i.tpl.findIndex(t => t.id === id)); draw(); };
}

/* ---------- the flowchart of a pattern, and the way of one problem through it ---------- */
const flow = i => `<ol class="flow">${i.flow.ask.map(([q, no]) => `<li><div><p class="fl-q">${esc(q)}</p><span class="fl-yes">Yes</span></div>${no.length ? `<div class="fl-no"><b>No</b><ul>${no.map(([why, id]) => { const o = D.by.get(id); return `<li>${esc(why)}${o ? `<span class="from">${dot(o)}${A(o)}</span>` : ""}</li>`; }).join("")}</ul></div>` : ""}</li>`).join("")}
  <li class="fl-end"><div><p class="fl-q"><b>${esc(i.name)}</b>${esc(i.flow.then)}</p></div><ul class="fl-to" style="--n:${i.flow.to.length}">${i.flow.to.map(([t, sign]) => `<li><span>${esc(sign)}</span><a href="${D.href(i)}:${t}">${esc(i.tpl.find(x => x.id === t).name)}</a></li>`).join("")}</ul></li></ol>`;
const walk = i => { const p = D.by.get(i.pat); return `<section class="card walk"><h2>Flowchart</h2><ol>${i.walk.map((a, n) => `<li><span>${esc(p.flow.ask[n][0])}</span><b>${esc(a)}</b></li>`).join("")}<li class="fl-hit"><span>${esc(p.name)}. ${esc(p.flow.then)}</span><b>${i.fits.map(f => `<a href="${D.href(p)}:${f}">${esc(tplName(i, f).name)}</a>`).join(" + ")}</b></li></ol></section>`; };

/* ---------- one pattern ---------- */
export function pattern(el, i, part) {
  const P = D.of(i.id, "problem"), R = D.of(i.id, "drill");
  const offs = [shell(el, i, `
    <header class="top2"><div>${crumbs(i)}<h1>${esc(i.name)}</h1><p class="lead">${rich(i.idea)}</p>${cost(i)}</div><div class="local"><canvas role="img" aria-label="Patterns connected to ${esc(i.name)}"></canvas></div></header>
    <h2 class="sec first">Flowchart</h2><p class="lead">Ask yourself from top to bottom. A no leads to a better pattern.</p>${flow(i)}
    <h2 class="sec" id="templates">Templates</h2><p class="lead">Pick by what the question asks.</p><section class="tpls"></section>
    <h2 class="sec">See it run</h2><p class="lead">One small example, step by step.</p><div class="slot"></div>
    <h2 class="sec">Tips and pitfalls</h2><ol class="tips" style="--n:${{ 4: 2 }[i.tip.length] || 3}">${i.tip.map((t, n) => `<li style="--i:${n / Math.max(1, i.tip.length - 1)}">${tip(t)}</li>`).join("")}</ol>
    <h2 class="sec">Problems</h2><p class="lead">Which template, and what changes.</p><ul class="rows small">${P.map(p => row(p, `<span class="tpl-tags">${p.fits.map(f => `<em>${esc(tplName(p, f).name)}</em>`).join("")}</span><span>${rich(p.diff)}</span>`)).join("")}</ul>
    <h2 class="sec">Original problems</h2><p class="lead">Told as stories, not on LeetCode.</p><ul class="rows small">${R.map(p => row(p, `<span class="one">${esc(p.story.replace(/`/g, ""))}</span>`)).join("")}</ul>
    ${beside(i)}`)];
  const pick = templates($(".tpls", el), i, part), down = () => $("#templates", el)?.scrollIntoView(); if (part) requestAnimationFrame(down);
  const near = new Set([i.id]); D.items.forEach(o => { if (o.kind !== "pattern") return; const ns = (o.not || []).map(s => D.ref(s).item?.id); if (o.id === i.id) ns.forEach(n => n && near.add(n)); else if (ns.includes(i.id)) near.add(o.id); });
  D.items.forEach(o => { if (o.pat !== i.id) links(o).forEach(l => { if (l.item.id === i.id || l.item.pat === i.id) near.add(o.pat); }); else links(o).forEach(l => near.add(l.item.pat)); });
  const nodes = [...near].map(id => D.by.get(id)).filter(Boolean).map(p => ({ id: p.id, name: p.name, kind: "pattern", pat: p.id, family: p.family }));
  const go = id => { if (id && id !== i.id) location.hash = D.href(D.by.get(id)); };
  const g = new Graph($(".local canvas", el), nodes, nodes.filter(n => n.id !== i.id).map(n => ({ s: i.id, t: n.id, kind: "not" })), { mini: true, focus: i.id, onPick: go });
  let pl; player($(".slot", el), i, {}, p => (pl = p));
  return { off: () => { offs.forEach(f => f()); g.destroy(); pl?.destroy(); }, key: e => pl?.press(e), open: id => { pick(id); down(); } };
}

/* ---------- one problem ---------- */
const table = v => v.replace(/\], (?=\[|\d+:)/g, "],\n ");           // a grid or a map reads better with one row per line
const words = ({ full: f }) => `${f.q.map(t => `<p>${rich(t)}</p>`).join("")}<h3>Return</h3><p>${rich(f.give)}</p><h3>Limits</h3><ul>${f.limits.map(t => `<li>${rich(t)}</li>`).join("")}</ul>`;
const exs = ({ full: f }) => { const out = e => { const v = show(e.out).replace(/'/g, '"'); return e.in.some(([k]) => k === "grid") ? table(v) : v; };
  return `<div class="exs">${f.ex.map((e, n) => `<div class="exa"><h3>Example ${n + 1}</h3><dl>${e.in.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${paintCode(k === "grid" || v[0] === "{" ? table(v) : v)}</dd>`).join("")}<dt class="o">result</dt><dd class="o">${paintCode(out(e))}</dd></dl><p>${rich(e.why)}</p></div>`).join("")}</div>`; };
const asked = i => `<section class="card glow asked"><div><h2>The question</h2>${words(i)}</div>${exs(i)}</section>`;
/** The one example of an original problem, value by value like the others: "f(tree([1, 2]), 3)" is root and k. */
const one = i => { const [, f, inner] = i.run.match(/^(\w+)\((.*)\)$/s), P = i.code.match(new RegExp(`^def ${f}\\((.*)\\)`, "m"))[1].split(","), val = v => v.match(/^(?:tree|linked)\((.*)\)$/s)?.[1] || v, out = show(i.out).replace(/'/g, '"');
  return `<div class="exs"><div class="exa"><h3>Example</h3><dl>${splitArgs(inner).map((v, k) => `<dt>${esc(P[k].split("=")[0].trim())}</dt><dd>${paintCode(/^\[\[/.test(v) && v.length > 60 ? table(val(v)) : val(v))}</dd>`).join("")}<dt class="o">result</dt><dd class="o">${paintCode(out)}</dd></dl></div></div>`; };
/** The same question for the left side of the editor. A pattern has none: its idea and one run say what to write. */
const task = i => `<h2>${esc(i.name)}</h2>${i.full ? words(i) + exs(i) : `<p>${rich(i.story || i.idea)}</p>${i.story ? one(i) : example(i)}`}`;
const hint = i => `<section class="card glow hint"><h2>The catch</h2><p inert>${rich(i.catch)}</p><button class="btn small">${svg("eye", 17)} Show the hint</button></section>`;
const wireHint = el => ($(".hint", el).onclick = e => { const c = e.currentTarget; $("p", c).inert = false; c.classList.remove("hint"); $("button", c)?.remove(); c.onclick = null; });
export function problem(el, i) {
  const n = i.lc?.split(" ")[0], u = D.url(i);
  const offs = [shell(el, i, `
    <header class="top2"><div>${crumbs(i)}<h1>${esc(i.name)}</h1><p class="out">${[u, i.more].filter(Boolean).map((x, k) => `<a href="${esc(x)}" rel="noopener">${D.site(x)}${!k && n ? " " + n : ""} ${svg("out", 15)}</a>`).join("")}${(i.vid || "").split(" ").filter(Boolean).map((v, k, a) => `<a href="https://www.youtube.com/watch?v=${esc(v)}" rel="noopener">Video${a.length > 1 ? " " + (k + 1) : ""} ${svg("out", 15)}</a>`).join("")}</p>${cost(i)}</div><div class="solve"></div></header>
    ${asked(i)}${walk(i)}
    <div class="two"><section class="card"><h2>Restate it</h2><p>${rich(i.ask)}</p></section>${hint(i)}</div>
    <div class="slot"></div>
    <div class="two"><section class="card tint stuck"><h2>Where people get stuck</h2><ul>${(i.stuck || []).map(s => `<li>${rich(s)}</li>`).join("")}</ul></section>${noteBox(i)}
      <section class="card tint diff"><h2>Compared with the template</h2><p>${rich(i.diff)}</p><p class="from">Template: ${i.fits.map(f => `<a href="${D.href(D.by.get(i.pat))}:${f}">${esc(tplName(i, f).name)}</a>`).join(" + ")}</p></section>${connected(i)}</div>
    ${beside(i)}`)];
  offs.push(wireSolve(el, i), wireNote(el, i)); let pl; player($(".slot", el), i, { veil: true }, p => (pl = p));
  wireHint(el);
  return { off: () => { offs.forEach(f => f()); pl?.destroy(); }, key: e => pl?.press(e) };
}

/* ---------- one original problem ---------- */
const CLOSE = { "two-pointers": ["binary-search", "hash-map"], "sliding-window": ["prefix-sum", "two-pointers"], recursion: ["tree-dfs", "backtracking"], greedy: ["dp-1d", "heap-greedy"] };
export function choices(i) {
  const p = D.by.get(i.pat), pool = [...(p.not || []).map(s => D.ref(s).item?.id), ...D.patterns().filter(o => (o.not || []).some(s => D.ref(s).item === p)).map(o => o.id), ...(CLOSE[p.id] || []), ...shuffle(D.patterns().filter(o => o.family === p.family).map(o => o.id)), ...shuffle(D.patterns().map(o => o.id))];
  return shuffle([p.id, ...shuffle([...new Set(pool)].filter(x => x && x !== p.id).slice(0, 5)).slice(0, 3)]);
}
const example = i => `<div class="ex"><code>${paintCode(i.run)}</code><span>gives</span><code>${paintCode(show(i.out))}</code></div>`;
const tells = i => `<ul class="tells">${i.tell.map(t => { const [a, b] = t.split(" => "); const s = a.replace(/"/g, ""), q = i.story.replace(/`/g, "").toLowerCase().includes(s.replace(/`/g, "").toLowerCase()) ? "q" : "b"; return `<li><${q}>${rich(s)}</${q}><span>${rich(b)}</span></li>`; }).join("")}</ul>`;
function guess(box, i, after) {
  const opts = choices(i);
  box.innerHTML = `<h2>Which pattern?</h2><div class="guess">${opts.map((o, n) => `<button data-p="${o}"><kbd>${n + 1}</kbd>${esc(D.by.get(o).name)}</button>`).join("")}</div>`;
  const pick = b => { if (!b || box.dataset.done) return; box.dataset.done = 1; const ok = b.dataset.p === i.pat, s = store.get(i.id);
    $$("[data-p]", box).forEach(x => { x.disabled = true; if (x.dataset.p === i.pat) x.classList.add("yes"); else if (x === b) x.classList.add("bad"); });
    store.set(i.id, ok ? { ok: (s.ok || 0) + 1 } : { no: (s.no || 0) + 1 }); after(ok); };
  delete box.dataset.done; $(".guess", box).onclick = e => pick(e.target.closest("[data-p]"));
  return e => { if (/^[1-4]$/.test(e.key) && !box.dataset.done) { pick($$("[data-p]", box)[+e.key - 1]); return true; } };
}
/** The pattern is asked once. Until it is answered, neither the path on top nor the list on the left says it. */
export function drill(el, i) {
  const s = store.get(i.id), known = !!(s.ok || s.no || solved(i)); let pl, keys = () => {};
  const frame = shell(el, i, `
    <header class="top2"><div>${known ? crumbs(i) : `<p class="crumbs"><a href="#patterns">Patterns</a>${svg("next", 14)}Original problem</p>`}<h1>${esc(i.name)}</h1></div><div class="solve"></div></header>
    <section class="card glow asked"><div><h2>The question</h2><p>${rich(i.story)}</p></div>${one(i)}</section>
    <section class="which"></section><section class="after"></section>`, !known);
  const offs = [frame, wireSolve(el, i)], w = $(".which", el), a = $(".after", el);
  const rest = () => {
    a.innerHTML = `<div class="two"><section class="card"><h2>What the story tells you</h2>${tells(i)}</section>${hint(i)}</div>
      <div class="slot"></div><div class="two">${noteBox(i)}${connected(i)}</div>${beside(i)}`;
    offs.push(wireNote(el, i)); wireHint(el); player($(".slot", el), i, { mode: "write", veil: true }, p => (pl = p));
  };
  if (known) { w.remove(); rest(); } else keys = guess(w, i, () => { $(".crumbs", el).outerHTML = crumbs(i); frame.tell(); rest(); });
  return { off: () => { offs.forEach(f => f()); pl?.destroy(); }, key: e => keys(e) || pl?.press(e) };
}

/* ---------- spot it: rounds of ten cards ---------- */
const ROUND = 10;
export function spot(el) {
  let cur, keys = () => {}, last = [], round = [];
  el.innerHTML = `<section class="deck"><header><h1>Spot it</h1><p></p><div class="prog"><output></output><i></i></div></header><div class="flash"></div></section>`;
  const box = $(".flash", el), bar = () => { $(".prog output", el).textContent = `${Math.min(ROUND, round.length + 1)} / ${ROUND}`; $(".prog i", el).style.setProperty("--p", round.length / ROUND * 100 + "%"); };
  const say = t => ($("header p", el).textContent = t);
  const deal = () => {
    if (round.length === ROUND) return finish();
    const pool = D.items.filter(i => i.kind === "drill" && !last.includes(i.id)), W = pool.map(i => { const s = store.get(i.id); return 1 + (s.no || 0) * 2 - Math.min(.8, (s.ok || 0) * .4); });
    let r = Math.random() * W.reduce((a, b) => a + b, 0), k = 0; while ((r -= W[k]) > 0 && k < pool.length - 1) k++; cur = pool[k]; last = [cur.id, ...last].slice(0, 40);
    bar(); say("Read the story, name the pattern."); box.innerHTML = `<div><p class="story">${rich(cur.story)}</p>${example(cur)}</div><section class="which"></section>`;
    const w = $(".which", box); keys = guess(w, cur, ok => { round.push([cur, ok]); $(".prog i", el).style.setProperty("--p", round.length / ROUND * 100 + "%"); const d = document.createElement("div"); d.className = "reveal"; d.innerHTML = `${tells(cur)}<p class="point">${rich(cur.catch)}</p><p class="row"><button class="btn main" data-next>${round.length === ROUND ? "See the result" : "Next story"}</button><a class="btn" href="${D.href(cur)}">Solve this one</a></p>`; w.append(d); const b = $("[data-next]", d); b.onclick = deal; b.focus({ preventScroll: true }); d.scrollIntoView({ block: "nearest" }); });
    box.scrollIntoView({ block: "nearest" });
  };
  const finish = () => {
    keys = () => {}; const good = round.filter(r => r[1]).length, miss = round.filter(r => !r[1]).map(r => r[0]), weak = weakest().slice(0, 5); say("Round finished.");
    box.innerHTML = `<p class="num">${good}<small>of ${ROUND} right</small></p><div class="two">${miss.length ? `<section><h2>Look at these again</h2><ul class="conn">${miss.map(i => `<li>${dot(i)}${A(i)}<span>was ${esc(D.by.get(i.pat).name)}</span></li>`).join("")}</ul></section>` : ""}${weak.length ? `<section><h2>Weakest patterns so far</h2><ul class="conn">${weak.map(([p, [a, b]]) => `<li>${dot(D.by.get(p))}${A(D.by.get(p))}<span>${a} of ${a + b}</span></li>`).join("")}</ul></section>` : ""}</div><p class="row"><button class="btn main" data-more>Another round</button></p>`;
    $("[data-more]", box).onclick = () => { round = []; deal(); };
  };
  deal(); return { off() {}, key: e => keys(e) };
}

/* ---------- review ---------- */
export function review(el) {
  let month = day().slice(0, 7), hit = 0;
  const draw = () => {
    const t = day(), S = Object.entries(store.all()).filter(([id, s]) => s.solved && D.by.has(id)), late = store.due(t).filter(id => D.by.has(id)), soon = S.map(([id, s]) => [id, store.nextDue(s)]).filter(([, d]) => d && d > t).sort((a, b) => (a[1] < b[1] ? -1 : 1)).slice(0, 8), kept = S.filter(([, s]) => (s.again || []).length >= 5).length;
    const marks = {}, put = (d, k) => (marks[d] ||= []).push(k); S.forEach(([, s]) => { put(s.solved, "new"); (s.again || []).forEach(d => put(d, "rep")); const n = store.nextDue(s); if (n) put(n < t ? t : n, "due"); });
    const [y, m] = month.split("-").map(Number), first = new Date(y, m - 1, 1), pad = (first.getDay() + 6) % 7, len = new Date(y, m, 0).getDate(), say = { new: "solved", rep: "repeated", due: "due" };
    const cells = [...Array(pad).fill("<div></div>"), ...Array.from({ length: len }, (_, k) => { const d = `${month}-${String(k + 1).padStart(2, "0")}`, x = marks[d] || []; return `<div${d === t ? ` class="today"` : ""}><span>${x.slice(0, 4).map(c => `<i class="${c}"></i>`).join("")}${x.length > 4 ? `<em>${x.length}</em>` : ""}</span><b${x.length ? ` aria-label="${k + 1}: ${["new", "rep", "due"].filter(c => x.includes(c)).map(c => x.filter(z => z === c).length + " " + say[c]).join(", ")}"` : ""}>${k + 1}</b></div>`; })];
    const line = (id, d) => { const i = D.by.get(id), n = (store.get(id).again || []).length; return `<li>${dot(i)}${A(i)}<span>${d <= t ? (daysBetween(d, t) ? `${daysBetween(d, t)} ${daysBetween(d, t) === 1 ? "day" : "days"} late` : "today") : nice(d)}, repeat ${n + 1}/5</span>${d <= t ? `<button class="btn small" data-id="${esc(id)}">Solved it again</button>` : store.get(id).again?.at(-1) === t ? `<button class="link" data-back="${esc(id)}">Undo</button>` : ""}</li>`; }, nx = nextUp();
    el.innerHTML = `<section class="wrap"><header class="head"><h1>${late.length ? `${late.length} to solve again today` : S.length ? "Nothing due today" : "Review"}</h1><p>${S.length ? "Solve it from an empty editor. If it goes wrong, look at the catch, not at the code." : "Mark a problem as solved and it comes back five times."}</p></header>
      <div class="rev"><div>${late.length ? `<ul class="conn big">${late.map(id => line(id, store.nextDue(store.get(id)))).join("")}</ul>` : nx ? `<a class="box lime" href="${D.href(nx)}"><h2>${S.length ? "A good day for a new one" : "Start here"}</h2><p class="next">${esc(nx.name)}</p><p>${esc(D.by.get(nx.pat).name)}</p><span class="go">${svg("out", 18)}</span></a>` : ""}
        ${soon.length ? `<section><h2 class="sec">Coming up</h2><ul class="conn big">${soon.map(([id, d]) => line(id, d)).join("")}</ul></section>` : ""}
        <section class="card memory"><h2>Every repeat lifts it back up, and it fades slower</h2>${curve()}</section></div>
      <div class="cal"><div class="stats"><p>Solved<b>${S.length}</b></p><p>Due<b>${late.length}</b></p><p>Remembered<b>${kept}</b></p></div>
        <div class="page"><div class="cal-h"><button class="ib" data-m="-1" aria-label="Previous month">${svg("prev")}</button><b>${first.toLocaleDateString("en", { month: "long", year: "numeric" })}</b><button class="ib" data-m="1" aria-label="Next month">${svg("next")}</button></div>
        <p class="key"><span><i class="new"></i>solved</span><span><i class="rep"></i>repeated</span><span><i class="due"></i>due</span></p><div class="cal-g">${["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(d => `<span>${d}</span>`).join("")}${cells.join("")}</div></div></div></div>
      <p class="where">${store.status.where === "account" ? "Saved privately to your account." : "Saved in this browser."}</p></section>`;
    $$("[data-m]", el).forEach(b => (b.onclick = () => { month = day(new Date(y, m - 1 + +b.dataset.m, 1)).slice(0, 7); draw(); $(`[data-m="${b.dataset.m}"]`, el).focus({ preventScroll: true }); }));
    $$("[data-id]", el).forEach(b => (b.onclick = () => { if (Date.now() - hit < 500) return; hit = Date.now(); const s = store.get(b.dataset.id); store.set(b.dataset.id, { again: [...(s.again || []), day()] }); }));
    $$("[data-back]", el).forEach(b => (b.onclick = () => store.undo(b.dataset.back)));
  };
  draw(); return store.on(draw);
}
