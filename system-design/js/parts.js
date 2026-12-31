/* Pieces that several pages share: links to read, pages of the PDF, and the questions. */
import { $, esc, icon } from "./util.js";
import { S, put, grade, due } from "./store.js";
import { TOPICS } from "./data/topics.js";
import { DECKS } from "./data/common.js";
import { resource } from "./data/resources.js";
import { pageOf } from "./data/book.js";

export const resRow = r => `<li class="res-row"><input type="checkbox" data-read="${r.id}" id="rd-${r.id}" ${S.read[r.id] ? "checked" : ""} aria-label="Read: ${esc(r.name)}"><a href="${r.url}" target="_blank" rel="noopener"><b>${esc(r.name)}</b><span>${esc(r.by)}, about ${r.min} min. ${esc(r.why)}</span></a>${icon("out", 16)}</li>`;
export const pageRow = n => { const p = pageOf(n); return p ? `<li class="res-row">${icon("book", 19)}<a href="#/library/pdf/${p[0]}"><b>${esc(p[2])}</b><span>Your PDF, page ${p[0]}${p[1] > p[0] ? ` to ${p[1]}` : ""}</span></a></li>` : ""; };
export const readList = (ids, pages) => `<ul class="res">${ids.map(i => resRow(resource(i))).join("")}${pages.map(pageRow).join("")}</ul>`;
/** One listener for all “read” boxes of the site. */
document.addEventListener("change", e => { const id = e.target.dataset?.read; if (id) put(s => { if (e.target.checked) s.read[id] = 1; else delete s.read[id]; }); });

/** The questions of the topics and the common ones. t: topic or deck, p: page of the PDF. */
export const CARDS = [...TOPICS, ...DECKS].flatMap(t => t.cards.map(([q, a, p], i) => ({ id: `${t.id}-${i}`, t: t.id, tn: t.name, q, a, p })));
export const dueCards = () => CARDS.filter(c => due(c.id));
export const freshCards = () => CARDS.filter(c => !S.cards[c.id] && S.topics[c.t]);

/** A link to a page of your own copy. In a new tab where leaving would lose your place. */
export const pdfLink = (n, out) => `<p class="soft"><a href="#/library/pdf/${n}" ${out ? 'target="_blank"' : ""}>Your PDF, page ${n}</a></p>`;

/** Goes through cards one by one: say it, look, be honest. */
export function drill(el, list, { done = "" } = {}) {
  let at = 0, open = false, hits = 0; const n = list.length;
  const draw = () => {
    const c = list[at];
    if (!c) { el.innerHTML = `<div class="flash end"><p class="big">${hits} of ${n}</p><p>${hits === n ? "You knew all of them." : `The ${n - hits === 1 ? "one" : n - hits} you missed ${n - hits === 1 ? "comes" : "come"} back tomorrow.`} ${done}</p><button class="btn" data-again>Go through them again</button></div>`; return; }
    el.innerHTML = `<div class="flash"><p class="soft">${at + 1} of ${n}, ${esc(c.tn)}</p><p class="card-text">${esc(c.q)}</p>${open ? `<p class="answer">${esc(c.a)}</p>${c.p ? pdfLink(c.p, true) : ""}<div class="row"><button class="btn main" data-g="1">I knew it</button><button class="btn" data-g="0">Not yet</button></div>` : `<div class="row"><button class="btn main" data-open>Show the answer</button><span class="soft">Say it out loud first.</span></div>`}</div>`;
  };
  el.onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("open" in b.dataset) { open = true; draw(); $("[data-g]", el).focus({ preventScroll: true }); } else if ("again" in b.dataset) { at = hits = 0; open = false; draw(); }
    else { const ok = b.dataset.g === "1"; grade(list[at].id, ok); hits += ok; at++; open = false; draw(); $("button", el).focus({ preventScroll: true }); }
  };
  if (n) draw(); else el.innerHTML = "";
}
export const cardsOf = id => CARDS.filter(c => c.t === id);
