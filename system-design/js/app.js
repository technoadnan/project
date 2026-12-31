import { $, $$, esc, icon } from "./util.js";
import { onChange } from "./store.js";
import { flip, mode, onTheme } from "./theme.js";
import * as P from "./pages.js";
import { TOPICS, topic } from "./data/topics.js";
import { PROBLEMS, problem } from "./data/problems.js";
import { DECKS, deck } from "./data/common.js";
import { RES } from "./data/resources.js";
import { PAGES } from "./data/book.js";
import { room } from "./room.js";
import { breakdown, review } from "./review.js";
import { library, reader } from "./library.js";
import { dueCards } from "./parts.js";

const main = $("main"); let off = null;
/* Back returns to the place where you were on that page. */
const spots = new Map(); let here = ""; try { history.scrollRestoration = "manual"; } catch { /* the browser's own way */ }
let popped = false; addEventListener("popstate", () => (popped = true));
function route() {
  $$("dialog[open]").forEach(d => d.close()); if (here) spots.set(here, scrollY); off?.(); off = null; main.innerHTML = ""; main.onclick = null;
  const raw = location.hash, [a = "", b, c, d] = raw.replace(/^#\/?/, "").split("/").map(x => { try { return decodeURIComponent(x); } catch { return x; } }), p = a === "p" && problem(b), t = a === "topic" && topic(b);
  let page = a, name = ""; document.body.dataset.page = "";
  if (t) { off = P.topic(main, b); name = t.name; page = "topics"; }
  else if (p) { page = "problems"; name = p.name; if (c === "go") { document.body.dataset.page = "room"; off = room(main, p); } else off = c === "breakdown" ? breakdown(main, p) : c === "review" ? review(main, p, d) : P.problem(main, b); }
  else if (a === "library") { if (b === "pdf") { document.body.dataset.page = "reader"; off = reader(main, c); } else off = library(main); name = "Library"; }
  else if (a === "topics" || a === "problems" || a === "questions") { off = P[a](main, b, c); name = (a === "questions" && deck(b)?.name) || a[0].toUpperCase() + a.slice(1); }
  else { page = "home"; document.body.dataset.page = "home"; off = P.home(main); }
  document.title = `${name ? `${name} · ` : ""}System design practice`; $$("[data-nav]").forEach(x => (x.dataset.nav === page ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current")));
  here = raw; scrollTo({ top: (popped && spots.get(raw)) || 0, behavior: "instant" }); popped = false; if (page !== "home") main.focus({ preventScroll: true }); $("#nav").classList.remove("open"); $("#burger").setAttribute("aria-expanded", "false");
}
addEventListener("hashchange", route);

/* light and dark, the menu, the number of questions */
const face = () => { const t = `Switch to ${mode() === "dark" ? "light" : "dark"} mode`; $("#mode").innerHTML = icon(mode() === "dark" ? "sun" : "moon"); $("#mode").setAttribute("aria-label", t); $("#mode").title = t; }; $("#mode").onclick = flip; onTheme(face); face();
$("#burger").innerHTML = icon("menu"); $("#burger").onclick = () => { const o = $("#nav").classList.toggle("open"); $("#burger").setAttribute("aria-expanded", o); };
const count = () => { const n = dueCards().length, q = $("#due"); q.textContent = n; q.hidden = !n; }; onChange(count); count();

/* ---------- search ---------- */
const plain = x => JSON.stringify(x).replace(/<[^>]*>/g, " ").toLowerCase();
const ALL = [
  ...TOPICS.map(t => ({ n: t.name, w: t.words, t: plain([t.line, t.notes, t.cards]), k: "Topic", h: `#/topic/${t.id}` })), ...PROBLEMS.map(p => ({ n: p.name, w: `${p.hi} ${p.focus} ${p.aka || ""}`, k: "Problem", h: `#/p/${p.id}` })),
  ...DECKS.flatMap(d => [{ n: d.name, w: `${d.line} common questions`, k: "Common questions", h: `#/questions/${d.id}` }, ...d.cards.map(([q, a], i) => ({ n: q, w: "", t: plain(a), k: "Question", h: `#/questions/${d.id}/${i}` }))]),
  ...RES.map(r => ({ n: r.name, w: `${r.by} ${r.why}`, k: r.by, h: r.url, out: true })), ...PAGES.map(p => ({ n: p[2], w: "", k: `PDF, page ${p[0]}`, h: `#/library/pdf/${p[0]}` })),
];
const pal = $("#palette"), box = $("#find"), found = $("#found"); let sel = 0;
function find() {
  const q = box.value.trim().toLowerCase().replace(/^design (an? |the )?(?=.)/, ""), W = q.split(/\s+/); sel = 0;
  const L = ALL.map((x, i) => { const n = x.n.toLowerCase(); if (!q) return i < TOPICS.length + PROBLEMS.length ? [0, x] : null; if (!W.every(w => n.includes(w) || x.w.toLowerCase().includes(w))) return x.t && q.length > 2 && W.every(w => x.t.includes(w)) ? [7, x] : null; return [(n.startsWith(q) ? 0 : n.includes(q) ? 1 : 2) + (i < TOPICS.length + PROBLEMS.length ? 0 : 3), x]; }).filter(Boolean).sort((a, b) => a[0] - b[0]).slice(0, 30);
  found.innerHTML = L.map(([, x], i) => `<li role="option" id="f${i}" aria-selected="${!i}"><a href="${x.h}" ${x.out ? 'target="_blank" rel="noopener"' : ""}><b>${esc(x.n)}</b><span>${esc(x.k)}</span></a></li>`).join("") || `<li class="none">Nothing found.</li>`;
}
const openPal = () => { if (pal.open) return; pal.showModal(); box.value = ""; find(); box.focus(); };
$$("[data-find]").forEach(b => { $("i", b).outerHTML = icon("search"); b.onclick = openPal; }); box.oninput = find; found.onclick = e => { if (e.target.closest("a")) pal.close(); }; pal.onclick = e => { if (e.target === pal) pal.close(); };
box.onkeydown = e => { const L = $$("[role=option]", found); if (e.key === "Escape") { e.preventDefault(); pal.close(); } if (e.key === "Enter") { e.preventDefault(); $("a", L[sel])?.click(); } if ((e.key === "ArrowDown" || e.key === "ArrowUp") && L.length) { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + L.length) % L.length; L.forEach((x, i) => x.setAttribute("aria-selected", i === sel)); L[sel].scrollIntoView({ block: "nearest" }); } };
addEventListener("keydown", e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable || document.body.dataset.page === "room") return; if (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key === "k")) { e.preventDefault(); openPal(); } });
route();
