import { $, $$, esc, icon, many, clock, nice, when, day, addDays, toast, sure } from "./util.js";
import { S, put, onChange, triesOf, stateOf, scoreOf, mark } from "./store.js";
import { GROUPS, TOPICS, topic as topicOf } from "./data/topics.js";
import { PROBLEMS, problem as problemOf } from "./data/problems.js";
import { DECKS, deck as deckOf } from "./data/common.js";
import { STEPS, LENGTH } from "./data/steps.js";
import { RES } from "./data/resources.js";
import { flow } from "./flow.js";
import { lab } from "./labs/index.js";
import { readList, CARDS, dueCards, freshCards, cardsOf, drill, pdfLink } from "./parts.js";
import { begin, drop } from "./room.js";
import { forget } from "./review.js";
import { canRecord } from "./voice.js";

/* The whole plan in the order to do it: the basics, then for each problem what it needs and the problem itself. */
export const PLAN = [
  { t: ["web", "http", "servers", "sql", "lookup", "caching", "copies", "live", "numbers", "login", "blocks"] },
  { p: "rate-limiter", t: ["delivery", "concepts", "tech", "redis", "races", "ratelimit"] }, { p: "top-articles", t: ["partition", "queues"] },
  { p: "fedex", t: ["primary", "foreign", "composite", "mongodb"] }, { p: "robinhood", t: ["contention", "starvation"] }, { p: "google-docs", t: ["leader", "splitbrain"] },
];
const LEVELS = [["Easy", "Good to start with. The URL shortener is the one beginners get most."], ["Medium", "The classics. Most of them are about one hard idea."], ["Hard", "Several hard ideas at once. Take them when the others feel easy."]], MORE = PROBLEMS.filter(p => p.level);
/** The one thing to do now. */
export function nextUp() {
  const live = S.live && problemOf(S.live.p); if (live) return { kind: "Go on", name: live.name, sub: `${clock(LENGTH[S.live.m] * 60 - S.live.used)} left in ${STEPS[S.live.step].name}`, href: `#/p/${live.id}/go` };
  const st = PROBLEMS.map(p => [p, stateOf(p.id)]), r = st.find(x => x[1].k === "review"); if (r) return { kind: "Review", name: r[0].name, sub: "Find out what you missed, while you still remember it", href: `#/p/${r[0].id}/review` };
  const d = st.find(x => x[1].k === "redo"); if (d) return { kind: "Do it again", name: d[0].name, sub: "35 minutes, without notes", href: `#/p/${d[0].id}` };
  for (const x of PLAN) { const t = x.t.find(i => !S.topics[i]); if (!x.p) { if (t && !S.knows && PLAN.some(y => y.p && stateOf(y.p).k === "new")) return { kind: "Learn", name: topicOf(t).name, sub: `The basics, ${x.t.indexOf(t) + 1} of ${x.t.length}`, href: `#/topic/${t}` }; continue; } if (t && stateOf(x.p).k === "new") return { kind: "Learn", name: topicOf(t).name, sub: `You need it for ${problemOf(x.p).name}`, href: `#/topic/${t}` }; if (stateOf(x.p).k === "new") return { kind: "Interview", name: problemOf(x.p).name, sub: "45 minutes, thinking aloud", href: `#/p/${x.p}` }; }
  const n = dueCards().length; if (n) return { kind: "Questions", name: many(n, "question"), sub: "Due today", href: "#/questions" };
  const m = st.find(x => x[1].k === "new"); if (m) return { kind: "Interview", name: m[0].name, sub: `${m[0].level}. Also asked as ${m[0].aka}`, href: `#/p/${m[0].id}` };
  const w = st.filter(x => x[1].k === "wait").sort((a, b) => (a[1].t.redo < b[1].t.redo ? -1 : 1))[0]; return w ? { kind: "Do it again", name: w[0].name, sub: `${when(w[1].t.redo)}, ${nice(w[1].t.redo)}`, href: `#/p/${w[0].id}` } : { kind: "Finished", name: "All problems", sub: "Take any problem again to stay in shape", href: "#/problems" };
}
const STATE = { new: () => "Not tried yet", live: () => "Running", review: () => "Waiting for your review", wait: t => `Again ${when(t.redo)}`, redo: () => "Do it again now", done: t => `Done, ${Math.round(scoreOf(t) * 100)}%` };
const badge = p => { const s = stateOf(p); return `<span class="state s-${s.k}">${s.k === "done" ? icon("check", 14) : ""}${STATE[s.k](s.t)}</span>`; };
/** First attempt, review, redo: how far you are. */
const rail = p => { const s = stateOf(p).k, n = { new: 0, live: 0, review: 1, wait: 2, redo: 2, done: 3 }[s]; return `<ol class="rail" aria-label="Progress">${["45 min", "Review", "35 min redo"].map((x, i) => `<li class="${i < n ? "on" : i === n && s !== "new" ? "now" : ""}">${x}</li>`).join("")}</ol>`; };

