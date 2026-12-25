/* Backend Dev Practice: runs Python (Pyodide) in a worker so the page stays smooth and a stuck program can be stopped. */
var py = null;
var opensslLoaded = false;
var HASHLIB_FIXUP = [
  "import sys, importlib",
  "try:",
  "    import _hashlib",
  "except ImportError:",
  "    pass",
  "else:",
  "    if 'hashlib' in sys.modules and not hasattr(sys.modules['hashlib'], 'pbkdf2_hmac'):",
  "        importlib.reload(sys.modules['hashlib'])",
  "        if 'hmac' in sys.modules:",
  "            importlib.reload(sys.modules['hmac'])",
].join("\n");

async function open(args) {
  self.importScripts(args.home + "pyodide.js");
  py = await self.loadPyodide({ indexURL: args.home });
  await py.loadPackage(["pydantic", "httpx", "anyio"].concat(args.wheels.map(function (w) { return args.base + w; })), { messageCallback: function () {} });
  var src = await (await fetch(args.base + "bdcheck.py", { cache: "no-cache" })).text();
  py.FS.writeFile("/home/pyodide/bdcheck.py", src);
  await py.runPythonAsync("import sys, json\nsys.path.insert(0, '/home/pyodide')\nimport bdcheck, fastapi, pydantic, httpx");
  return { python: py.runPython("sys.version.split()[0]"), fastapi: py.runPython("fastapi.__version__"), pydantic: py.runPython("pydantic.VERSION") };
}

async function call(fn, args) {
  // Load sqlite3, hashlib and friends on first use, from what the code imports.
  for (var i = 0; i < args.length; i++) {
    if (typeof args[i] !== "string" || args[i].indexOf("import") === -1) continue;
    try { await py.loadPackagesFromImports(args[i], { messageCallback: function () {} }); } catch (e) { /* a syntax error is reported by the run itself */ }
    // httpx imports hashlib at startup, so the scan above skips it and OpenSSL never arrives:
    // hashlib then lacks pbkdf2_hmac and friends. Load it by hand, then re-run the module.
    if (!opensslLoaded && /\b(hashlib|hmac)\b/.test(args[i])) {
      try { await py.loadPackage(["hashlib"], { messageCallback: function () {} }); opensslLoaded = true; } catch (e) { /* offline: the builtin hashes still work */ }
      py.runPython(HASHLIB_FIXUP);
    }
  }
  if (fn === "prepare") return true;
  py.globals.set("_bd_args", JSON.stringify(args));
  var out = await py.runPythonAsync("bdcheck.as_json(await bdcheck." + fn + "(*json.loads(_bd_args)))");
  return JSON.parse(out);
}

self.onmessage = async function (e) {
  var msg = e.data;
  try {
    var r = msg.fn === "open" ? await open(msg.args) : await call(msg.fn, msg.args);
    self.postMessage({ id: msg.id, r: r });
  } catch (err) {
    self.postMessage({ id: msg.id, err: String((err && err.message) || err).slice(-3000) });
  }
};
