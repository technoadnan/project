/* Python in the browser (Pyodide). Needed only for your own code or your own input, but fetched quietly ahead of time. */
const CDN = "https://cdn.jsdelivr.net/", HOMES = [CDN + "pyodide/v0.28.3/full/", CDN + "npm/pyodide@0.28.3/", new URL("py/", document.baseURI).href];
const FILES = ["pyodide.asm.wasm", "python_stdlib.zip", "pyodide.asm.js", "pyodide-lock.json"], SIZE = 12245598;   // all of them, unpacked
const QUIET = 15000, START = 25000, WORK = 20000;                                                                          // no byte for this long, or no start: give up on that home
let ready = null, now = "", timer = 0; const ears = new Set();
const tell = t => { now = t; ears.forEach(say => say(t)); };

const late = (ms, p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error("late")), ms); })]).finally(() => clearTimeout(t)); };
const script = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error("script")); }; document.head.append(s); });

/** Pyodide waits forever when one of its files doesn't arrive. So the files are fetched here first; Pyodide then finds them in the browser's cache. */
async function download(home) {
  const stop = new AbortController(); let t, got = 0; const alive = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), QUIET); };
  const one = async f => {
    const r = await fetch(home + f, { signal: stop.signal }); if (!r.ok) throw new Error(f);
    for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) return; alive(); got += value.length; tell(`Loading Python, ${Math.min(99, Math.round(got / SIZE * 100))}%. Only slow the first time.`); }
  };
  alive(); try { await Promise.all(FILES.map(one)); } catch (e) { stop.abort(); throw e; } finally { clearTimeout(t); }
}
/** Starting Python takes seconds of work. In a worker the page stays smooth meanwhile. */
const HERE = new URL("worker.js", import.meta.url).href; let away = true;
async function inWorker(args) {
  const w = new Worker(HERE), open = new Map(); let n = 0;
  w.onmessage = ({ data: [id, r, bad] }) => { const [ok, no] = open.get(id); open.delete(id); bad ? no(new Error(bad)) : ok(r); };
  w.onerror = e => { e.preventDefault(); open.forEach(([, no]) => no(new Error("Python stopped. Reload the page."))); open.clear(); };
  const ask = (fn, a) => new Promise((ok, no) => { open.set(++n, [ok, no]); w.postMessage([n, fn, a]); });
  try { await late(START, ask("open", args)); } catch (e) { w.terminate(); throw e; }
  /* Endless loops are counted and stopped in Python. One line that works forever can't be: then this Python goes, and the next run gets a new one. */
  return (fn, a) => late(WORK, ask(fn, a)).catch(e => { if (e.message !== "late") throw e; w.terminate(); ready = null; now = ""; throw new Error(`Stopped after ${WORK / 1000} seconds. One line does far too much work.`); });
}
async function start(home, tracer) {
  if (away) try { return await inWorker([home, tracer]); } catch { away = false; }                           // not allowed here: start it in the page
  await late(START, script(home + "pyodide.js")); if (!window.openPython) await script(HERE);
  return late(START, window.openPython(home, tracer));
}
async function boot(tracer) {
  try { new WebAssembly.Module(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0)); } catch { throw new Error("This page isn't allowed to run Python in your browser."); }
  for (const home of [HOMES[0], ...HOMES]) try {                                                             // the first one gets a second chance
    await download(home); tell("Starting Python.");
    return await start(home, tracer);
  } catch { /* try the next home */ }
  throw new Error("Python could not be loaded. Check your connection, then press Run again.");
}

/** Resolves to { trace, grade }, both answer later. `say` hears how far the download is, also when it was started earlier. */
export async function python(say = () => {}) {
  ears.add(say); if (ready && now) say(now);
  try {
    return await (ready ||= (async () => {
      tell("Loading Python. Only slow the first time.");
      const r = await fetch("tracer.py"); if (!r.ok) throw new Error("Python could not be loaded. Reload the page.");
      const ask = await boot(await r.text()); tell("");
      return { trace: async (code, call) => ask("trace", [code, call]), grade: async (code, tests, same = null, stop = false) => ask("grade", [code, tests, same, stop]) };
    })().catch(e => { ready = null; now = ""; throw e; }));
  } finally { ears.delete(say); }
}

/** Fetch it before it is needed, unless the connection is slow or paid by the megabyte. */
export function warm(ms = 0) {
  const c = navigator.connection; if (ready || c?.saveData || /2g/.test(c?.effectiveType || "")) return;
  clearTimeout(timer); timer = setTimeout(() => python().catch(() => {}), ms);
}
