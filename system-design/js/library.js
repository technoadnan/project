/* What to read: the articles, and your own copy of the ByteByteGo PDF. The PDF is kept in this browser and never sent anywhere. */
import { $, $$, esc, icon, toast, clamp, sure } from "./util.js";
import { S, put, file } from "./store.js";
import { RES, RGROUPS } from "./data/resources.js";
import { BOOK, PAGES, pageOf } from "./data/book.js";
import { TOPICS } from "./data/topics.js";
import { resRow } from "./parts.js";

const SIZE = 442; let doc = null, tool = null;
const pdfjs = () => (tool ||= import("../vendor/pdfjs/pdf.min.mjs").then(m => { m.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href; return m; }).catch(e => { tool = null; throw e; }));
/** Opens the file piece by piece. 200 MB never have to be in memory at once. */
async function openPdf(blob) {
  const lib = await pdfjs(), first = new Uint8Array(await blob.slice(0, 65536).arrayBuffer());
  class Reader extends lib.PDFDataRangeTransport { async requestDataRange(a, b) { this.onDataRange(a, new Uint8Array(await blob.slice(a, b).arrayBuffer())); } }
  return lib.getDocument({ range: new Reader(blob.size, first), rangeChunkSize: 262144, disableAutoFetch: true, disableStream: true }).promise;
}
async function take(f) {
  if (!f) return false; if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) { toast("That isn't a PDF"); return false; }
  let d; try { d = await openPdf(f); } catch (e) { console.error(e); toast("This PDF couldn't be opened"); return false; }
  doc = d; let kept = true; try { await navigator.storage?.persist?.(); await file.set("book", f); } catch (e) { console.error(e); kept = false; }
  put(s => { s.book = kept ? { name: f.name, pages: d.numPages } : null; });
  toast(!kept ? "Opened, but there's no room to keep it. Next time you have to choose it again" : d.numPages !== SIZE ? `Opened. It has ${d.numPages} pages and not ${SIZE}, so links may be off` : "Opened. The topics now link to its pages"); return true;
}
const dropZone = () => `<label class="dropz" for="pdf-in">${icon("upload", 26)}<b>Open your ByteByteGo PDF</b><span>“Big Archive: System Design 2025”, ${SIZE} pages. Choose it or drop it here. It stays in this browser and isn't uploaded.</span><input type="file" id="pdf-in" accept="application/pdf,.pdf"></label>`;
function wire(main, done) {
  const z = $(".dropz", main); if (!z) return; const go = async f => { z.classList.add("busy"); if (await take(f)) done(); else z.classList.remove("busy"); };
  $("#pdf-in", main).onchange = e => go(e.target.files[0]); z.ondragover = e => { e.preventDefault(); z.classList.add("over"); }; z.ondragleave = () => z.classList.remove("over"); z.ondrop = e => { e.preventDefault(); z.classList.remove("over"); go(e.dataTransfer.files[0]); };
}

export function library(main) {
  const n = Object.keys(S.read).length;
  main.innerHTML = `<div class="page"><h1>Library</h1><p class="lead">Everything on your list, in the order that helps most. ${n} of ${RES.length} read.</p><div class="cols lib"><div>${RGROUPS.map(g => `<section><h2>${g.name}</h2><ul class="res">${RES.filter(r => r.g === g.id).map(resRow).join("")}</ul></section>`).join("")}</div>
    <aside><section><h2>Your PDF</h2>${S.book ? `<div class="bookc"><b>${esc(S.book.name.replace(/\.pdf$/i, "").replace(/_/g, " "))}</b><p>${S.book.pages} pages, kept in this browser.</p><div class="row"><a class="btn main" href="#/library/pdf/${S.at || 59}">Read it</a><button class="btn" data-out>Remove</button></div></div>` : dropZone()}</section><section><h2>What's in it for system design</h2><p class="soft">${PAGES.length} articles, by subject.</p>${BOOK.map(g => `<details class="bg"><summary>${g.name} <span>${g.list.length}</span></summary><ul class="res">${g.list.map(p => `<li class="res-row pdf"><i>${p[0]}</i><a href="#/library/pdf/${p[0]}"><b>${esc(p[2])}</b></a></li>`).join("")}</ul></details>`).join("")}</section></aside></div></div>`;
  wire(main, () => library(main)); const o = $("[data-out]", main);
  if (o) o.onclick = async () => { if (await sure("Remove the PDF from this browser?", "Your file on the computer stays where it is.", "Remove")) { doc = null; await file.del("book").catch(() => {}); put(s => { s.book = null; }); library(main); } };
}

