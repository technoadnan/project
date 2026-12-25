/* Backend Dev — Practice: the exercise hub and the workspace (editor, Python in a worker, checks, console and a request panel). */
(function () {
  "use strict";
  const BD = window.BD, CM = window.CM, doc = document;
  const LIST = window.BD_PRACTICE || [], DATA = window.BD_PRACTICE_DATA || {};
  const LESSONS = window.BD_LESSONS || [], PHASES = window.BD_PHASES || [];
  const X = BD.practice, ico = BD.ico, esc = BD.esc, load = BD.load, save = BD.save;
  const host = doc.getElementById("px");
  if (!host || !X) return;

  const $ = (s, c) => (c || doc).querySelector(s);
  const $$ = (s, c) => Array.from((c || doc).querySelectorAll(s));
  const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
  const LEVEL = { easy: "Easy", medium: "Medium", hard: "Hard" };
  const KIND = { api: "FastAPI", py: "Python" };
  const lessonOf = (e) => LESSONS.find((l) => l.id === e.lesson);
  const lno = (e) => (lessonOf(e) || { no: e.lesson }).no;
  const icon = (name, size) => ico(name).replace("<svg", '<svg width="' + (size || 16) + '" height="' + (size || 16) + '"');
  const ui = Object.assign({ filter: "all", level: "all", kind: "all", split: 58, focus: false }, load("bd-px-ui", {}));
  const saveUi = () => save("bd-px-ui", ui);
  const codes = () => load("bd-px-code", {});
  const timeNow = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  /* =================================================================== Python engine */
  const Engine = (() => {
    const HOME = window.BD_PYODIDE_HOME || "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/";
    const BASE = new URL("assets/py/", location.href).href;
    const WHEELS = ["starlette-0.50.0-py3-none-any.whl", "fastapi-0.128.0-py3-none-any.whl", "annotated_doc-0.0.7-py3-none-any.whl"];
    const CORE = [["pyodide.asm.wasm", 8645967], ["python_stdlib.zip", 2416866], ["pyodide.asm.js", 1073033], ["pyodide-lock.json", 109732]];
    let worker = null, ready = null, seq = 0, chain = Promise.resolve(), info = null, active = null;
    let state = { phase: "idle", text: "Python starts the first time you run", pct: 0 };
    const waiting = new Map(), ears = new Set();
    const tell = (phase, text, pct) => { state = { phase, text, pct: pct || 0 }; ears.forEach((f) => f(state)); };

    async function prefetch() {
      const total = CORE.reduce((a, f) => a + f[1], 0), stop = new AbortController();
      let got = 0, quiet = 0;
      const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => stop.abort(), 20000); };
      alive();
      try {
        await Promise.all(CORE.map(async ([file]) => {
          const r = await fetch(HOME + file, { signal: stop.signal });
          if (!r.ok || !r.body) throw new Error(file);
          const rd = r.body.getReader();
          for (;;) {
            const { done, value } = await rd.read();
            if (done) return;
            alive();
            got += value.length;
            tell("loading", "Downloading Python", Math.min(99, Math.round((got / total) * 100)));
          }
        }));
      } finally { clearTimeout(quiet); }
    }
    function spawn() {
      worker = new Worker(new URL("assets/py-worker.js", location.href));
      worker.onmessage = ({ data }) => {
        const w = waiting.get(data.id);
        if (!w) return;
        waiting.delete(data.id);
        clearTimeout(w.timer);
        data.err ? w.no(new Error(data.err)) : w.ok(data.r);
      };
      worker.onerror = (e) => { e.preventDefault(); kill(new Error("Python stopped unexpectedly.")); };
    }
    function send(fn, args, ms) {
      return new Promise((ok, no) => {
        const id = ++seq;
        const timer = setTimeout(() => { const err = new Error("timeout"); err.timeout = ms; kill(err); }, ms);
        waiting.set(id, { ok, no, timer });
        worker.postMessage({ id, fn, args });
      });
    }
    function kill(err) {
      if (worker) worker.terminate();
      worker = null;
      ready = null;
      waiting.forEach((w) => { clearTimeout(w.timer); w.no(err); });
      waiting.clear();
      tell("idle", "Python restarts on the next run", 0);
    }
    function boot() {
      if (ready) return ready;
      ready = (async () => {
        try { new WebAssembly.Module(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0)); } catch (e) { throw new Error("This browser can't run WebAssembly, which Python needs here."); }
        tell("loading", "Downloading Python", 0);
        try { await prefetch(); } catch (e) { /* the worker tries again on its own */ }
        tell("loading", "Starting Python and FastAPI", 100);
        spawn();
        info = await send("open", { home: HOME, base: BASE, wheels: WHEELS }, 120000);
        tell("ready", "Python " + info.python + " · FastAPI " + info.fastapi, 100);
        return info;
      })().catch((e) => {
        kill(e);
        tell("error", "Python could not start. Check your connection, then run again.", 0);
        throw e;
      });
      return ready;
    }
    const stopped = () => Object.assign(new Error("Stopped"), { stopped: true });
    function ask(fn, args, ms) {
      const job = { stopped: false, no: null };
      const run = chain.then(() => new Promise((ok, no) => {
        job.no = no;
        active = job;
        (async () => {
          await boot();
          if (job.stopped) throw stopped();
          // Packages (sqlite3, OpenSSL) download first, on their own clock, so a slow
          // network never counts against the time your code gets.
          await send("prepare", args, 90000);
          if (job.stopped) throw stopped();
          return send(fn, args, ms);
        })().then(ok, no);
      })).finally(() => { if (active === job) active = null; });
      chain = run.catch(() => {});
      return run;
    }
    function stop() {
      const job = active;
      if (!job || job.stopped) return;
      job.stopped = true;
      // While Python is still starting, let it finish (the next run needs it) but skip your code.
      if (worker && state.phase === "ready" && waiting.size) kill(stopped());
      job.no(stopped());
    }
    function warm(delay) {
      const c = navigator.connection;
      if (ready || (c && (c.saveData || /2g/.test(c.effectiveType || "")))) return;
      setTimeout(() => boot().catch(() => {}), delay || 0);
    }
    return { boot, ask, stop, warm, on: (f) => { ears.add(f); f(state); }, get state() { return state; } };
  })();

  /* =================================================================== editor */
  const FASTAPI_WORDS = ["FastAPI", "APIRouter", "Depends", "HTTPException", "Request", "Response", "Header", "Query", "Path", "Body", "Cookie", "Form", "status", "BackgroundTasks", "JSONResponse", "PlainTextResponse", "HTMLResponse", "StreamingResponse", "RedirectResponse", "BaseModel", "Field", "field_validator", "model_validator", "ConfigDict", "Annotated", "Optional", "Literal", "dataclass", "asynccontextmanager", "datetime", "timezone", "timedelta", "hmac", "hashlib", "secrets", "base64", "sqlite3", "asyncio", "json", "uuid4"];
  const words = CM.completeFromList(FASTAPI_WORDS.map((w) => ({ label: w, type: /^[A-Z]/.test(w) ? "class" : "function" })));

  function editorExtensions(handlers) {
    return [
      CM.lineNumbers(), CM.highlightActiveLineGutter(), CM.highlightSpecialChars(), CM.history(), CM.foldGutter(),
      CM.drawSelection(), CM.dropCursor(), CM.EditorState.allowMultipleSelections.of(true), CM.indentOnInput(),
      CM.syntaxHighlighting(CM.classHighlighter), CM.bracketMatching(), CM.closeBrackets(), CM.autocompletion(),
      CM.rectangularSelection(), CM.crosshairCursor(), CM.highlightActiveLine(), CM.highlightSelectionMatches(),
      CM.indentUnit.of("    "), CM.EditorState.tabSize.of(4), CM.python(), CM.pythonLanguage.data.of({ autocomplete: words }),
      CM.lintGutter(),
      CM.keymap.of([
        { key: "Mod-Enter", run: () => { handlers.run(); return true; } },
        { key: "Shift-Mod-Enter", run: () => { handlers.runFile(); return true; } },
        { key: "Mod-s", run: () => { handlers.save(true); return true; } },
        ...CM.closeBracketsKeymap, ...CM.defaultKeymap, ...CM.searchKeymap, ...CM.historyKeymap, ...CM.foldKeymap, ...CM.completionKeymap, CM.indentWithTab
      ]),
      CM.EditorView.updateListener.of((u) => { if (u.docChanged) handlers.change(u.state.doc.toString()); }),
      CM.EditorView.contentAttributes.of({ "aria-label": "Code editor for main.py. Press Escape, then Tab, to leave it." })
    ];
  }
  function readOnlyView(parent, code) {
    return new CM.EditorView({
      parent,
      state: CM.EditorState.create({ doc: code, extensions: [CM.lineNumbers(), CM.syntaxHighlighting(CM.classHighlighter), CM.python(), CM.EditorState.readOnly.of(true), CM.EditorView.editable.of(false)] })
    });
  }

  /* =================================================================== routing */
  let current = null;
  function route() {
    const id = new URLSearchParams(location.search).get("ex");
    const ex = id && LIST.find((e) => e.id === id);
    if (ex && DATA[ex.id]) openExercise(ex);
    else showHub();
  }
  function go(id) {
    const url = id ? "practice.html?ex=" + encodeURIComponent(id) : "practice.html";
    history.pushState({ ex: id || null }, "", url);
    route();
    window.scrollTo(0, 0);
  }
  addEventListener("popstate", route);
  doc.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || url.search === location.search) return;
    e.preventDefault();
    go(url.searchParams.get("ex"));
  });

  /* =================================================================== hub */
  function counts() {
    const st = X.state();
    const solved = LIST.filter((e) => st[e.id] && st[e.id].s);
    const lessons = new Set(LIST.map((e) => e.lesson));
    const lessonsDone = new Set(solved.map((e) => e.lesson));
    return { st, solved, lessons, lessonsDone };
  }
  function hubHTML() {
    const { st, solved, lessons, lessonsDone } = counts();
    const nx = X.next();
    const lv = ["easy", "medium", "hard"].map((k) => {
      const all = LIST.filter((e) => e.level === k);
      return [k, all.filter((e) => st[e.id] && st[e.id].s).length, all.length];
    });
    const sample = `<span class="tok-keyword">from</span> fastapi <span class="tok-keyword">import</span> FastAPI, HTTPException

app = FastAPI()
books = {}


<span class="tok-meta">@app.post</span>(<span class="tok-string">"/books"</span>, status_code=<span class="tok-number">201</span>)
<span class="tok-keyword">def</span> <span class="tok-variableName tok-definition">create</span>(book: Book):
    books[book.id] = book
    <span class="tok-keyword">return</span> book`;
    return `
<section class="px-hero">
  <div class="px-hero-txt">
    <div class="eyebrow"><span class="pill">Practice</span><span>${LIST.length} exercises · Python + FastAPI · runs in your browser</span></div>
    <h1>Write the backend, don't just read about it.</h1>
    <p class="lead">Real exercises for every lesson: endpoints, validation, auth, caching, queues, webhooks and more. Your code runs against hidden checks, so you know when it actually works.</p>
    <div class="px-cta">
      ${nx ? `<a class="btn-main" href="${X.href(nx)}">${icon("play")}<span>${st[nx.id] ? "Continue" : "Start"}: ${esc(nx.title)}</span></a>` : `<span class="btn-main">${icon("check")}<span>Everything solved</span></span>`}
      <a class="btn-ghost" href="#px-list">Browse exercises</a>
    </div>
    <div class="px-stats">
      <div class="px-stat"><small>Solved</small><b>${solved.length}<span>/${LIST.length}</span></b><i><b style="width:${LIST.length ? (solved.length / LIST.length) * 100 : 0}%"></b></i></div>
      <div class="px-stat"><small>Lessons practised</small><b>${lessonsDone.size}<span>/${lessons.size}</span></b><i><b style="width:${lessons.size ? (lessonsDone.size / lessons.size) * 100 : 0}%"></b></i></div>
      <div class="px-stat px-lv">${lv.map(([k, n, t]) => `<div><span class="lv ${k}">${LEVEL[k]}</span><span class="c">${n}/${t}</span></div>`).join("")}</div>
    </div>
  </div>
  <figure class="px-demo" aria-hidden="true">
    <div class="px-demo-win">
      <div class="px-win"><span class="dots"><i></i><i></i><i></i></span><span class="fname">main.py</span><span class="px-pass">3 of 3 passed</span></div>
      <pre class="px-demo-code">${sample}</pre>
      <ul class="px-demo-checks">
        <li><span></span>POST /books returns 201 with the new book</li>
        <li><span></span>GET /books/{id} returns 404 for a missing id</li>
        <li><span></span>The response never includes internal fields</li>
      </ul>
    </div>
  </figure>
</section>

<div class="list-head" id="px-list">
  <div><h2>Exercises</h2><p>Grouped by lesson. Each one takes 5 to 30 minutes.</p></div>
  <div class="list-tools">
    <div class="seg" role="group" aria-label="Status">${[["all", "All"], ["todo", "To do"], ["done", "Solved"]].map(([k, t]) => `<button type="button" data-f="filter" data-v="${k}">${t}</button>`).join("")}</div>
    <div class="seg" role="group" aria-label="Level">${[["all", "Any level"], ["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]].map(([k, t]) => `<button type="button" data-f="level" data-v="${k}">${t}</button>`).join("")}</div>
    <div class="seg" role="group" aria-label="Kind">${[["all", "All"], ["api", "FastAPI"], ["py", "Python"]].map(([k, t]) => `<button type="button" data-f="kind" data-v="${k}">${t}</button>`).join("")}</div>
  </div>
</div>
<div id="px-groups"></div>

<section class="px-how">
  <div><span class="px-how-ic">${icon("terminal", 18)}</span><b>Runs on your machine</b><p>Python ${"3.13"} (Pyodide), FastAPI 0.128 and Pydantic 2.10 run inside this tab. The first start downloads about 15 MB; after that it's cached. Your code never leaves the browser.</p></div>
  <div><span class="px-how-ic">${icon("check", 18)}</span><b>Hidden checks</b><p>Each exercise sends real requests to your app, or calls your functions, and tells you exactly which behaviour is missing.</p></div>
  <div><span class="px-how-ic">${icon("send", 18)}</span><b>Call your own API</b><p>The Request tab is a tiny API client: pick a method and path, add headers or a JSON body, and see the raw response.</p></div>
  <div><span class="px-how-ic">${icon("code", 18)}</span><b>Shortcuts</b><p><kbd>${MOD}</kbd> <kbd>Enter</kbd> runs the checks, <kbd>${MOD}</kbd> <kbd>Shift</kbd> <kbd>Enter</kbd> runs the file, and your code is saved as you type.</p></div>
</section>`;
  }
  function renderGroups() {
    const box = $("#px-groups");
    if (!box) return;
    const st = X.state();
    const keep = (e) => {
      const solved = !!(st[e.id] && st[e.id].s);
      if (ui.filter === "todo" && solved) return false;
      if (ui.filter === "done" && !solved) return false;
      if (ui.level !== "all" && e.level !== ui.level) return false;
      if (ui.kind !== "all" && e.kind !== ui.kind) return false;
      return true;
    };
    $$("[data-f]").forEach((b) => b.setAttribute("aria-pressed", String(ui[b.dataset.f] === b.dataset.v)));
    let out = "";
    PHASES.forEach((p, i) => {
      const inPart = LIST.filter((e) => (lessonOf(e) || {}).phase === p.id);
      const shown = inPart.filter(keep);
      if (!shown.length) return;
      const n = inPart.filter((e) => st[e.id] && st[e.id].s).length;
      out += `<section class="phase px-part"><div class="phase-head"><span class="num">Part ${i + 1}</span><h3>${esc(p.title)}</h3><span class="pp"><i><b style="width:${(n / inPart.length) * 100}%"></b></i>${n}/${inPart.length}</span></div>`;
      LESSONS.filter((l) => l.phase === p.id).forEach((l) => {
        const rows = shown.filter((e) => e.lesson === l.id);
        if (!rows.length) return;
        out += `<div class="px-lesson"><a class="px-lesson-h" href="lessons/${l.file}"><span class="no">${esc(l.no)}</span><span>${esc(l.title)}</span>${icon("out", 14)}</a><div class="px-rows">`;
        rows.forEach((e) => {
          const r = st[e.id], solved = !!(r && r.s), tried = !!(r && r.runs);
          out += `<a class="px-row${solved ? " solved" : tried ? " tried" : ""}" href="${X.href(e)}">
            <span class="px-st" title="${solved ? "Solved" : tried ? "In progress: best " + r.best + "/" + (r.total || e.n) : "Not started"}"></span>
            <span class="px-rt"><b>${esc(e.title)}</b><small>${esc(e.summary)}</small></span>
            <span class="px-tags"><span class="lv ${e.level}">${LEVEL[e.level]}</span><span class="kd ${e.kind}">${KIND[e.kind]}</span><span class="mn">~${e.mins} min</span></span>
            <span class="px-go">${icon("next", 16)}</span></a>`;
        });
        out += `</div></div>`;
      });
      out += `</section>`;
    });
    box.innerHTML = out || `<div class="no-match">Nothing matches these filters.</div>`;
  }
  function showHub() {
    if (current) leaveExercise();
    doc.title = "Practice · Backend Dev";
    $(".bd-app").classList.remove("px-focus", "px-in");
    host.className = "px-hub wrap";
    host.innerHTML = hubHTML();
    renderGroups();
    setTopbar(null);
    Engine.warm(2500);
  }
  host.addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]");
    if (!b) return;
    ui[b.dataset.f] = b.dataset.v;
    saveUi();
    renderGroups();
  });

  /* =================================================================== top bar */
  function setTopbar(ex) {
    const crumbs = $(".topbar .crumbs"), acts = $(".topbar .tb-actions");
    if (!crumbs || !acts) return;
    if (!ex) {
      crumbs.innerHTML = '<a href="index.html">Dashboard</a><span class="sep">/</span><span class="here">Practice</span>';
      acts.innerHTML = "";
      return;
    }
    const i = LIST.indexOf(ex), prev = LIST[i - 1], next = LIST[i + 1], l = lessonOf(ex);
    crumbs.innerHTML = `<a href="practice.html">Practice</a><span class="sep">/</span><a class="chip-part" href="lessons/${l.file}" title="${esc(l.title)}">Lesson ${esc(l.no)}</a><span class="sep">/</span><span class="here">${esc(ex.title)}</span>`;
    acts.innerHTML =
      (prev ? `<a class="icon-btn" href="${X.href(prev)}" title="Previous: ${esc(prev.title)}" aria-label="Previous exercise">${ico("prev")}</a>` : `<span class="icon-btn" aria-disabled="true">${ico("prev")}</span>`) +
      (next ? `<a class="icon-btn" href="${X.href(next)}" title="Next: ${esc(next.title)}" aria-label="Next exercise">${ico("next")}</a>` : `<span class="icon-btn" aria-disabled="true">${ico("next")}</span>`) +
      `<button class="icon-btn px-focus-btn" type="button" data-focus aria-pressed="${ui.focus}" title="Focus mode: hide the sidebar" aria-label="Focus mode">${ico(ui.focus ? "shrink" : "expand")}</button>` +
      `<button class="btn-main px-run" type="button" data-run title="Run checks (${MOD}+Enter)">${icon("play", 15)}<span>Run checks</span></button>`;
    if (current && current.busy) setBusy(true, true);
  }
  doc.addEventListener("click", (e) => {
    if (!current) return;
    if (e.target.closest("[data-stop]")) Engine.stop();
    else if (e.target.closest("[data-run]")) runChecks();
    else if (e.target.closest("[data-run-file]")) runFile();
    else if (e.target.closest("[data-focus]")) {
      ui.focus = !ui.focus;
      saveUi();
      $(".bd-app").classList.toggle("px-focus", ui.focus);
      setTopbar(current.ex);
    }
  });
  doc.addEventListener("keydown", (e) => {
    if (!current) return;
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !e.target.closest(".cm-editor")) {
      e.preventDefault();
      e.shiftKey ? runFile() : runChecks();
    }
  });

  /* =================================================================== workspace */
  function workspaceHTML(ex, d) {
    const l = lessonOf(ex);
    return `
<article class="px-task" aria-labelledby="px-title">
  <div class="px-meta"><span class="lv ${ex.level}">${LEVEL[ex.level]}</span><span class="kd ${ex.kind}">${KIND[ex.kind]}</span><span>~${ex.mins} min</span><span>${d.names.length} checks</span><span class="px-solved-tag" hidden>${icon("check", 13)} Solved</span></div>
  <h1 id="px-title">${esc(ex.title)}</h1>
  <div class="px-body">${d.task}</div>
  ${d.hints.length ? `<section class="px-hints"><h2>${icon("bulb", 15)} Hints</h2><ol></ol><button type="button" class="btn-ghost sm" data-hint>Show a hint <span class="c">1 of ${d.hints.length}</span></button></section>` : ""}
  <section class="px-take" hidden><h2>${icon("check", 15)} Why it matters</h2>${d.takeaway}</section>
  <section class="px-sol"><h2>${icon("eye", 15)} Solution</h2><p class="muted">Stuck? Compare with a reference solution. There's always more than one good answer.</p><button type="button" class="btn-ghost sm" data-sol>Show the solution</button><div class="px-sol-box" hidden></div></section>
  <a class="px-lesson-link" href="lessons/${l.file}">${icon("layers", 15)}<span><small>From lesson ${esc(l.no)}</small>${esc(l.title)}</span>${icon("out", 14)}</a>
</article>
<div class="px-ide">
  <div class="px-editor-card">
    <div class="px-win"><span class="dots"><i></i><i></i><i></i></span><span class="fname">main.py</span><span class="px-saved" aria-live="polite"></span><span class="spacer"></span>
      <button type="button" class="px-tool" data-copy title="Copy code">${icon("copy", 15)}<span>Copy</span></button>
      <button type="button" class="px-tool" data-reset title="Start again from the starter code">${icon("redo", 15)}<span>Reset</span></button>
    </div>
    <div class="px-editor"></div>
  </div>
  <div class="px-split" role="separator" aria-orientation="horizontal" aria-label="Resize editor and output" tabindex="0"></div>
  <div class="px-out">
    <div class="px-tabs" role="tablist" aria-label="Output">
      <button type="button" role="tab" data-tab="checks">Checks <span class="c" id="px-count">0/${d.names.length}</span></button>
      <button type="button" role="tab" data-tab="console">Console <span class="dot" hidden></span></button>
      ${ex.kind === "api" ? `<button type="button" role="tab" data-tab="request">Request</button>` : ""}
      <span class="spacer"></span>
      <span class="px-engine" aria-live="polite"><i></i><span></span></span>
      <button type="button" class="btn-ghost sm" data-run-file title="Run main.py and show what it prints (${MOD}+Shift+Enter)">${icon("terminal", 14)}<span>Run file</span></button>
    </div>
    <div class="px-pane" data-pane="checks" role="tabpanel"></div>
    <div class="px-pane" data-pane="console" role="tabpanel"><div class="px-console"><p class="px-empty">Output from <b>Run file</b> and anything your code prints shows up here.</p></div><button type="button" class="px-clear btn-ghost sm" data-clear>Clear</button></div>
    ${ex.kind === "api" ? `<div class="px-pane" data-pane="request" role="tabpanel">${requestHTML(d)}</div>` : ""}
  </div>
</div>`;
  }
  function requestHTML(d) {
    const first = d.tries[0] || { method: "GET", path: "/", headers: [], body: "" };
    return `<form class="px-req" autocomplete="off">
      <div class="px-req-line">
        <select name="method" aria-label="Method">${["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"].map((m) => `<option${m === first.method ? " selected" : ""}>${m}</option>`).join("")}</select>
        <input name="path" value="${esc(first.path)}" aria-label="Path and query" spellcheck="false">
        <button type="submit" class="btn-main sm">${icon("send", 14)}<span>Send</span></button>
      </div>
      ${d.tries.length ? `<div class="px-presets"><span>Try:</span>${d.tries.map((t, i) => `<button type="button" data-preset="${i}">${esc(t.label)}</button>`).join("")}</div>` : ""}
      <div class="px-req-io">
        <label><span>Headers <small>one per line</small></span><textarea name="headers" rows="3" spellcheck="false" placeholder="Authorization: Bearer abc123">${esc(first.headers.map((x) => x.join(": ")).join("\n"))}</textarea></label>
        <label><span>Body <small>JSON or text</small></span><textarea name="body" rows="3" spellcheck="false" placeholder='{"title": "Dune"}'>${esc(first.body)}</textarea></label>
      </div>
    </form>
    <div class="px-resp"><p class="px-empty">Send a request to your app. It keeps its state between requests until you change the code.</p></div>`;
  }

  function openExercise(ex) {
    if (current) leaveExercise();
    const d = DATA[ex.id];
    const saved = codes()[ex.id];
    current = { ex, d, results: null, hints: 0, view: null, solView: null, saveTimer: 0, dirty: false };
    X.touch(ex.id);
    doc.title = ex.title + " · Practice · Backend Dev";
    const app = $(".bd-app");
    app.classList.add("px-in");
    app.classList.toggle("px-focus", ui.focus);
    host.className = "px-work";
    host.style.setProperty("--px-ed", ui.split + "%");
    host.innerHTML = workspaceHTML(ex, d);
    setTopbar(ex);

    const handlers = { run: runChecks, runFile, save: saveNow, change: onChange };
    current.view = new CM.EditorView({ parent: $(".px-editor", host), state: CM.EditorState.create({ doc: saved != null ? saved : d.starter, extensions: editorExtensions(handlers) }) });
    paintSaved(saved != null && saved !== d.starter ? "Restored your code" : "");
    renderChecks();
    showTab(load("bd-px-tab", "checks") === "request" && ex.kind === "api" ? "request" : "checks");
    paintSolved();
    bindWorkspace();
    Engine.on(paintEngine);
    Engine.warm(0);
    if (matchMedia("(min-width: 1100px)").matches) current.view.focus();
  }
  function leaveExercise() {
    if (!current) return;
    saveNow();
    if (current.view) current.view.destroy();
    if (current.solView) current.solView.destroy();
    current = null;
  }
  function code() { return current.view.state.doc.toString(); }
  function onChange() {
    clearMarks();
    paintSaved("Editing…");
    clearTimeout(current.saveTimer);
    current.saveTimer = setTimeout(() => saveNow(), 600);
  }
  function saveNow(loud) {
    if (!current || !current.view) return;
    clearTimeout(current.saveTimer);
    const all = codes(), c = code();
    if (c === current.d.starter) delete all[current.ex.id]; else all[current.ex.id] = c;
    save("bd-px-code", all);
    paintSaved(loud ? "Saved in this browser" : "Saved");
  }
  function paintSaved(t) { const s = $(".px-saved", host); if (s) s.textContent = t; }
  function paintEngine(st) {
    const el = $(".px-engine", host);
    if (!el || !current) return;
    el.dataset.phase = st.phase;
    $("span", el).textContent = st.phase === "loading" && st.pct && st.pct < 100 ? st.text + " · " + st.pct + "%" : st.text;
    const live = $(".px-sum.running .muted", host);
    if (live) live.textContent = st.phase === "ready" ? "" : el.querySelector("span").textContent;
  }
  function paintSolved() {
    const solved = X.isSolved(current.ex.id);
    $(".px-solved-tag", host).hidden = !solved;
    const take = $(".px-take", host);
    if (take && current.d.takeaway) take.hidden = !solved;
  }

  function bindWorkspace() {
    $$(".px-tabs [data-tab]", host).forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
    const hint = $("[data-hint]", host);
    if (hint) hint.addEventListener("click", () => {
      const list = current.d.hints, ol = $(".px-hints ol", host);
      if (current.hints >= list.length) return;
      ol.insertAdjacentHTML("beforeend", `<li>${list[current.hints]}</li>`);
      current.hints++;
      if (current.hints >= list.length) hint.remove();
      else $(".c", hint).textContent = current.hints + 1 + " of " + list.length;
    });
    $("[data-sol]", host).addEventListener("click", (e) => {
      const box = $(".px-sol-box", host), btn = e.currentTarget;
      if (!box.hidden) { box.hidden = true; btn.textContent = "Show the solution"; return; }
      box.hidden = false;
      btn.textContent = "Hide the solution";
      if (!current.solView) {
        box.innerHTML = `<div class="px-sol-code"></div><div class="px-sol-act"><button type="button" class="btn-ghost sm" data-sol-copy>${icon("copy", 14)} Copy</button><button type="button" class="btn-ghost sm" data-sol-use>Load into the editor</button></div>`;
        current.solView = readOnlyView($(".px-sol-code", box), current.d.solution);
        $("[data-sol-copy]", box).addEventListener("click", () => copy(current.d.solution));
        $("[data-sol-use]", box).addEventListener("click", () => {
          replaceCode(current.d.solution);
          BD.toast && BD.toast("Solution loaded. Your previous code is one undo away (" + MOD + "+Z).");
        });
        const all = load("bd-px-peek", {});
        all[current.ex.id] = 1;
        save("bd-px-peek", all);
      }
    });
    $("[data-copy]", host).addEventListener("click", () => copy(code()));
    $("[data-reset]", host).addEventListener("click", () => {
      if (code() === current.d.starter) return;
      replaceCode(current.d.starter);
      BD.toast && BD.toast("Back to the starter code. Undo with " + MOD + "+Z.");
    });
    const clr = $("[data-clear]", host);
    if (clr) clr.addEventListener("click", () => { $(".px-console", host).innerHTML = '<p class="px-empty">Console cleared.</p>'; });
    bindSplit();
    if (current.ex.kind === "api") bindRequest();
  }
  function replaceCode(text) {
    const v = current.view;
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } });
    v.focus();
  }
  function copy(text) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(
      () => BD.toast && BD.toast("Copied to the clipboard."),
      () => BD.toast && BD.toast("Couldn't copy. Select the code and copy it by hand.")
    );
  }
  function bindSplit() {
    const bar = $(".px-split", host);
    const set = (pct) => { ui.split = Math.max(25, Math.min(80, Math.round(pct))); host.style.setProperty("--px-ed", ui.split + "%"); };
    bar.addEventListener("pointerdown", (e) => {
      const ide = $(".px-ide", host), r = ide.getBoundingClientRect();
      bar.setPointerCapture(e.pointerId);
      const move = (ev) => set(((ev.clientY - r.top) / r.height) * 100);
      const up = () => { bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", up); saveUi(); };
      bar.addEventListener("pointermove", move);
      bar.addEventListener("pointerup", up);
    });
    bar.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); set(ui.split + (e.key === "ArrowUp" ? -4 : 4)); saveUi(); }
    });
  }
  function showTab(name) {
    $$(".px-tabs [data-tab]", host).forEach((b) => { const on = b.dataset.tab === name; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
    $$(".px-pane", host).forEach((p) => { p.hidden = p.dataset.pane !== name; });
    if (name === "console") { const dot = $(".px-tabs [data-tab=console] .dot", host); if (dot) dot.hidden = true; }
    save("bd-px-tab", name);
  }

  /* ---------- diagnostics in the editor */
  function markLine(line, message) {
    const v = current.view;
    if (!line || line > v.state.doc.lines) return;
    const ln = v.state.doc.line(line);
    v.dispatch(CM.setDiagnostics(v.state, [{ from: ln.from, to: Math.max(ln.from, ln.to), severity: "error", message }]));
  }
  function clearMarks() { if (current && current.view) current.view.dispatch(CM.setDiagnostics(current.view.state, [])); }
  function gotoLine(line) {
    const v = current.view;
    if (!line || line > v.state.doc.lines) return;
    const ln = v.state.doc.line(line);
    v.dispatch({ selection: { anchor: ln.from, head: ln.to }, effects: CM.EditorView.scrollIntoView(ln.from, { y: "center" }) });
    v.focus();
  }
  host.addEventListener("click", (e) => {
    const b = e.target.closest("[data-line]");
    if (b && current) gotoLine(+b.dataset.line);
  });

  /* ---------- checks */
  function renderChecks(state) {
    const pane = $("[data-pane=checks]", host), d = current.d, r = current.results;
    const count = $("#px-count");
    if (state === "running") {
      pane.innerHTML = `<div class="px-sum running"><span class="px-spin"></span><b>Running ${d.names.length} checks…</b><span class="muted">${Engine.state.phase === "ready" ? "" : esc(Engine.state.text)}</span><span class="muted px-elapsed"></span></div><ul class="px-checks">${d.names.map((n) => `<li class="wait"><span class="st"></span><span class="nm">${esc(n)}</span></li>`).join("")}</ul>`;
      return;
    }
    if (!r) {
      count.textContent = "0/" + d.names.length;
      pane.innerHTML = `<div class="px-sum"><b>${d.names.length} checks</b><span class="muted">Not run yet. Press <kbd>${MOD}</kbd> <kbd>Enter</kbd> or <b>Run checks</b>.</span></div><ul class="px-checks">${d.names.map((n) => `<li><span class="st"></span><span class="nm">${esc(n)}</span></li>`).join("")}</ul>`;
      return;
    }
    if (r.crash) {
      pane.innerHTML = `<div class="px-sum bad"><b>${esc(r.crash.title)}</b><span class="muted">${esc(r.crash.text)}</span></div>`;
      return;
    }
    count.textContent = r.passed + "/" + r.total;
    const all = r.passed === r.total && r.total > 0;
    const next = LIST[LIST.indexOf(current.ex) + 1];
    let head;
    if (all) {
      head = `<div class="px-win-banner"><div><b>All ${r.total} checks pass.</b><span>${current.firstSolve ? "Solved. Nice work." : "Still solved."}</span></div>${next ? `<a class="btn-main sm" href="${X.href(next)}">Next exercise ${icon("next", 14)}</a>` : `<a class="btn-main sm" href="practice.html">Back to practice</a>`}</div>`;
    } else {
      head = `<div class="px-sum${r.error ? " bad" : ""}"><b>${r.error ? "main.py has an error" : r.passed + " of " + r.total + " checks pass"}</b><span class="px-bar"><i style="width:${r.total ? (r.passed / r.total) * 100 : 0}%"></i></span><span class="muted">${r.ms ? (r.ms / 1000).toFixed(1) + " s" : ""}</span></div>`;
    }
    const err = r.error ? `<div class="px-err"><pre>${esc(r.error.trace || r.error.msg)}</pre>${r.error.line ? `<button type="button" class="btn-ghost sm" data-line="${r.error.line}">Go to line ${r.error.line}</button>` : ""}</div>` : "";
    const items = r.checks.map((c) => `<li class="${c.ok ? "ok" : c.skipped ? "skip" : "bad"}"><span class="st"></span><span class="nm">${esc(c.name)}</span>${c.ms != null && c.ok ? `<span class="ms">${c.ms < 1 ? "<1" : Math.round(c.ms)} ms</span>` : ""}${!c.ok && !c.skipped && c.msg ? `<div class="why"><pre>${esc(c.msg)}</pre>${c.line ? `<button type="button" class="px-line" data-line="${c.line}">main.py, line ${c.line}</button>` : ""}${c.out ? `<details><summary>Printed during this check</summary><pre>${esc(c.out)}</pre></details>` : ""}</div>` : ""}</li>`).join("");
    pane.innerHTML = head + err + `<ul class="px-checks">${items}</ul>`;
  }
  async function runChecks() {
    if (!current || current.busy) return;
    const ex = current.ex, d = current.d, src = code();
    saveNow();
    clearMarks();
    showTab("checks");
    current.busy = true;
    setBusy(true);
    renderChecks("running");
    const t0 = performance.now();
    let r;
    try {
      r = await Engine.ask("grade", [src, d.checks], 10000 + d.names.length * 2000);
      r.ms = performance.now() - t0;
    } catch (err) {
      r = { crash: err.stopped ? stoppedMsg : err.timeout ? { title: "Stopped after " + Math.round(err.timeout / 1000) + " seconds", text: "Your code kept Python busy, maybe an endless loop. Python was restarted." } : { title: "Couldn't run the checks", text: err.message } };
    }
    if (!current || current.ex !== ex) return;
    current.busy = false;
    setBusy(false);
    current.results = r;
    if (!r.crash) {
      current.firstSolve = X.record(ex.id, r.passed, r.total);
      if (r.out) logConsole("Printed while loading main.py", r.out, null, true);
      const fail = r.error || r.checks.find((c) => !c.ok && c.line);
      if (fail && fail.line) markLine(fail.line, r.error ? r.error.msg : fail.msg);
      if (current.firstSolve) {
        BD.toast && BD.toast("Solved <b>" + esc(ex.title) + "</b> · " + X.solved().length + " of " + LIST.length + " exercises done");
        BD.refreshSidebar && BD.refreshSidebar();
      }
      paintSolved();
    }
    renderChecks();
  }
  function setBusy(on, keepClock) {
    $$("[data-run-file]").forEach((b) => { b.disabled = on; b.classList.toggle("busy", on); });
    const run = $(".px-run");
    if (run) {
      run.toggleAttribute("data-stop", on);
      run.classList.toggle("stop", on);
      run.title = on ? "Stop the running code" : `Run checks (${MOD}+Enter)`;
      run.innerHTML = on ? `${icon("stop", 15)}<span>Stop</span>` : `${icon("play", 15)}<span>Run checks</span>`;
    }
    if (keepClock) return;
    clearInterval(setBusy.tick);
    if (on) {
      const t0 = performance.now();
      setBusy.tick = setInterval(() => {
        if (!current || !current.busy) return clearInterval(setBusy.tick);
        const s = Math.floor((performance.now() - t0) / 1000), el = $(".px-elapsed", host);
        if (el && s >= 2) el.textContent = s + " s";
      }, 500);
    }
  }
  const stoppedMsg = { title: "Stopped", text: "You stopped the run before it finished. Run again when ready." };

  /* ---------- console */
  function logConsole(title, out, error, quiet) {
    const box = $(".px-console", host);
    if (!box) return;
    const empty = $(".px-empty", box);
    if (empty) empty.remove();
    const entry = doc.createElement("div");
    entry.className = "px-log" + (error ? " bad" : "");
    entry.innerHTML = `<div class="px-log-h"><b>${esc(title)}</b><span>${timeNow()}</span></div>` + (out ? `<pre>${esc(out)}</pre>` : "") +
      (error ? `<pre class="err">${esc(error.trace || error.msg)}</pre>${error.line ? `<button type="button" class="px-line" data-line="${error.line}">main.py, line ${error.line}</button>` : ""}` : "") +
      (!out && !error ? `<p class="muted">Finished without printing anything.</p>` : "");
    box.appendChild(entry);
    box.scrollTop = box.scrollHeight;
    if (quiet) { const dot = $(".px-tabs [data-tab=console] .dot", host); if (dot) dot.hidden = false; }
  }
  async function runFile() {
    if (!current || current.busy) return;
    const ex = current.ex, src = code();
    saveNow();
    clearMarks();
    showTab("console");
    current.busy = true;
    setBusy(true);
    let r;
    try { r = await Engine.ask("run", [src], 20000); }
    catch (err) {
      const msg = err.stopped ? stoppedMsg.text : err.timeout ? "Stopped after 20 seconds: is there an endless loop? Python was restarted." : err.message;
      r = { out: "", error: { msg, trace: msg } };
    }
    if (!current || current.ex !== ex) return;
    current.busy = false;
    setBusy(false);
    logConsole("Run main.py", r.out, r.error);
    if (r.error && r.error.line) markLine(r.error.line, r.error.msg);
  }

  /* ---------- request panel */
  function bindRequest() {
    const form = $(".px-req", host);
    form.addEventListener("submit", (e) => { e.preventDefault(); sendRequest(); });
    $$("[data-preset]", form).forEach((b) => b.addEventListener("click", () => {
      const t = current.d.tries[+b.dataset.preset];
      form.method.value = t.method;
      form.path.value = t.path;
      form.headers.value = t.headers.map((x) => x.join(": ")).join("\n");
      form.body.value = t.body;
      sendRequest();
    }));
    form.body.addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); e.stopPropagation(); sendRequest(); } });
  }
  async function sendRequest(fresh) {
    if (!current || current.busy) return;
    const form = $(".px-req", host), out = $(".px-resp", host), ex = current.ex;
    const headers = {};
    form.headers.value.split("\n").forEach((line) => { const i = line.indexOf(":"); if (i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim(); });
    const body = form.body.value;
    const hasType = Object.keys(headers).some((k) => k.toLowerCase() === "content-type");
    if (body.trim() && !hasType) { try { JSON.parse(body); headers["Content-Type"] = "application/json"; } catch (e) { headers["Content-Type"] = "text/plain"; } }
    let path = form.path.value.trim() || "/";
    if (path[0] !== "/") path = "/" + path;
    const method = form.method.value;
    saveNow();
    clearMarks();
    current.busy = true;
    setBusy(true);
    out.innerHTML = `<div class="px-sum running"><span class="px-spin"></span><b>${esc(method)} ${esc(path)}</b><span class="muted">${Engine.state.phase === "ready" ? "Waiting for your app…" : esc(Engine.state.text)}</span></div>`;
    let r;
    try { r = await Engine.ask("request", [code(), method, path, headers, body, !!fresh], 20000); }
    catch (err) { r = { error: { msg: err.stopped ? stoppedMsg.text : err.timeout ? "No response after 20 seconds. Python was restarted." : err.message } }; }
    if (!current || current.ex !== ex) return;
    current.busy = false;
    setBusy(false);
    if (r.status == null) {
      out.innerHTML = `<div class="px-err"><pre>${esc((r.error && (r.error.trace || r.error.msg)) || "Something went wrong.")}</pre>${r.error && r.error.line ? `<button type="button" class="btn-ghost sm" data-line="${r.error.line}">Go to line ${r.error.line}</button>` : ""}</div>${r.out ? `<pre class="px-printed">${esc(r.out)}</pre>` : ""}`;
      if (r.error && r.error.line) markLine(r.error.line, r.error.msg);
      return;
    }
    let pretty = r.body, isJson = false;
    try { if (r.body) { pretty = JSON.stringify(JSON.parse(r.body), null, 2); isJson = true; } } catch (e) { /* not JSON */ }
    const cls = r.status < 300 ? "s2" : r.status < 400 ? "s3" : r.status < 500 ? "s4" : "s5";
    out.innerHTML = `<div class="px-status"><span class="code ${cls}">${r.status} ${esc(r.reason || "")}</span><span>${r.ms < 1 ? "<1" : Math.round(r.ms)} ms</span><span>${r.size} B</span>${r.started ? `<span class="px-fresh" title="Your app was (re)started for this request">app started</span>` : ""}<span class="spacer"></span><button type="button" class="px-tool" data-restart title="Restart the app with empty state">${icon("redo", 14)}<span>Restart app</span></button></div>
      <div class="px-rtabs"><details open><summary>Body${isJson ? " · JSON" : ""}</summary><pre class="px-body-out${isJson ? " json" : ""}">${r.body ? (isJson ? jsonHTML(pretty) : esc(pretty)) : '<span class="muted">(empty body)</span>'}</pre></details>
      <details><summary>Headers · ${r.headers.length}</summary><dl class="px-headers">${r.headers.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></details>
      ${r.out ? `<details open><summary>Printed by your app</summary><pre>${esc(r.out)}</pre></details>` : ""}</div>
      ${r.error ? `<div class="px-err"><pre>${esc(r.error.trace || r.error.msg)}</pre>${r.error.line ? `<button type="button" class="btn-ghost sm" data-line="${r.error.line}">Go to line ${r.error.line}</button>` : ""}</div>` : ""}`;
    $("[data-restart]", out).addEventListener("click", () => sendRequest(true));
    if (r.error && r.error.line) markLine(r.error.line, r.error.msg);
  }
  function jsonHTML(text) {
    return esc(text).replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, (m, str, colon, lit, num) => {
      if (str) return `<span class="${colon ? "j-k" : "j-s"}">${str}</span>${colon || ""}`;
      if (lit) return `<span class="j-l">${lit}</span>`;
      return `<span class="j-n">${num}</span>`;
    });
  }

  addEventListener("beforeunload", () => { if (current) saveNow(); });
  route();
})();
