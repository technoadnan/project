/* After the interview: the breakdown, and your own answer next to what a good one has. */
import { $, $$, esc, icon, clock, copy, day, addDays, nice, when, toast, sure } from "./util.js";
import { S, put, file, triesOf, scoreOf, stateOf, REDO_AFTER, PASS } from "./store.js";
import { STEPS, LENGTH } from "./data/steps.js";
import { flow } from "./flow.js";
import { lab } from "./labs/index.js";
import { sound } from "./voice.js";
import { drop } from "./room.js";
import { readList } from "./parts.js";

const src = P => readList([P.src], P.book);

/* ---------- the breakdown ---------- */
export function breakdown(main, P) {
  const off = [];
  if (!triesOf(P.id).length && !S.peek?.[P.id]) {
    main.innerHTML = `<div class="page narrow"><a class="up" href="#/p/${P.id}">${icon("back", 16)} ${esc(P.name)}</a><h1>Try it yourself first</h1><p class="lead">You learn most from what you missed, and you can only miss something if you haven't seen the answer. 45 minutes, then come back.</p><div class="row"><a class="btn main" href="#/p/${P.id}">To the interview</a><button class="btn" data-peek>Show it anyway</button></div></div>`;
    $("[data-peek]", main).onclick = () => { put(s => { s.peek = { ...s.peek, [P.id]: 1 }; }); off.push(breakdown(main, P)); }; return () => off.forEach(f => f?.());
  }
  const qs = L => (L.length ? `<div class="faq">${L.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div>` : "");
  main.innerHTML = `<div class="page with-toc"><div><a class="up" href="#/p/${P.id}">${icon("back", 16)} ${esc(P.name)}</a><h1>${esc(P.name)}: a good answer</h1><p class="lead">${esc(P.prompt)}</p>${P.differs ? `<p class="note">${esc(P.differs)}</p>` : ""}
    ${STEPS.map((s, i) => `<section class="bd" id="bd-${s.id}"><h2><i>${i + 1}</i> ${s.name}</h2>${s.id === "deep" ? P.deep.dives.map(([t, rows, take]) => `<h3>${esc(t)}</h3><div class="tw"><table class="opts"><thead><tr><th>Option</th><th>For it</th><th>Against it</th></tr></thead><tbody>${rows.map(r => `<tr>${r.map((x, k) => `<td>${k ? esc(x) : `<b>${esc(x)}</b>`}</td>`).join("")}</tr>`).join("")}</tbody></table></div><p class="take"><b>Take:</b> ${esc(take)}</p>`).join("") + `<h3>What a strong answer covers</h3><ul>${P.deep.check.map(([t, x]) => `<li><b>${esc(t)}${/[.?!]$/.test(t) || !x ? "" : "."}</b> ${esc(x)}</li>`).join("")}</ul>` : P[s.id].model}${s.id === "hld" ? `<div class="flow-at"></div>` : ""}${s.id === "deep" && P.lab ? `<h3>${esc(P.lab.title)}</h3><div class="lab"></div>` : ""}<h3>What an interviewer asks here</h3>${qs(P[s.id].ask)}</section>`).join("")}
    <section class="bd" id="bd-read"><h2>Read on</h2>${src(P)}</section></div>
    <nav class="toc" aria-label="On this page">${STEPS.map(s => `<a href="#bd-${s.id}" data-jump>${s.name}</a>`).join("")}<a href="#bd-read" data-jump>Read on</a></nav></div>`;
  off.push(flow($(".flow-at", main), P.hld.flow)); if (P.lab) off.push(lab($(".lab", main), P.lab));
  $$("[data-jump]", main).forEach(a => (a.onclick = e => { e.preventDefault(); $(a.getAttribute("href"), main).scrollIntoView({ behavior: "smooth" }); }));
  return () => off.forEach(f => f?.());
}

/* ---------- comparing ---------- */
const testIt = (k, t) => { try { return new RegExp(k, "i").test(t); } catch { return false; } };
/** What you wrote for one step. The whiteboard counts for all of them, and design and deep dives share their notes. */
const said = (t, s) => [...(s === "hld" || s === "deep" ? ["hld", "deep"] : [s]).map(x => t.notes?.[x]), t.board].filter(Boolean).join("\n");
const key = (s, i) => `${s}${i}`;
export const missed = (P, t) => STEPS.flatMap(s => P[s.id].check.map((c, i) => (t.got?.[key(s.id, i)] === false ? { s, c, k: key(s.id, i) } : null)).filter(Boolean));