const chip = i => `<a href="#/topic/${i}" class="${S.topics[i] ? "done" : ""}">${S.topics[i] ? icon("check", 14) : ""}${esc(topicOf(i).name)}</a>`;
/** The basics: a stage without a problem. Who knows them already can leave them out. */
const first = T => { const n = T.filter(i => S.topics[i]).length; return `<article class="stage st-first"><span class="no">${icon("book", 24)}</span><div class="st-t"><h3>The basics</h3><p>${S.knows ? "You said that you know these. They're still here if you need one." : `${T.length} short lessons from zero. No knowledge needed, and each one has something to try.`}</p></div><span class="state ${n === T.length ? "s-done" : "s-new"}">${n} of ${T.length} learned</span><div class="st-topics">${T.map(chip).join("")}${n < T.length ? `<button class="link" data-knows>${S.knows ? "Put them back into my plan" : "I know these already"}</button>` : ""}</div></article>`; };
/** The words on the big button. */
const verb = N => ({ Learn: Object.keys(S.topics).length ? "Next lesson" : "Start the first lesson", Questions: `Answer ${N.name}`, Finished: "Do one again" }[N.kind] || `${N.kind}: ${N.name}`);

export function home(main) {
  const off = [], N = nextUp(), week = Array.from({ length: 7 }, (_, i) => { const m = (new Date().getDay() + 6) % 7; return addDays(day(), i - m); }), solved = PROBLEMS.filter(p => stateOf(p.id).k === "done").length, tried = PROBLEMS.filter(p => triesOf(p.id).length).length, known = TOPICS.filter(t => S.topics[t.id]).length, due = dueCards().length;
  main.innerHTML = `<div class="hero"><div class="hero-l"><h1>45 minutes, five steps, out loud.</h1><p class="lead">Practice system design the way the interview goes: a question, a whiteboard, a clock and your voice. Then see what you missed, and do it again three days later.</p><div class="row"><a class="btn main big" href="${N.href}">${esc(verb(N))}</a>${N.kind === "Finished" ? "" : `<a class="btn big" href="#/problems">All problems</a>`}</div></div>
      <div class="hero-r"><div class="win"><div class="win-top"><span class="dots3"><i></i><i></i><i></i></span><b>Rate limiter</b><span class="mini">${STEPS.map((s, i) => `<i class="${i < 3 ? "full" : i === 3 ? "half" : ""}" style="flex:${s.first}" title="${s.name}"></i>`).join("")}</span><output>21:40</output></div><div class="hero-flow"></div></div></div></div>
    <div class="bento"><a class="card lime" href="${N.href}"><h2>${{ Finished: "Finished", Learn: "Next lesson", Interview: "Next interview", "Go on": "Still running", "Do it again": "Time for the redo", Review: "Next: the review" }[N.kind] || "Next: questions"}</h2><span class="go">${icon("go")}</span><p class="big">${esc(N.name)}</p><p>${esc(N.sub)}</p></a>
      <section class="card glow"><h2>Problems</h2><p class="num">${solved} <small>of ${PROBLEMS.length} done${tried > solved ? `, ${tried - solved} on the way` : ""}</small></p><div class="week" role="img" aria-label="Days with practice this week">${week.map((d, i) => `<span class="${S.days[d] ? "on" : ""}${d === day() ? " today" : ""}"><i></i>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]}</span>`).join("")}</div></section>
      <a class="card" href="#/questions"><h2>Questions due</h2><span class="go">${icon("go")}</span><p class="num">${due}</p><p>${due ? "Answer them out loud." : Object.keys(S.cards).length ? "Nothing today." : "They come after your first topic."}</p></a>
      <a class="card" href="#/topics"><h2>Topics</h2><span class="go">${icon("go")}</span><p class="num">${known} <small>of ${TOPICS.length}</small></p><p>Each one has something to try.</p></a></div>
    <section class="plan"><h2>The plan</h2><p class="lead">The basics first, then five problems. Under each one you see what to learn before it.</p>${PLAN.map(x => { if (!x.p) return first(x.t); const p = problemOf(x.p); return `<article class="stage"><span class="no">${p.n}</span><div class="st-t"><h3><a href="#/p/${p.id}">${esc(p.name)}</a></h3><p>${esc(p.focus)}</p></div>${rail(p.id)}${badge(p.id)}<div class="st-topics"><span>Learn first</span>${x.t.map(chip).join("")}</div></article>`; }).join("")}<a class="btn more" href="#/problems">${MORE.length} more problems, from easy to hard ${icon("next", 16)}</a></section>
    <a class="strip" href="#/library">${icon("book", 22)}<div><h2>Library</h2><p>${Object.keys(S.read).length} of ${RES.length} articles read. ${S.book ? "Your ByteByteGo PDF is open and linked from the topics." : "Open your ByteByteGo PDF here, and the topics link to the right pages."}</p></div><span class="go">${icon("go")}</span></a>`;
  const k = $("[data-knows]", main); if (k) k.onclick = () => { off.forEach(f => f()); off.length = 0; put(s => { s.knows = !s.knows; }); home(main); $("[data-knows]", main)?.focus({ preventScroll: true }); };
  off.push(flow($(".hero-flow", main), PROBLEMS[0].hld.flow, { auto: true })); return () => off.forEach(f => f());
}

