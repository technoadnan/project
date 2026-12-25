/* Python in the browser (Pyodide). Loaded only when you run your own code or your own input. */
const HOMES = ["https://cdn.jsdelivr.net/pyodide/v0.28.3/full/", "https://cdn.jsdelivr.net/npm/pyodide@0.28.3/"];
let ready = null;

const script = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
async function boot() {
  for (const home of HOMES) try { await script(home + "pyodide.js"); return await window.loadPyodide({ indexURL: home }); } catch { /* try the next home */ }
  throw new Error("Python could not be loaded. Check your connection and try again.");
}

export function python(say = () => {}) {
  return ready ||= (async () => {
    say("Loading Python. Only slow the first time.");
    const py = await boot();
    say("Almost there.");
    const src = await (await fetch("tracer.py")).text();
    py.FS.writeFile("tracer.py", src);
    py.runPython("import sys, json\nsys.path.insert(0, '.')\nimport tracer");
    const ask = (fn, args) => { py.globals.set("_args", JSON.stringify(args)); return JSON.parse(py.runPython(`json.dumps(tracer.${fn}(*json.loads(_args)))`)); };
    return { trace: (code, call) => ask("trace", [code, call]), grade: (code, tests, same = null) => ask("grade", [code, tests, same]) };
  })().catch(e => { ready = null; throw e; });
}