function asText(P, t) {
  const L = [`# ${P.name}, ${t.m === "redo" ? "redo" : "first attempt"}, ${Math.round(t.used / 60)} of ${LENGTH[t.m]} minutes`, "", `Question: ${P.prompt}`, ""];
  STEPS.forEach((s, i) => { L.push(`## ${s.name} (${clock(t.per[i])})`, t.notes?.[s.id]?.trim() || "(no notes)", ""); t.asked.filter(a => a[0] === i).forEach(a => L.push(`Interviewer asked: ${P[s.id].ask[a[1]][0]}`, "")); });
  L.push("## Words on the whiteboard", t.board?.trim() || "(nothing)", ""); const m = t.got ? missed(P, t) : []; if (m.length) L.push("## What I think I missed", ...m.map(x => `- ${x.s.name}: ${x.c[0]}`), "");
  L.push("You are a senior engineer who interviews for system design. What was good, what was missing or wrong, and which three things should I work on? Ask me one follow-up question at the end."); return L.join("\n");
}

export function review(main, P, id) {
  const all = triesOf(P.id), t = id ? all.find(x => x.id === id) : all.at(-1); if (!t) { location.replace(`#/p/${P.id}`); return; }
  const got = { ...t.got }, was = {}, before = all[all.indexOf(t) - 1], old = before?.got ? missed(P, before) : [], urls = [];
  STEPS.forEach(s => P[s.id].check.forEach((c, i) => { const k = key(s.id, i); was[k] = testIt(c[2], said(t, s.id)); if (!t.reviewed) got[k] ??= was[k]; }));
  main.innerHTML = `<div class="page"><a class="up" href="#/p/${P.id}">${icon("back", 16)} ${esc(P.name)}</a><div class="head-row"><div><h1>${t.reviewed ? "Your review" : "What did you miss?"}</h1><p class="lead">${t.reviewed ? `${t.m === "redo" ? "Redo" : "First attempt"} on ${nice(t.day)}.` : "Go through the list and tick what you really had. What your notes or your drawing mention is ticked already. Check whether that's true."}</p></div><div class="row"><a class="btn" href="#/p/${P.id}/breakdown">${icon("book", 16)} The good answer</a><button class="btn" data-copy title="Copies your notes with a request for feedback. Paste it into Claude or send it to a friend">${icon("copy", 16)} Copy for feedback</button></div></div>
    <section class="rv-top${t.drawn ? "" : " one"}">${t.drawn ? `<figure class="shot"><div class="pic">Loading your drawing…</div></figure>` : ""}<div class="rv-side"><h2>Your time</h2><p><b class="big">${clock(t.used)}</b> of ${LENGTH[t.m]} minutes</p><div class="times">${STEPS.map((s, i) => { const max = s[t.m] * 60, x = t.per[i]; return `<div title="${s.name}: ${clock(x)}, planned ${s[t.m]} minutes"><span>${s.short}</span><i class="tr"><i class="${x > max * 1.15 ? "late" : ""}" style="width:${Math.min(100, (x / (max * 1.6)) * 100)}%"></i><u style="left:62.5%"></u></i><b>${clock(x)}</b></div>`; }).join("")}</div><p class="fine">The line is the planned time.${t.drawn ? "" : " Nothing was drawn on the whiteboard."}</p><div class="play"></div></div></section>
    ${STEPS.map((s, i) => `<section class="cmp"><h2>${s.name}</h2><div class="cmp-l"><h3>You wrote</h3>${t.notes?.[s.id]?.trim() ? `<p class="mine">${esc(t.notes[s.id].trim())}</p>` : `<p class="soft">No notes in this step.</p>`}${t.asked.filter(a => a[0] === i).map(a => `<details class="asked"><summary>${esc(P[s.id].ask[a[1]][0])}</summary><p>${esc(P[s.id].ask[a[1]][1])}</p></details>`).join("")}</div>
      <ul class="cmp-r">${P[s.id].check.map((c, n) => { const k = key(s.id, n), had = old.some(o => o.k === k); return `<li><input type="checkbox" id="c-${k}" data-c="${k}" ${got[k] ? "checked" : ""}><label for="c-${k}"><b>${esc(c[0])}</b><span>${esc(c[1])}</span>${was[k] && !t.reviewed ? `<em>mentioned</em>` : ""}${had ? `<em class="had">missed last time</em>` : ""}</label></li>`; }).join("")}</ul></section>`).join("")}
    <div class="save"><p aria-live="polite"></p><button class="btn main" data-save>${t.reviewed ? "Save changes" : "Save the review"}</button></div><section class="after"></section></div>`;
  const n = Object.keys(was).length, line = $(".save p", main), count = () => { const h = Object.values(got).filter(Boolean).length; line.innerHTML = `<b>${h} of ${n}</b> covered${old.length ? `, and ${old.filter(o => got[o.k]).length} of the ${old.length} you missed last time` : ""}`; };
  function after() {
    const T = triesOf(P.id).find(x => x.id === t.id), m = missed(P, T), last = T.id === triesOf(P.id).at(-1).id, st = stateOf(P.id); if (!T.reviewed) return;
    $(".after", main).innerHTML = `<h2>${st.k === "done" && last ? "Done. You can explain this one." : last && T.redo ? (T.redo <= day() ? "Time for the redo" : `Do it again ${when(T.redo)}, ${nice(T.redo)}`) : "What you missed"}</h2><p class="lead">${st.k === "done" && last ? `You covered ${Math.round(scoreOf(T) * 100)}% without notes.` : last && T.redo ? `35 minutes, without notes. ${T.redo <= day() ? `<a href="#/p/${P.id}">Start it now</a>` : "Until then, read about what you missed."}` : ""}</p>${m.length ? `<ul class="miss">${m.map(x => `<li><i>${x.s.short}</i><div><b>${esc(x.c[0])}</b><span>${esc(x.c[1])}</span></div></li>`).join("")}</ul>` : "<p>Nothing. Everything was there.</p>"}<h3>Now compare with the original</h3>${src(P)}`;
  }
  main.onchange = e => { const k = e.target.dataset.c; if (k) { got[k] = e.target.checked; count(); } };
  main.onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("copy" in b.dataset) copy(asText(P, { ...t, got: t.reviewed ? got : null }), "Copied. Paste it into Claude, or send it to someone who knows this");
    if ("save" in b.dataset) { put(s => { const T = s.tries.find(x => x.id === t.id); if (!T) return; T.got = { ...got }; if (!T.reviewed) T.reviewed = day(); const v = Object.values(got), pass = v.filter(Boolean).length / v.length >= PASS; T.redo = T.m === "redo" && pass ? null : T.redo || addDays(T.reviewed, REDO_AFTER); }); t.reviewed ??= day(); after(); $(".after", main).scrollIntoView({ behavior: "smooth" }); b.textContent = "Save changes"; }
  };
  count(); after();
  if (t.drawn) file.get(`pic:${t.id}`).then(s => { const f = $(".pic", main); if (!f) return; if (!s) { f.textContent = "The drawing isn't in this browser any more."; return; } const u = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" })); urls.push(u); f.outerHTML = `<a class="pic" href="${u}" target="_blank" title="Open it in full size"><img src="${u}" alt="Your drawing"></a>`; }).catch(() => {});
  if (t.voice?.length) voice($(".play", main), t, urls);
  return () => { urls.forEach(u => URL.revokeObjectURL(u)); main.onclick = main.onchange = null; };
}

/** Your recording, with a button for each step. */
async function voice(el, t, urls) {
  const parts = []; for (let i = 0; i < t.voice.length; i++) { const b = await sound(t.id, i).catch(() => null); if (b) { const u = URL.createObjectURL(b); urls.push(u); parts.push({ u, from: t.voice[i] }); } }
  if (!parts.length || !el.isConnected) return;
  const marks = [[0, 0], ...(t.marks || [])].filter((m, i, a) => a.findIndex(x => x[0] === m[0]) === i);
  el.innerHTML = `<h2>Your voice</h2><p class="soft">Listen to one minute of each step. Would you have understood it?</p>${parts.map((p, i) => `<audio controls preload="metadata" src="${p.u}" data-i="${i}"></audio>`).join("")}<div class="row">${marks.map(([s, at]) => `<button class="btn small" data-at="${at}">${STEPS[s].short}</button>`).join("")}</div>`;
  const A = $$("audio", el); A.forEach(a => a.addEventListener("loadedmetadata", () => { if (a.duration === Infinity) { a.currentTime = 1e7; a.addEventListener("timeupdate", () => (a.currentTime = 0), { once: true }); } }, { once: true }));
  el.onclick = e => { const b = e.target.closest("[data-at]"); if (!b) return; e.stopPropagation(); const at = +b.dataset.at; let i = 0; parts.forEach((p, k) => { if (p.from <= at) i = k; }); A.forEach((a, k) => k !== i && a.pause()); A[i].currentTime = Math.max(0, at - parts[i].from); A[i].play().catch(() => toast("The browser couldn't play this")); };
}
export async function forget(P, id) { if (await sure("Delete this attempt?", "Your notes, the drawing and the recording of it will be gone.", "Delete")) { put(s => { s.tries = s.tries.filter(t => t.id !== id); }); await drop(id).catch(() => {}); return true; } return false; }