export function topics(main) {
  main.innerHTML = `<div class="page"><h1>Topics</h1><p class="lead">Short notes, and something to try in each one. If you start from zero, begin at the top.</p>${GROUPS.map(g => `<section class="tg"><h2>${g.name}</h2><div class="tiles">${TOPICS.filter(t => t.g === g.id).map(t => `<a class="card" href="#/topic/${t.id}"><h3>${esc(t.name)}${S.topics[t.id] ? `<span class="ok-t" title="Learned">${icon("check", 16)}</span>` : ""}</h3><p>${esc(t.line)}</p><span class="do">${esc(t.lab.title)}</span></a>`).join("")}</div></section>`).join("")}</div>`;
}

const chips = L => L.map(p => `<a href="#/p/${p.id}">${esc(p.name)}</a>`).join("");
const card = l => `<section class="lab-card"><h2>${esc(l.title)}</h2><div class="lab"></div></section>`;
export function topic(main, id) {
  const t = topicOf(id), order = PLAN.flatMap(x => (x.p ? [...x.t, x.p] : x.t)), nx = order[order.indexOf(id) + 1], np = nx && (topicOf(nx) || problemOf(nx)), used = PROBLEMS.filter(p => p.topics.includes(id));
  main.innerHTML = `<div class="page topic"><a class="up" href="#/topics">${icon("back", 16)} Topics</a><h1>${esc(t.name)}</h1><p class="lead">${esc(t.line)}</p>
    ${t.notesFirst ? "" : card(t.lab)}
    <div class="cols"><section class="notes">${t.notes.replaceAll("<table>", '<div class="tw"><table>').replaceAll("</table>", "</table></div>")}</section><aside><section class="say"><h2>Say it in the interview</h2><p>“${esc(t.say)}”</p></section>${used.length ? `<section><h2>You need it for</h2><p class="chipsl">${chips(used.slice(0, 6))}</p>${used.length > 6 ? `<details class="rest"><summary>${used.length - 6} more</summary><p class="chipsl">${chips(used.slice(6))}</p></details>` : ""}</section>` : ""}<section><h2>Read</h2>${readList(t.read, t.book)}</section></aside></div>
    ${t.notesFirst ? card(t.lab) : ""}${t.more ? card(t.more) : ""}<section class="qa"><h2>Check yourself</h2><div class="drill-at"></div></section>
    <div class="foot-nav"><button class="btn ${S.topics[id] ? "" : "main"}" data-done aria-pressed="${!!S.topics[id]}"></button>${np ? `<a class="btn" href="#/${topicOf(nx) ? "topic" : "p"}/${nx}">Next: ${esc(np.name)} ${icon("next", 16)}</a>` : ""}</div></div>`;
  const b = $("[data-done]", main), face = () => { const on = !!S.topics[id]; b.innerHTML = on ? `${icon("check", 16)} Learned` : "I understand this now"; b.classList.toggle("main", !on); b.setAttribute("aria-pressed", on); }; face();
  b.onclick = () => { put(s => { if (s.topics[id]) delete s.topics[id]; else s.topics[id] = day(); }); if (S.topics[id]) { mark(); toast(`Its ${cardsOf(id).length} questions are now part of your review`); } face(); };
  drill($(".drill-at", main), cardsOf(id)); const offs = $$(".lab", main).map((el, i) => lab(el, i ? t.more : t.lab)); return () => offs.forEach(f => f());
}

