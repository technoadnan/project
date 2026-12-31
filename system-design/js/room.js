/* The interview: five steps, one clock, a whiteboard, your voice. */
import { $, $$, esc, icon, clock, toast, sure, day } from "./util.js";
import { S, put, file } from "./store.js";
import { mode, onTheme } from "./theme.js";
import { STEPS, LENGTH } from "./data/steps.js";
import { canRecord, record } from "./voice.js";

let kit; export const boardKit = () => (kit ||= (() => {
  window.EXCALIDRAW_ASSET_PATH = new URL("../vendor/excalidraw/", import.meta.url).href;
  if (!$("#board-css")) document.head.append(Object.assign(document.createElement("link"), { id: "board-css", rel: "stylesheet", href: window.EXCALIDRAW_ASSET_PATH + "board.css" }));
  return import("../vendor/excalidraw/board.js");
})().catch(e => { kit = null; throw e; }));

export const budget = (m, i) => STEPS[i][m] * 60;
const total = l => LENGTH[l.m] * 60;
/** Adds the time since the last look to the step you're in. */
function settle(l, now = Date.now()) { if (!l?.since) return; const d = Math.max(0, now - l.since) / 1000; l.used += d; l.per[l.step] += d; l.since = l.beat = now; }

export function begin(p, m, voice) {
  put(s => { s.live = { id: `${p}-${Date.now().toString(36)}`, p, m, used: 0, since: Date.now(), beat: Date.now(), step: 0, per: [0, 0, 0, 0, 0], notes: {}, asked: [], voice: [], mic: voice, day: day() }; });
}
export async function drop(id) { for (const pre of [`voice:${id}:`, `board:${id}`, `pic:${id}`]) for (const k of await file.keys(pre)) await file.del(k); }

