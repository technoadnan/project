import { $, $$, esc, svg, day } from "./util.js";
import * as D from "./data.js";
import * as store from "./store.js";
import * as P from "./pages.js";
import { FAMILY } from "./graph.js";
import { flip, mode, onTheme } from "./theme.js";

const main = $("main"); let view = null, going = "";
/* Back and forward return to the place where you were on that page. Each entry of the history gets a name; the place is kept under it. */
const spots = new Map(); let here = 0, stay = null; try { history.scrollRestoration = "manual"; } catch { /* the browser's own way */ }
function place() {
  if (here) spots.set(here, scrollY); let was; try { was = history.state?.spot; } catch { /* not allowed here */ }
  here = was || Math.random(); if (!was) try { history.replaceState({ ...history.state, spot: here }, ""); } catch { /* then every page starts at its top */ }
  return was ? spots.get(was) || 0 : 0;
}
function settle(y) {                                                                                        // the player comes in a moment later and moves things
  const t0 = performance.now(), me = (stay = {}), go = () => { if (stay !== me) return; scrollTo({ top: y, behavior: "instant" }); const t = performance.now() - t0; if (t < 250 || (t < 1500 && Math.abs(scrollY - y) > 2)) requestAnimationFrame(go); };
  go();
}
["wheel", "touchstart", "pointerdown", "keydown"].forEach(t => addEventListener(t, () => (stay = null), { passive: true, capture: true }));
const hash = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ""; } };
function route() {
  const h = hash() || "home", [id, part] = h.slice(2).split(":"), item = /^[pqd]-/.test(h) ? D.by.get(id) : null;
  if (h === going) return; going = h; const y = place(); stay = null;
  typeof view === "function" ? view() : view?.off?.(); view = null; main.innerHTML = "";
  const page = item ? item.kind : { map: "map", patterns: "patterns", spot: "spot", review: "review" }[h] || "home";
  document.title = `${item ? item.name : { map: "Map", patterns: "Patterns", spot: "Spot it", review: "Review" }[page] || "DSA"} · Pattern map`; document.body.dataset.page = page; view = P[page](main, item, part) || null;
  $$("[data-nav]").forEach(a => (a.dataset.nav === ({ pattern: "patterns", problem: "patterns", drill: "patterns" }[page] || page) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  if (y) settle(y); else if (!part) scrollTo({ top: 0, behavior: "instant" }); if (page !== "map" && page !== "home") main.focus({ preventScroll: true });
}

/** A link to the page you are on changes nothing in the address: it goes to the top, or to its template. */
addEventListener("click", e => {
  const a = e.target.closest?.('a[href^="#"]'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || decodeURIComponent(a.getAttribute("href").slice(1)) !== going) return;
  const part = going.split(":")[1]; e.preventDefault(); part && view?.open ? view.open(part) : scrollTo({ top: 0 });
});

/* ---------- light and dark ---------- */
const face = () => { const t = `Switch to ${mode() === "dark" ? "light" : "dark"} mode`; $("#mode").setAttribute("aria-label", t); $("#mode").title = t; };
$("#mode").onclick = flip; onTheme(face); face();

/* ---------- search palette ---------- */
const pal = $("#palette"), box = $("#find"), list = $("#found"), tabs = $$("#palette [data-k]"); let sel = 0, only = "";
const TILE = { pattern: "folder", problem: "file", drill: "star" };
function find() {
  const q = box.value.trim().toLowerCase(), W = q.split(/\s+/);
  const r = D.items.filter(i => !only || i.kind === only).map(i => { const n = i.name.toLowerCase(), lc = i.lc?.split(" ")[0]; if (!q) return only || i.kind === "pattern" ? [1, i] : null; if (lc === q) return [100, i]; if (!W.every(w => n.includes(w) || i.id.includes(w))) return null; return [(n.startsWith(q) ? 20 : 0) + (i.kind === "pattern" ? 10 : i.kind === "problem" ? 5 : 0), i]; }).filter(Boolean).sort((a, b) => b[0] - a[0]).slice(0, 40);
  sel = 0; list.scrollTop = 0; tabs.forEach(t => t.setAttribute("aria-pressed", t.dataset.k === only));
  list.innerHTML = r.map(([, i], n) => { const p = D.by.get(i.pat); return `<li role="option" id="f${n}" aria-selected="${!n}"><a href="${D.href(i)}"><i class="tile" style="--c:${FAMILY[p.family].c}">${svg(TILE[i.kind], 17)}</i><b>${esc(i.name)}</b>${i.lc ? `<em>LeetCode ${esc(i.lc.split(" ")[0])}</em>` : ""}<span>${i.kind === "pattern" ? FAMILY[p.family].name : esc(p.name)}</span></a></li>`; }).join("") || `<li class="none">Nothing with that name.</li>`;
}
const openPal = () => { pal.showModal(); box.value = ""; only = ""; find(); box.focus(); };
box.oninput = find; tabs.forEach(t => (t.onclick = () => { only = t.dataset.k; find(); box.focus(); }));
box.onkeydown = e => {
  const L = $$("[role=option]", list); if (e.key === "Enter") { e.preventDefault(); $("a", L[sel] || list)?.click(); }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + L.length) % L.length; L.forEach((x, n) => x.setAttribute("aria-selected", n === sel)); L[sel]?.scrollIntoView({ block: "nearest" }); }
};
list.onclick = e => { if (e.target.closest("a")) pal.close(); };
pal.onclick = e => { if (e.target === pal) pal.close(); };
$$("[data-find]").forEach(b => (b.onclick = openPal));

addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); pal.open ? pal.close() : openPal(); return; }
  if (pal.open || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== "range") return;
  if (e.key === "/") { e.preventDefault(); openPal(); return; }
  if (e.key === " " && e.target.closest?.("button, a")) return;
  if (e.target.type === "range" && e.key.startsWith("Arrow")) return;
  if (view?.key?.(e)) e.preventDefault();
});

/* ---------- start ---------- */
async function start(kept) {
  store.restore(kept);
  try { await D.load(); } catch { main.innerHTML = `<section class="wrap"><p class="oops">The notes didn't load. <button class="btn">Try again</button></p></section>`; $("button", main).onclick = () => start(kept); return; }
  addEventListener("hashchange", route); route(); store.connect();
}
let today = day(); document.addEventListener("visibilitychange", () => { if (!document.hidden && today !== day()) { today = day(); store.tell(); } });          // left open over night
window.claude?.hot?.snapshot?.(() => store.dump());
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