export function problems(main) {
  main.innerHTML = `<div class="page"><h1>Problems</h1><p class="lead">From easy to hard. For each: 45 minutes on your own, the review, and three days later 35 minutes without notes.</p><div class="row to-lv"><button class="btn main" data-any>Surprise me</button>${LEVELS.map(([l]) => `<button class="btn" data-to="${l}">${l}</button>`).join("")}</div>
    <section class="tg"><h2>Your plan</h2><div class="plist">${PROBLEMS.filter(p => !p.level).map(p => `<a class="st-p" href="#/p/${p.id}"><span class="no">${p.n}</span><div><h3>${esc(p.name)}</h3><p>${esc(p.focus)}</p></div>${rail(p.id)}${badge(p.id)}</a>`).join("")}</div></section>
    ${LEVELS.map(([l, line]) => `<section class="tg" id="lv-${l}"><h2>${l}</h2><p class="soft">${line}</p><div class="tiles">${MORE.filter(p => p.level === l).map(p => `<a class="card" href="#/p/${p.id}"><h3>${esc(p.name)}</h3><div><p>${esc(p.focus)}</p><p class="aka">Also asked as: ${esc(p.aka)}</p></div>${stateOf(p.id).k === "new" ? "" : badge(p.id)}</a>`).join("")}</div></section>`).join("")}</div>`;
  $$("[data-to]", main).forEach(b => (b.onclick = () => $(`#lv-${b.dataset.to}`, main).scrollIntoView({ behavior: "smooth" })));
  $("[data-any]", main).onclick = () => { const L = PROBLEMS.filter(p => stateOf(p.id).k === "new"), A = L.length ? L : PROBLEMS; location.hash = `#/p/${A[Math.floor(Math.random() * A.length)].id}`; };
}