export function room(main, P) {
  if (S.live?.p !== P.id) { location.replace(`#/p/${P.id}`); return; }
  put(s => { const l = s.live; if (l.since && Date.now() - l.beat > 60000) { settle(l, l.beat); l.since = null; } });                // the tab was closed for a while: that time doesn't count
  const L = () => S.live, redo = L().m === "redo", id = L().id; let gone = false, mic = null, board = null, draft = 0, scene = null, warned = L().used > total(L()), hush = 0;
  main.innerHTML = `<div class="room"><header class="r-top"><button class="btn sq" data-leave aria-label="Leave. The clock stops and everything is kept" title="Leave. The clock stops and everything is kept">${icon("back")}</button><h1>${esc(P.name)}</h1>
    <nav class="r-steps" aria-label="Steps">${STEPS.map((s, i) => `<button data-s="${i}" style="flex-grow:${s[L().m]}"><span>${s.short}</span><i><b></b></i></button>`).join("")}</nav>
    <button class="btn sq mic" data-mic hidden></button><output class="r-clock" aria-label="Time left"></output><button class="btn sq" data-pause></button><button class="btn main" data-end>Finish</button></header>
    <div class="r-tabs seg" role="group" aria-label="View"><button data-v="notes" aria-pressed="true">Notes</button><button data-v="board" aria-pressed="false">Whiteboard</button></div>
    <div class="r-body" data-v="notes"><aside class="r-side"><details class="r-ask" open><summary>The question</summary><p>${esc(P.prompt)}</p></details><section class="r-step"></section></aside><div class="r-board"><div class="r-load">Loading the whiteboard…</div><div class="r-stop" hidden><p>Paused</p><button class="btn main" data-pause2>Go on</button></div></div></div><p class="r-hush" role="status" hidden></p></div>`;
  const side = $(".r-step", main), stop = $(".r-stop", main), hold = $(".r-board", main);

  function step() {
    const l = L(), s = STEPS[l.step], q = l.asked.filter(a => a[0] === l.step), left = P[s.id].ask.length - q.length;
    side.innerHTML = `<h2>${s.name}</h2><p class="soft">${s.goal}</p>${redo ? "" : `<ul class="hints">${s.hints.map(h => `<li>${h}</li>`).join("")}</ul>`}
      <label for="r-notes">Your notes</label><textarea id="r-notes" spellcheck="false" placeholder="${{ req: "Users can …", ent: "Order, User, …", api: "POST /…", hld: "What each box is for, and what you want to come back to", deep: "Problem, options, what you take, what it costs" }[s.id]}"></textarea>
      <div class="r-qs">${q.map(a => `<p class="bubble">${esc(P[s.id].ask[a[1]][0])}</p>`).join("")}</div>
      <div class="r-act"><button class="btn" data-q ${left ? "" : "disabled"}>${icon("ask", 16)} ${left ? "Ask me something" : "No more questions here"}</button>${l.step < 4 ? `<button class="btn main" data-next>Next: ${STEPS[l.step + 1].short}</button>` : `<button class="btn main" data-end>Finish</button>`}</div>`;
    $("#r-notes", side).value = l.notes[s.id] || "";
    $$("[data-s]", main).forEach((b, i) => (i === l.step ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
  }
  function tick() {
    if (!L()) return; const l = L(), run = l.since ? (Date.now() - l.since) / 1000 : 0, used = l.used + run, left = total(l) - used, c = $(".r-clock", main);
    c.textContent = clock(Math.ceil(left)); c.classList.toggle("late", left < 0);
    $$("[data-s]", main).forEach((b, i) => { const x = l.per[i] + (i === l.step ? run : 0), max = budget(l.m, i); $("b", b).style.width = `${Math.min(100, (x / max) * 100)}%`; b.classList.toggle("late", x > max); b.title = `${STEPS[i].name}: ${clock(x)} of ${max / 60} minutes`; });
    if (left < 0 && !warned) { warned = true; toast("Time is up. An interviewer would stop here."); }
  }
  const go = i => { put(s => { settle(s.live); s.live.step = i; if (s.live.voice.length) s.live.marks = [...(s.live.marks || []), [i, Math.round(s.live.used)]]; }); step(); $(".r-side", main).scrollTop = 0; tick(); };
  function face() { const on = !!L().since; $("[data-pause]", main).innerHTML = icon(on ? "pause" : "play"); $("[data-pause]", main).setAttribute("aria-label", on ? "Pause" : "Go on"); stop.hidden = on; $(".room", main).classList.toggle("paused", !on); }
  const pause = () => { put(s => { const l = s.live; if (l.since) { settle(l); l.since = null; } else l.since = l.beat = Date.now(); }); L().since ? mic?.resume() : mic?.pause(); face(); tick(); };

  /* the microphone */
  const mb = $("[data-mic]", main), micFace = () => { mb.hidden = !canRecord(); mb.innerHTML = `${icon("mic")}<i></i>`; mb.classList.toggle("on", !!mic); mb.setAttribute("aria-label", mic ? "Stop recording" : "Record your voice"); mb.title = mic ? "Recording. Press to stop" : "Record your voice"; };
  async function micOn() {
    const part = L().voice.length;
    try {
      const m = await record(id, part, { level: v => mb.style.setProperty("--v", v), quiet: n => { const h = $(".r-hush", main); if (!h) return; const show = n >= 20 && !!L()?.since; if (show !== !h.hidden) { h.hidden = !show; if (show) h.textContent = ["Keep talking. What are you deciding right now?", "Say it out loud, even if it isn't finished.", "What are the two options? Which one do you like, and why?"][hush++ % 3]; } } });
      if (gone) return m.stop(); mic = m; put(s => { settle(s.live); s.live.voice.push(Math.round(s.live.used)); s.live.mic = true; }); if (!L().since) mic.pause();
    } catch { if (!gone) { put(s => { if (s.live) s.live.mic = false; }); toast("No microphone. You can still do the interview, only without the recording."); } }
    if (!gone) micFace();
  }
  const micOff = async () => { const m = mic; mic = null; $(".r-hush", main).hidden = true; if (!gone) micFace(); await m?.stop(); };

  /* the whiteboard */
  const keep = () => { clearTimeout(draft); draft = 0; return scene ? file.set(`board:${id}`, scene).catch(() => toast("The drawing couldn't be saved. Is the browser's storage full?")) : Promise.resolve(); };
  let unTheme = () => {};
  Promise.all([boardKit(), file.get(`board:${id}`).catch(() => null)]).then(([k, data]) => {
    if (gone) return; const el = document.createElement("div"); el.className = "board"; $(".r-load", main).replaceWith(el); let seen = -1;
    board = k.mount(el, { data, theme: mode(), onChange: s => { const v = s.elements.reduce((n, e) => n + e.version, s.elements.length); if (v === seen) return; const first = seen < 0; seen = v; if (first && !s.elements.length) return; scene = s; clearTimeout(draft); draft = setTimeout(keep, 700); } });
    unTheme = onTheme(() => board.setTheme(mode()));
  }).catch(e => { console.error(e); const x = $(".r-load", main); if (x) x.innerHTML = `The whiteboard couldn't be loaded. <a href="https://excalidraw.com" target="_blank" rel="noopener">Draw on excalidraw.com</a> in the meantime, your notes and the clock work here.`; });

  async function end() {
    const l = L(); if (!(await sure("Finish the interview?", `You used ${clock(l.used + (l.since ? (Date.now() - l.since) / 1000 : 0))} of ${LENGTH[l.m]} minutes. Next you compare it with a good answer.`, "Finish"))) return;
    put(s => settle(s.live)); await micOff(); await keep(); const data = scene || (await file.get(`board:${id}`).catch(() => null)); let text = "";
    if (data?.elements.length) { text = data.elements.filter(e => e.type === "text").map(e => e.text).join("\n"); try { await file.set(`pic:${id}`, await (await boardKit()).toSVG(data)); } catch (e) { console.error(e); } }
    put(s => { const t = s.live; if (t?.id !== id) return; s.tries.push({ id, p: t.p, m: t.m, day: day(), used: Math.round(t.used), per: t.per.map(Math.round), notes: t.notes, asked: t.asked, voice: t.voice, marks: t.marks, board: text, drawn: !!data?.elements.length }); s.live = null; s.days[day()] = (s.days[day()] || 0) + 5; });
    location.hash = `#/p/${P.id}/review`;
  }
  main.onclick = e => {
    const b = e.target.closest("button"); if (!b || !L()) return; const D = b.dataset;
    if ("s" in D) go(+D.s); else if ("next" in D) go(L().step + 1); else if ("end" in D) end(); else if ("pause" in D || "pause2" in D) pause(); else if ("mic" in D) mic ? micOff() : micOn(); else if ("leave" in D) location.hash = `#/p/${P.id}`;
    else if ("q" in D) { const s = L().step, n = L().asked.filter(a => a[0] === s).length; put(x => { x.live.asked.push([s, n]); }); const at = $("#r-notes", side).selectionStart; step(); const t = $("#r-notes", side); t.focus({ preventScroll: true }); t.setSelectionRange(at, at); $(".r-qs", side).lastElementChild?.scrollIntoView({ block: "nearest" }); }
    else if (D.v) { $(".r-body", main).dataset.v = D.v; $$("[data-v]", $(".r-tabs", main)).forEach(x => x.setAttribute("aria-pressed", x === b)); board?.refresh(); }
  };
  side.oninput = e => { if (e.target.id === "r-notes") put(s => { if (s.live) s.live.notes[STEPS[s.live.step].id] = e.target.value; }); };
  const save = () => { if (S.live?.id === id) put(s => settle(s.live)); if (draft) keep(); }, t1 = setInterval(tick, 500), t2 = setInterval(() => { if (S.live?.id === id && S.live.since) put(s => settle(s.live)); }, 5000);
  addEventListener("pagehide", save); step(); face(); micFace(); tick(); if (L().mic && L().since) micOn();
  return () => { gone = true; clearInterval(t1); clearInterval(t2); removeEventListener("pagehide", save); if (S.live?.id === id) put(s => { settle(s.live); s.live.since = null; }); keep(); mic?.stop(); unTheme(); board?.off(); main.onclick = null; };
}
