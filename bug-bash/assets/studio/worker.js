/* Runs Python in Pyodide, off the main thread.
 *
 * In:  {id, name, args}            name is a function in projects/_lib/runner.py
 * Out: {type: "ready", python}     once Python is up
 *      {type: "result", id, value} or {type: "result", id, error}, with `dead`
 *                                 if Python has crashed
 *      {type: "fatal", message}    if Python can't start
 *
 * The page terminates and restarts this worker when a run hangs or crashes.
 */
const VERSION = "314.0.8";    // Python 3.14 with sqlite3 built in
const SOURCES = [
  `https://cdn.jsdelivr.net/npm/pyodide@${VERSION}/`,
  `https://cdn.jsdelivr.net/pyodide/v${VERSION}/full/`,
];

let call = null;

async function boot() {
  let failure = null;
  for (const base of SOURCES) {
    try {
      const { loadPyodide } = await import(base + "pyodide.mjs");
      const py = await loadPyodide({ indexURL: base });
      const lib = await (await fetch(new URL("../projects/lib.json", import.meta.url))).json();
      py.FS.mkdirTree("/lib/bugbash");
      for (const [name, text] of Object.entries(lib)) py.FS.writeFile("/lib/bugbash/" + name, text);
      py.runPython(`
import sys
sys.path.append("/lib/bugbash")
import racecheck, runner
racecheck.install()
`);
      call = py.globals.get("runner").call;
      postMessage({ type: "ready", python: py.runPython("import sys; '.'.join(map(str, sys.version_info[:2]))") });
      return;
    } catch (err) {
      failure = err;
    }
  }
  postMessage({ type: "fatal", message: String((failure && failure.message) || failure) });
}

const booting = boot();

onmessage = async ({ data: { id, name, args } }) => {
  await booting;
  if (!call) return;
  try {
    postMessage({ type: "result", id, value: JSON.parse(call(name, JSON.stringify(args))) });
  } catch (err) {
    postMessage({ type: "result", id, error: String((err && err.message) || err), dead: !!(err && err.pyodide_fatal_error) });
  }
};