export function problem(main, id) {
  const P = problemOf(id), st = stateOf(id), T = triesOf(id), other = S.live && S.live.p !== id ? problemOf(S.live.p) : null, m = T.length && T[0].reviewed ? "redo" : "first", need = P.topics.filter(t => !S.topics[t]), early = st.k === "wait";
  const head = { new: "Your first attempt", live: "It's still running", review: "First the review", wait: `The redo is ${when(st.t?.redo || day())}`, redo: "Time for the redo", done: "You've got this one" }[st.k];
  const text = { new: "You get the question when the clock starts. Read it aloud, then go through the five steps. Talk all the time, as if somebody were listening.", live: `${clock(LENGTH[S.live?.m || "first"] * 60 - (S.live?.used || 0))} left. The clock stopped when you left.`, review: "Compare your answer with a good one while you still remember what you were thinking.", wait: `${st.t?.redo ? nice(st.t.redo) : ""}. A few days in between show what really stayed. You can do it earlier, but it counts for less.`, redo: "35 minutes. No hints, no notes from last time.", done: `${Math.round(scoreOf(st.t || {}) * 100)}% without notes. Do it again whenever you like.` }[st.k];
  main.innerHTML = `<div class="page"><a class="up" href="#/problems">${icon("back", 16)} Problems</a><h1>${esc(P.name)}</h1><p class="lead">${esc(P.focus)}</p>${P.aka ? `<p class="soft">${P.level}. Also asked as: ${esc(P.aka)}</p>` : ""}
    <div class="cols p-cols"><section class="start card lime"><h2>${head}</h2><p>${text}</p>${st.k === "live" ? `<div class="row"><a class="btn dark" href="#/p/${id}/go">Go on</a><button class="btn clear" data-drop>Throw it away</button></div>` : st.k === "review" ? `<div class="row"><a class="btn dark" href="#/p/${id}/review">Start the review</a></div>` : `<div class="times5">${STEPS.map(s => `<span style="flex:${s[m]}"><b>${s[m]}</b>${s.short}</span>`).join("")}</div>${canRecord() ? `<label class="tick"><input type="checkbox" id="p-mic" ${S.mic === false ? "" : "checked"}> Record my voice. It stays in this browser</label>` : ""}<div class="row"><button class="btn dark" data-go>${early ? "Start early" : `Start the ${LENGTH[m]} minutes`}</button></div>`}${other ? `<p>Your interview “${esc(other.name)}” is still open. <a href="#/p/${other.id}">Finish it or throw it away</a> first.</p>` : ""}</section>
      <aside>${need.length && st.k === "new" ? `<section><h2>Look at these first</h2><p class="chipsl">${need.map(t => `<a href="#/topic/${t}">${esc(topicOf(t).name)}</a>`).join("")}</p></section>` : ""}<section><h2>Afterwards</h2><p><a href="#/p/${id}/breakdown">The good answer</a>, step by step, with ${P.lab ? "a drawing that moves and something to try" : "a drawing that moves"}.</p>${readList([P.src], [])}</section></aside></div>
    ${T.length ? `<section><h2>Your attempts</h2><div class="tw"><table class="tries"><thead><tr><th>Attempt</th><th>Time</th><th>Covered</th><th></th></tr></thead><tbody>${[...T].reverse().map(t => `<tr><td><b>${t.m === "redo" ? "Redo" : "First attempt"}</b><span>${nice(t.day)}</span></td><td>${clock(t.used)}</td><td>${t.reviewed ? `<span class="meter"><i style="width:${scoreOf(t) * 100}%"></i></span> ${Math.round(scoreOf(t) * 100)}%` : "not reviewed"}</td><td><div class="acts"><a class="btn small" href="#/p/${id}/review/${t.id}">${t.reviewed ? "Look at it" : "Review"}</a><button class="btn small sq" data-del="${t.id}" aria-label="Delete">${icon("trash", 16)}</button></div></td></tr>`).join("")}</tbody></table></div></section>` : ""}</div>`;
  main.onclick = async e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("go" in b.dataset) { if (S.live) return toast(`“${problemOf(S.live.p).name}” is still open`); const mic = $("#p-mic", main)?.checked || false; if ($("#p-mic", main)) put(s => { s.mic = mic; }); begin(id, m, mic); location.hash = `#/p/${id}/go`; }
    if ("drop" in b.dataset && (await sure("Throw this interview away?", "The notes, the drawing and the recording will be gone.", "Throw away"))) { const x = S.live?.id; put(s => { s.live = null; }); if (x) await drop(x).catch(() => {}); problem(main, id); }
    if (b.dataset.del && (await forget(P, b.dataset.del))) problem(main, id);
  };
  return () => { main.onclick = null; };
}

