/* Starts Python and answers its calls. Runs as a worker, away from the page; python.js also loads it as a plain script where workers aren't allowed. */
self.openPython = async (home, tracer) => {
  const py = await self.loadPyodide({ indexURL: home });
  py.FS.writeFile("tracer.py", tracer); py.runPython("import sys, json\nsys.path.insert(0, '.')\nimport tracer");
  return (fn, args) => { py.globals.set("_args", JSON.stringify(args)); return JSON.parse(py.runPython(`json.dumps(tracer.${fn}(*json.loads(_args)))`)); };
};
if (self.importScripts) {
  let ask;
  self.onmessage = async ({ data: [id, fn, args] }) => {
    try {
      if (fn !== "open") return self.postMessage([id, ask(fn, args)]);
      self.importScripts(args[0] + "pyodide.js"); ask = await self.openPython(...args); self.postMessage([id]);
    } catch (e) { self.postMessage([id, null, e.message || "Python stopped."]); }
  };
}