/** Ends the page that took the place of the one before it, once. */
const leave = main => { const f = main.pdfOff; main.pdfOff = null; f?.(); };
export function reader(main, page) {
  let at = clamp(+page || 1, 1, SIZE), gone = false, job = null, zoom = 1, turn = 0;
  const p = pageOf(at);
  if (!doc && !S.book) { main.innerHTML = `<div class="page narrow"><a class="up" href="#/library">${icon("back", 16)} Library</a><h1>${p ? esc(p[2]) : `Page ${at}`}</h1><p class="lead">This is page ${at} of the ByteByteGo PDF. Open your copy once, and all links like this one go to the right page.</p>${dropZone()}</div>`; wire(main, () => { main.innerHTML = ""; const off = reader(main, at); main.pdfOff = off; }); return () => leave(main); }
  main.innerHTML = `<div class="reader"><aside class="rd-list"><a class="up" href="#/library">${icon("back", 16)} Library</a><input type="search" id="rd-q" placeholder="Find an article" aria-label="Find an article"><div class="rd-items"></div></aside><section class="rd-main"><div class="rd-bar"><button class="btn sq" data-d="-1" aria-label="Page before">${icon("back")}</button><label>Page <input id="rd-n" inputmode="numeric" aria-label="Page"></label><button class="btn sq" data-d="1" aria-label="Next page">${icon("next")}</button><span class="rd-t"></span><span class="spacer"></span><button class="btn sq" data-z="-1" aria-label="Smaller">−</button><button class="btn sq" data-z="1" aria-label="Bigger">+</button></div><div class="rd-page"><p class="soft">Opening your PDF…</p><canvas hidden></canvas></div><p class="rd-topics"></p></section></div>`;
  const items = $(".rd-items", main), cv = $("canvas", main), box = $(".rd-page", main), msg = $("p", box);
  function list() { const q = $("#rd-q", main).value.trim().toLowerCase(); items.innerHTML = BOOK.map(g => { const L = g.list.filter(x => !q || q.split(/\s+/).every(w => x[2].toLowerCase().includes(w))); return L.length ? `<h3>${g.name}</h3>${L.map(x => `<a href="#/library/pdf/${x[0]}" data-p="${x[0]}" class="${x[0] <= at && at <= x[1] ? "on" : ""}"><i>${x[0]}</i>${esc(x[2])}</a>`).join("")}` : ""; }).join("") || `<p class="soft">No article with that name.</p>`; }
  async function draw() {
    const me = ++turn, a = pageOf(at); $("#rd-n", main).value = at; $(".rd-t", main).textContent = a ? a[2] : ""; const T = a ? TOPICS.filter(t => t.book.includes(a[0])) : [];
    $(".rd-topics", main).innerHTML = T.length ? `Goes with ${T.map(t => `<a href="#/topic/${t.id}">${esc(t.name)}</a>`).join(", ")}` : ""; $$("[data-p]", items).forEach(x => x.classList.toggle("on", !!a && +x.dataset.p === a[0]));
    if (!doc) { try { const b = await file.get("book"); if (!b) throw new Error("gone"); doc = await openPdf(b); } catch (e) { console.error(e); if (gone) return; put(s => { s.book = null; }); main.innerHTML = ""; toast("The PDF isn't in this browser any more. Open it again"); main.pdfOff = reader(main, at); return; } }
    if (gone || me !== turn) return; const pg = await doc.getPage(Math.min(at, doc.numPages)); if (gone || me !== turn) return; job?.cancel();
    const w0 = pg.getViewport({ scale: 1 }).width, w = Math.min(box.clientWidth - 2, 900) * zoom, r = Math.min(2, devicePixelRatio || 1), v = pg.getViewport({ scale: (w / w0) * r }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height;
    job = pg.render({ canvasContext: c.getContext("2d"), canvas: c, viewport: v }); try { await job.promise; } catch { return; } if (gone || me !== turn) return;
    cv.width = c.width; cv.height = c.height; cv.style.width = `${w}px`; cv.getContext("2d").drawImage(c, 0, 0); cv.hidden = false; msg.hidden = true; put(s => { s.at = at; });
  }
  const go = n => { at = clamp(n, 1, doc?.numPages || SIZE); history.replaceState(history.state, "", `#/library/pdf/${at}`); box.scrollTop = 0; draw(); };
  $("#rd-q", main).oninput = list; $("#rd-n", main).onchange = e => go(+e.target.value || at);
  main.onclick = e => { const b = e.target.closest("[data-d],[data-z],[data-p]"); if (!b) return; if (b.dataset.p) { e.preventDefault(); go(+b.dataset.p); scrollTo({ top: 0 }); } else if (b.dataset.d) go(at + +b.dataset.d); else { zoom = clamp(zoom + b.dataset.z * .25, .5, 3); draw(); } };
  const keys = e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || $("dialog[open]")) return; if (e.key === "ArrowRight") go(at + 1); if (e.key === "ArrowLeft") go(at - 1); }; addEventListener("keydown", keys);
  let rt = 0; const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => !gone && doc && !cv.hidden && draw(), 200); }); ro.observe(box);
  list(); draw(); $(".on", items)?.scrollIntoView({ block: "center" }); return () => { gone = true; job?.cancel(); ro.disconnect(); removeEventListener("keydown", keys); main.onclick = null; leave(main); };
}