const knowRow = (t, href) => { const C = cardsOf(t.id), k = C.filter(c => S.cards[c.id]?.ok).length; return `<a href="${href}"><span>${esc(t.name)}</span><span class="meter"><i style="width:${(k / C.length) * 100}%"></i></span><b>${k} of ${C.length}</b></a>`; };
const mix = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
/** One set of common questions: go through it, or read it. */
function deckPage(main, D, open) {
  const C = cardsOf(D.id); main.innerHTML = `<div class="page"><a class="up" href="#/questions">${icon("back", 16)} Questions</a><h1>${esc(D.name)}</h1><p class="lead">${esc(D.line)} Say each answer out loud before you look. What you miss comes back tomorrow.</p><div class="cols"><div><div class="drill-at"></div><section class="bd"><h2>All ${C.length} to read</h2><div class="faq">${C.map((c, i) => `<details ${+open === i ? "open" : ""}><summary>${esc(c.q)}</summary><p>${esc(c.a)}</p>${c.p ? pdfLink(c.p) : ""}</details>`).join("")}</div></section></div><aside><section class="know"><h2>Other questions</h2>${DECKS.filter(d => d !== D).map(d => knowRow(d, `#/questions/${d.id}`)).join("")}</section></aside></div></div>`;
  drill($(".drill-at", main), C); if (open !== undefined) setTimeout(() => $("details[open]", main)?.scrollIntoView({ block: "center" }));
}
export function questions(main, id, open) {
  const D = deckOf(id); if (D) return deckPage(main, D, open);
  const due = dueCards(), fresh = freshCards().slice(0, 10), start = [...due, ...fresh], left = CARDS.length - Object.keys(S.cards).length;
  main.innerHTML = `<div class="page"><h1>Questions</h1><p class="lead">${start.length ? `${due.length ? `${due.length} due` : "None due"}${fresh.length ? `, ${fresh.length} new from topics you've learned` : ""}. What you know comes back later and later, what you miss comes back tomorrow.` : left === CARDS.length ? "Finish a topic, and its questions come back here on the right day. Or take ten at random now." : "Nothing is due today. Take ten at random if you like."}</p><div class="cols"><div><div class="q-now"><div class="drill-at"></div><div class="card pickers"><h2>${start.length ? "Or pick some yourself" : "Practice anyway"}</h2><div class="row"><button class="btn" data-mix>Ten at random</button><select id="q-topic" aria-label="Questions of one topic"><option value="">Questions of one topic</option>${[["Topics", TOPICS], ["Common questions", DECKS]].map(([n, L]) => `<optgroup label="${n}">${L.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</optgroup>`).join("")}</select></div></div></div>
    <section class="tg"><h2>Common questions</h2><p class="soft">Short ones that come up in many interviews, before or between the big problem.</p><div class="tiles decks"></div></section></div>
    <aside><section class="know"><h2>How well you know each topic</h2><div></div></section></aside></div></div>`;
  const know = () => { $(".know div", main).innerHTML = TOPICS.map(t => knowRow(t, `#/topic/${t.id}`)).join(""); $(".decks", main).innerHTML = DECKS.map(d => { const C = cardsOf(d.id), k = C.filter(c => S.cards[c.id]?.ok).length; return `<a class="card" href="#/questions/${d.id}"><h3>${esc(d.name)}</h3><p>${esc(d.line)}</p><span class="do">${k ? `${k} of ${C.length} known` : many(C.length, "question")}</span></a>`; }).join(""); }; know();
  const at = $(".drill-at", main); drill(at, start);
  $("[data-mix]", main).onclick = () => { $("#q-topic", main).value = ""; drill(at, mix(CARDS).slice(0, 10)); }; $("#q-topic", main).onchange = e => e.target.value && drill(at, cardsOf(e.target.value));
  return onChange(know);
}
