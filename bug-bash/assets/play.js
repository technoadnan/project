(function () {
  const { load, save, remove, escapeHtml, inlineMd, formatTime, rate, ratingClass, highlightPython,
    themeToggleHtml, applyTheme, markActive, ICONS } = window.BugBash;
  const $ = (id) => document.getElementById(id);

  const slug = new URLSearchParams(location.search).get("ex");
  const ex = window.BUG_BASH_EXERCISES.find((e) => e.slug === slug);
  if (!ex) {
    location.replace("index.html");
    return;
  }

  const BUG_TESTS = new Map(ex.bugs.map((b, i) => [b.test, i]));
  const TEST_FILES = Object.keys(ex.files).filter((p) => p.startsWith("tests/")).sort();
  /* Every test in the suite, found by reading the test files, so the Tests
   * tab can list them before the first run. */
  const ALL_TESTS = TEST_FILES.flatMap((file) =>
    ex.files[file].split("\n").map((l, i) => {
      const m = l.match(/^def (test_\w+)\(/);
      return m ? { name: m[1], file, line: i + 1 } : null;
    }).filter(Boolean));

  /* ------------------------------------------------------------------ state */
  function freshState() {
    return { edits: {}, quiz: {}, stage1Done: false, hints: {}, passing: {}, elapsedMs: 0, runs: 0,
      activeBug: 0, openFile: ex.entry, openStage: 1, celebrated: false, side: "task", panel: "terminal" };
  }
  let state = Object.assign(freshState(), load("state:" + slug, {}));
  let lastResults = null;
  let lastSecs = null;
  let termNote = null;   // message shown in the terminal instead of results
  const persist = () => save("state:" + slug, state);

  const currentFiles = () => Object.assign({}, ex.files, state.edits);
  const isLocked = (path) => path.startsWith("tests/") || path === "conftest.py";
  const isReadOnly = (path) => isLocked(path) || !state.stage1Done;
  const hintsUsed = () => Object.values(state.hints).reduce((a, b) => a + b, 0);
  const quizMisses = () => Object.values(state.quiz).filter((q) => !q.firstCorrect).length;
  const fixedCount = () => ex.bugs.filter((b) => state.passing[b.test]).length;

  document.title = `${ex.title} · Bug Bash`;
  $("back").innerHTML = `${ICONS.back}All exercises`;
  $("ex-title").textContent = ex.title;
  $("ex-level").textContent = ex.difficulty;
  $("ex-level").classList.add(ex.difficulty);
  $("theme").innerHTML = themeToggleHtml();
  applyTheme(document.documentElement.dataset.theme);
  $("run").innerHTML = `${ICONS.play}Run tests`;

  /* ----------------------------------------------------------------- runner */
  const runner = {
    worker: null, ready: false, pending: null, seq: 0,
    start() {
      this.ready = false;
      setPyStatus("Loading Python…", "");
      this.worker = new Worker("assets/runner-worker.js");
      this.worker.onmessage = (e) => {
        const msg = e.data;
        if (msg.type === "ready") {
          this.ready = true;
          setPyStatus("Python ready", "ready");
          $("run").disabled = false;
          if (!lastResults && !termNote) renderPanel();
        } else if (msg.type === "fatal") {
          setPyStatus("Python failed to load", "error");
          termNote = `<span class="bad">Couldn't load Pyodide: ${escapeHtml(msg.message)}</span>\nCheck your connection and reload the page.`;
          renderPanel();
        } else if (msg.type === "result" && this.pending && msg.id === this.pending.id) {
          const { resolve, timer } = this.pending;
          clearTimeout(timer);
          this.pending = null;
          resolve(msg);
        }
      };
    },
    run(files) {
      return new Promise((resolve) => {
        const id = ++this.seq;
        const timer = setTimeout(() => {
          // Probably an infinite loop: kill Python and start a fresh one.
          this.pending = null;
          this.worker.terminate();
          this.start();
          resolve({ timeout: true });
        }, 12000);
        this.pending = { id, resolve, timer };
        this.worker.postMessage({ id, files });
      });
    },
  };

  function setPyStatus(text, cls) {
    const el = $("py-status");
    el.textContent = text;
    el.className = "py-status " + cls;
  }

  /* ----------------------------------------------------------------- editor */
  const textarea = $("source");
  const highlight = $("highlight");
  const gutter = $("gutter");
  const editorBox = $("editor");

  function renderEditor() {
    const path = state.openFile;
    const text = currentFiles()[path];
    if (textarea.value !== text) textarea.value = text;
    textarea.readOnly = isReadOnly(path);
    paintCode();
    $("path").textContent = path;
    const ro = $("readonly");
    if (isLocked(path)) {
      ro.innerHTML = ICONS.lock + " Tests are read-only";
      ro.classList.remove("hidden");
    } else if (!state.stage1Done) {
      ro.innerHTML = ICONS.lock + " Editing opens after Code comprehension";
      ro.classList.remove("hidden");
    } else {
      ro.classList.add("hidden");
    }
    $("reset-file").classList.toggle("hidden", !(path in state.edits));
    updateCursor();
  }

  function paintCode() {
    const text = textarea.value;
    // A trailing newline needs a visible character or the last line collapses.
    highlight.innerHTML = highlightPython(text) + "\n ";
    const lines = text.split("\n").length;
    let nums = "";
    for (let i = 1; i <= lines; i++) nums += i + "\n";
    gutter.textContent = nums;
  }

  function updateCursor() {
    const before = textarea.value.slice(0, textarea.selectionStart);
    const line = before.split("\n").length;
    const col = before.length - before.lastIndexOf("\n");
    $("cursor").textContent = `Ln ${line}, Col ${col}`;
  }

  function onEdit() {
    const path = state.openFile;
    if (textarea.value === ex.files[path]) delete state.edits[path];
    else state.edits[path] = textarea.value;
    paintCode();
    persist();
    renderFiles();
    $("reset-file").classList.toggle("hidden", !(path in state.edits));
  }

  textarea.addEventListener("input", onEdit);
  ["keyup", "click", "select", "focus"].forEach((ev) => textarea.addEventListener(ev, updateCursor));
  textarea.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runTests();
      return;
    }
    if (textarea.readOnly) return;
    const { selectionStart: s, selectionEnd: end, value } = textarea;
    if (e.key === "Tab") {
      e.preventDefault();
      const lineStart = value.lastIndexOf("\n", s - 1) + 1;
      if (e.shiftKey) {
        const lead = value.slice(lineStart).match(/^ {1,4}/);
        if (lead) {
          textarea.setSelectionRange(lineStart, lineStart + lead[0].length);
          document.execCommand("insertText", false, "");
          textarea.setSelectionRange(Math.max(lineStart, s - lead[0].length), Math.max(lineStart, end - lead[0].length));
        }
      } else {
        document.execCommand("insertText", false, "    ");
      }
    } else if (e.key === "Enter" && !e.shiftKey && s === end) {
      e.preventDefault();
      const lineStart = value.lastIndexOf("\n", s - 1) + 1;
      const line = value.slice(lineStart, s);
      let indent = line.match(/^ */)[0];
      if (/:\s*(#.*)?$/.test(line)) indent += "    ";
      document.execCommand("insertText", false, "\n" + indent);
    }
  });

  function openFile(path, line) {
    state.openFile = path;
    persist();
    renderEditor();
    renderFiles();
    editorBox.querySelectorAll(".line-flash").forEach((el) => el.remove());
    if (line) {
      const lineHeight = parseFloat(getComputedStyle(textarea).lineHeight);
      const top = 12 + (line - 1) * lineHeight;
      const flash = document.createElement("div");
      flash.className = "line-flash";
      flash.style.top = top + "px";
      textarea.parentElement.appendChild(flash);
      editorBox.scrollTop = Math.max(0, top - editorBox.clientHeight / 3);
      setTimeout(() => flash.remove(), 2500);
    } else {
      editorBox.scrollTop = 0;
    }
  }

  $("reset-file").addEventListener("click", () => {
    if (!confirm(`Undo all your changes to ${state.openFile}?`)) return;
    delete state.edits[state.openFile];
    persist();
    renderEditor();
    renderFiles();
  });

  /* -------------------------------------------------------------- file tree */
  function renderFiles() {
    const paths = Object.keys(ex.files);
    const folders = {};
    const top = [];
    for (const p of paths) {
      const i = p.indexOf("/");
      if (i > 0) (folders[p.slice(0, i)] = folders[p.slice(0, i)] || []).push(p);
      else top.push(p);
    }
    const badge = (p) => isLocked(p) ? `<span class="lock" title="Read-only">${ICONS.lock}</span>`
      : p in state.edits ? '<span class="dot" title="Edited"></span>' : "";
    const fileBtn = (p, nested) => `
      <button class="file${nested ? " nested" : ""}${p === state.openFile ? " active" : ""}" data-path="${escapeHtml(p)}" title="${escapeHtml(p)}">
        ${ICONS.file}<span class="name">${escapeHtml(p.split("/").pop())}</span>${badge(p)}
      </button>`;
    let html = "";
    for (const name of Object.keys(folders).sort()) {
      html += `<div class="folder">${ICONS.folder}${escapeHtml(name)}</div>`;
      html += folders[name].sort().map((p) => fileBtn(p, true)).join("");
    }
    html += top.sort().map((p) => fileBtn(p, false)).join("");
    $("files").innerHTML = html;

    // Narrow screens show the files as a strip above the editor instead.
    $("file-strip").innerHTML = [...top.sort(), ...Object.values(folders).flat().sort()].map((p) =>
      `<button class="${p === state.openFile ? "on" : ""}" data-path="${escapeHtml(p)}">${escapeHtml(p.split("/").pop())}${p in state.edits ? " •" : ""}</button>`).join("");
  }

  for (const id of ["files", "file-strip"]) {
    $(id).addEventListener("click", (e) => {
      const btn = e.target.closest("[data-path]");
      if (btn) openFile(btn.dataset.path);
    });
  }

  /* -------------------------------------------------------- left: tabs */
  function renderSide() {
    $("tab-task").innerHTML = `${ICONS.task}Task`;
    $("tab-steps").innerHTML = `${ICONS.steps}Steps <span class="badge">${state.stage1Done ? `${fixedCount()}/${ex.bugs.length} fixed` : "1 of 2"}</span>`;
    $("tab-task").classList.toggle("on", state.side === "task");
    $("tab-steps").classList.toggle("on", state.side === "steps");
    $("side-body").innerHTML = state.side === "task" ? taskBody() : stagesBody();
  }

  function taskBody() {
    const s = ex.spec;
    const files = Object.keys(ex.files).filter((p) => !isLocked(p)).sort();
    return `<div class="spec">
      <h2>Task</h2>
      <p>${inlineMd(s.task)}</p>
      <h2>Rules the code must follow</h2>
      <ol>${s.rules.map((r) => `<li>${inlineMd(r)}</li>`).join("")}</ol>
      <h2>Example</h2>
      <pre>${highlightPython(s.example.call)}\n<span class="tok-com"># -&gt; ${escapeHtml(s.example.result)}</span></pre>
      <h2>Files</h2>
      <table class="files-table">
        ${files.map((p) => `<tr><td><a data-open="${escapeHtml(p)}">${escapeHtml(p)}</a></td><td class="muted">${inlineMd(s.files[p] || "")}</td></tr>`).join("")}
        ${TEST_FILES.map((p) => `<tr><td><a data-open="${escapeHtml(p)}">${escapeHtml(p)}</a></td><td class="muted">The tests (read-only): ${ALL_TESTS.filter((t) => t.file === p).length} of them, ${ex.bugs.length} failing</td></tr>`).join("")}
      </table>
      <h2>Done when</h2>
      <div class="done-when">Every test passes, with the tests unchanged. There ${ex.bugs.length === 1 ? "is 1 bug" : `are ${ex.bugs.length} bugs`}, each with its own failing test. Fix the cause in the source, then run the whole suite. Start with <b>Steps</b> → Code comprehension.</div>
    </div>`;
  }

  function stagesBody() {
    const s1Open = state.openStage === 1;
    const s2Open = state.openStage === 2 && state.stage1Done;
    const allFixed = fixedCount() === ex.bugs.length;
    return `
      <div class="stage ${s1Open ? "open" : ""} ${state.stage1Done ? "done" : ""}" data-stage="1">
        <div class="stage-head">
          <span class="stage-num">${state.stage1Done ? "✓" : "1"}</span>
          <span class="stage-title">Code comprehension <small>5 min</small></span>
          <span class="chev">${ICONS.chev}</span>
          <span class="stage-sub">Read the project, then answer ${ex.quiz.length} questions</span>
        </div>
        <div class="stage-body">${stage1Body()}</div>
      </div>
      <div class="stage ${s2Open ? "open" : ""} ${state.stage1Done ? "" : "locked"} ${allFixed ? "done" : ""}" data-stage="2">
        <div class="stage-head">
          <span class="stage-num">${allFixed ? "✓" : "2"}</span>
          <span class="stage-title">Fix ${ex.bugs.length === 1 ? "a bug" : ex.bugs.length + " bugs"} <small>${ex.minutes} min</small></span>
          <span class="chev">${ICONS.chev}</span>
          <span class="stage-sub">Hints available · ${fixedCount()} of ${ex.bugs.length} fixed</span>
        </div>
        ${state.stage1Done ? `<div class="stage-body">${stage2Body()}</div>`
          : `<div class="locked-note">${ICONS.lock}<span>Opens after Code comprehension. Hints are available in this stage.</span></div>`}
      </div>`;
  }

  function stage1Body() {
    const questions = ex.quiz.map((q, qi) => {
      const answer = state.quiz[qi];
      const solved = answer && answer.choice === q.answer;
      const opts = q.options.map((opt, oi) => {
        let cls = "option";
        if (answer && answer.tried && answer.tried.includes(oi)) cls += oi === q.answer ? " right" : " wrong";
        return `<button class="${cls}" data-q="${qi}" data-o="${oi}" ${solved ? "disabled" : ""}>${inlineMd(opt)}</button>`;
      }).join("");
      return `<div class="question"><div class="q">${qi + 1}. ${inlineMd(q.q)}</div>${opts}
        ${solved ? `<div class="q-explain">${inlineMd(q.explain)}</div>` : ""}</div>`;
    }).join("");
    return `<p class="brief">${inlineMd(ex.brief)}</p>${questions}
      ${state.stage1Done ? "" : '<p class="muted" style="font-size:13px">Browse the files while you answer. Editing unlocks once every question is answered.</p>'}`;
  }

  function stage2Body() {
    const tabs = ex.bugs.map((b, i) => `
      <button class="bug-tab ${i === state.activeBug ? "active" : ""} ${state.passing[b.test] ? "fixed" : ""}" data-bug="${i}">
        <span class="ring"></span>Bug ${i + 1}</button>`).join("");
    const bug = ex.bugs[state.activeBug];
    const used = state.hints[state.activeBug] || 0;
    const hints = bug.hints.slice(0, used).map((h, i) => `<div class="hint"><b>Hint ${i + 1}.</b> ${inlineMd(h)}</div>`).join("");
    let status = '<div class="status-line muted">○ Not run yet. Run the tests to reproduce it.</div>';
    if (lastResults) {
      const r = lastResults.find((t) => t.name === bug.test);
      status = r && r.status === "passed"
        ? `<div class="status-line pass">✓ <code>${bug.test}</code> passes</div>`
        : `<div class="status-line fail">✗ <code>${bug.test}</code> is failing</div>`;
    } else if (state.passing[bug.test]) {
      status = `<div class="status-line pass">✓ <code>${bug.test}</code> passed on your last run</div>`;
    }
    return `
      <div class="bug-tabs">${tabs}</div>
      <div class="bug">
        <h3>${escapeHtml(bug.title)}</h3>
        <p>${inlineMd(bug.description)}</p>
        ${status}
        <div class="bug-actions">
          <button class="btn small" data-action="open-test">Open the test</button>
          <button class="btn small" data-action="hint" ${used >= bug.hints.length || state.passing[bug.test] ? "disabled" : ""}>
            💡 ${used ? "Another hint" : "Get a hint"} (${used}/${bug.hints.length})</button>
        </div>
        ${hints}
        ${state.passing[bug.test] ? `<div class="explain"><b>Fixed.</b> ${inlineMd(bug.explain)}</div>` : ""}
      </div>
      <div class="checklist">
        <h4>Approach</h4>
        <ol>
          <li>Reproduce: run the tests and read the failure.</li>
          <li>Read the test to learn the intended behaviour.</li>
          <li>Follow the traceback into the source and form a hypothesis.</li>
          <li>Fix the root cause with the smallest general change.</li>
          <li>Re-run <em>all</em> the tests to check nothing else broke.</li>
        </ol>
      </div>`;
  }

  function openTest(name) {
    const t = ALL_TESTS.find((x) => x.name === name);
    if (t) openFile(t.file, t.line);
  }

  $("side").addEventListener("click", (e) => {
    const tabBtn = e.target.closest("[data-side]");
    if (tabBtn) {
      state.side = tabBtn.dataset.side;
      persist();
      return renderSide();
    }
    const link = e.target.closest("[data-open]");
    if (link) return openFile(link.dataset.open);
    const opt = e.target.closest(".option");
    if (opt && !opt.disabled) return answerQuiz(+opt.dataset.q, +opt.dataset.o);
    const tab = e.target.closest(".bug-tab");
    if (tab) {
      state.activeBug = +tab.dataset.bug;
      persist();
      return renderSide();
    }
    const action = e.target.closest("[data-action]");
    if (action) {
      const bug = ex.bugs[state.activeBug];
      if (action.dataset.action === "hint") {
        state.hints[state.activeBug] = Math.min(bug.hints.length, (state.hints[state.activeBug] || 0) + 1);
        persist();
        renderSide();
      } else if (action.dataset.action === "open-test") {
        openTest(bug.test);
      }
      return;
    }
    const head = e.target.closest(".stage-head");
    if (head) {
      const n = +head.parentElement.dataset.stage;
      if (n === 2 && !state.stage1Done) return;
      state.openStage = state.openStage === n ? 0 : n;
      persist();
      renderSide();
    }
  });

  function answerQuiz(qi, oi) {
    const q = ex.quiz[qi];
    const entry = state.quiz[qi] || { tried: [], firstCorrect: oi === q.answer };
    if (!entry.tried.includes(oi)) entry.tried.push(oi);
    entry.choice = oi;
    state.quiz[qi] = entry;
    const allSolved = ex.quiz.every((qq, i) => state.quiz[i] && state.quiz[i].choice === qq.answer);
    if (allSolved && !state.stage1Done) {
      state.stage1Done = true;
      setTimeout(() => {
        state.openStage = 2;
        persist();
        renderSide();
        renderEditor();
      }, 1200);
    }
    persist();
    renderSide();
  }

  /* --------------------------------------------------------- bottom panel */
  function renderPanel() {
    document.querySelectorAll("[data-panel]").forEach((b) => b.classList.toggle("on", b.dataset.panel === state.panel));
    const results = lastResults || [];
    const passed = results.filter((r) => r.status === "passed").length;
    const failed = results.length - passed;
    $("tests-count").textContent = lastResults ? `${passed}/${results.length}` : ALL_TESTS.length;
    $("summary").innerHTML = lastResults
      ? `${failed ? `<span class="f">${failed} failed</span>, ` : ""}<span class="p">${passed} passed</span> <span class="muted">in ${lastSecs}s</span>`
      : "";
    $("status-tests").textContent = lastResults ? `${passed} passed, ${failed} failed` : "Tests not run";
    $("panel-body").innerHTML = state.panel === "tests" ? testsView() : terminalView();
  }

  function terminalView() {
    if (termNote) return `<pre class="term">${termNote}</pre>`;
    if (!lastResults) {
      return `<pre class="term"><span class="prompt">$</span> ${runner.ready
        ? "Ready. Press <b>Run tests</b> (or Ctrl/⌘ + Enter)."
        : '<span class="dim">Loading Python 3.12 (Pyodide)… the first load is about 10 MB.</span>'}</pre>`;
    }
    const progress = lastResults.map((r) => r.status === "passed" ? '<span class="ok">.</span>' : '<span class="bad">F</span>').join("");
    const failures = lastResults.filter((r) => r.status !== "passed");
    let out = `<span class="prompt">$</span> python -m pytest -q\n${progress} <span class="dim">[100%]</span>\n`;
    if (failures.length) {
      out += `\n<span class="bad">${"=".repeat(24)} FAILURES ${"=".repeat(24)}</span>`;
      for (const r of failures) {
        const bugIdx = BUG_TESTS.get(r.name);
        const label = bugIdx !== undefined ? ` <span class="dim">(Bug ${bugIdx + 1})</span>` : ' <span class="warn">(was passing before your change)</span>';
        out += `\n\n<span class="sec">___ ${escapeHtml(r.name)} ___</span>${label}\n`;
        for (const f of r.frames || []) {
          out += `<a class="frame" data-file="${escapeHtml(f.file)}" data-line="${f.line}">${escapeHtml(f.file)}:${f.line}</a> <span class="dim">in ${escapeHtml(f.func)}</span>\n    ${escapeHtml(f.code)}\n`;
        }
        out += `<span class="msg">${escapeHtml(r.message || "")}</span>\n`;
        if (r.stdout) out += `<span class="dim">--- captured output ---\n${escapeHtml(r.stdout)}</span>`;
      }
    }
    const tail = `${failures.length ? `${failures.length} failed, ` : ""}${lastResults.length - failures.length} passed in ${lastSecs}s`;
    out += `\n<span class="${failures.length ? "bad" : "ok"}">${"=".repeat(10)} ${tail} ${"=".repeat(10)}</span>`;
    return `<pre class="term">${out}</pre>`;
  }

  function testsView() {
    const byName = new Map((lastResults || []).map((r) => [r.name, r]));
    return `<ul class="tests-list">${ALL_TESTS.map((t) => {
      const r = byName.get(t.name);
      const st = !r ? '<span class="st not">○</span>' : r.status === "passed" ? '<span class="st pass">✓</span>' : '<span class="st fail">✗</span>';
      const bugIdx = BUG_TESTS.get(t.name);
      let tag = !r ? '<span class="state">not run</span>' : "";
      if (bugIdx !== undefined) tag = `<span class="tag bug">Bug ${bugIdx + 1}</span>`;
      else if (r && r.status !== "passed") tag = '<span class="tag regress">was passing</span>';
      return `<li data-test="${t.name}" title="Open ${escapeHtml(t.file)}:${t.line}">${st}<span class="name">${t.name}</span>${tag}</li>`;
    }).join("")}</ul>`;
  }

  $("panel").addEventListener("click", (e) => {
    const tab = e.target.closest("[data-panel]");
    if (tab) {
      state.panel = tab.dataset.panel;
      persist();
      return renderPanel();
    }
    const link = e.target.closest("a.frame");
    if (link) return openFile(link.dataset.file, +link.dataset.line);
    const row = e.target.closest("[data-test]");
    if (row) openTest(row.dataset.test);
  });

  /* ------------------------------------------------------------- running */
  async function runTests() {
    if (!runner.ready || runner.pending) return;
    const btn = $("run");
    btn.disabled = true;
    btn.textContent = "Running…";
    const t0 = performance.now();
    const msg = await runner.run(currentFiles());
    lastSecs = ((performance.now() - t0) / 1000).toFixed(2);
    btn.innerHTML = `${ICONS.play}Run tests`;
    btn.disabled = !runner.ready;
    state.runs += 1;
    markActive();

    if (msg.timeout) {
      termNote = '<span class="bad">Timed out.</span> The tests ran for more than 12 seconds and were stopped.\nIs there an infinite loop? Python is restarting…';
      state.panel = "terminal";
      persist();
      return renderPanel();
    }
    if (msg.error) {
      termNote = `<span class="bad">${escapeHtml(msg.error)}</span>`;
      state.panel = "terminal";
      persist();
      return renderPanel();
    }
    termNote = null;
    lastResults = msg.results;
    for (const b of ex.bugs) {
      const r = lastResults.find((t) => t.name === b.test);
      state.passing[b.test] = !!(r && r.status === "passed");
    }
    persist();
    renderPanel();
    renderSide();

    const allPass = lastResults.length > 0 && lastResults.every((r) => r.status === "passed");
    if (allPass && !state.celebrated) showReport(true);
  }

  $("run").addEventListener("click", runTests);
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && e.target !== textarea) {
      e.preventDefault();
      runTests();
    }
  });

  /* ------------------------------------------------------------ resizing */
  const layoutEl = $("layout");
  const mainEl = $("main");
  const sizes = Object.assign({ left: 380, files: 220, panel: 0 }, load("layout", {}));
  function applySizes() {
    layoutEl.style.setProperty("--left", sizes.left + "px");
    layoutEl.style.setProperty("--files", sizes.files + "px");
    if (sizes.panel) mainEl.style.setProperty("--panel-h", sizes.panel + "px");
  }
  applySizes();

  document.querySelectorAll("[data-resize]").forEach((handle) => {
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      handle.classList.add("drag");
      const which = handle.dataset.resize;
      const startX = e.clientX, startY = e.clientY;
      const start = which === "panel" ? $("panel").getBoundingClientRect().height : sizes[which];
      const move = (ev) => {
        if (which === "panel") {
          const max = mainEl.getBoundingClientRect().height - 140;
          sizes.panel = Math.round(Math.min(max, Math.max(90, start - (ev.clientY - startY))));
        } else {
          const max = which === "left" ? window.innerWidth * 0.5 : 360;
          sizes[which] = Math.round(Math.min(max, Math.max(which === "left" ? 280 : 150, start + ev.clientX - startX)));
        }
        applySizes();
      };
      const up = () => {
        handle.classList.remove("drag");
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        save("layout", sizes);
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
    });
    handle.addEventListener("dblclick", () => {
      Object.assign(sizes, { left: 380, files: 220, panel: 0 });
      mainEl.style.removeProperty("--panel-h");
      applySizes();
      save("layout", sizes);
    });
  });

  /* ------------------------------------------------------------------ timer */
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    if (!document.hidden && !$("modal").classList.contains("visible")) state.elapsedMs += now - lastTick;
    lastTick = now;
    const t = $("timer");
    t.textContent = formatTime(state.elapsedMs);
    t.classList.toggle("over", state.elapsedMs > ex.minutes * 60000);
    if (Math.floor(state.elapsedMs / 1000) % 5 === 0) persist();
  }, 1000);
  window.addEventListener("beforeunload", persist);

  /* ----------------------------------------------------------------- report */
  function showReport(auto) {
    const fixed = fixedCount();
    const total = ex.bugs.length;
    const result = rate({ fixed, total, hints: hintsUsed(), quizMisses: quizMisses(), ms: state.elapsedMs, minutes: ex.minutes });
    const attempts = load("attempts:" + slug, []);
    attempts.push({ rating: result.rating, score: result.score, date: new Date().toISOString(), ms: state.elapsedMs, fixed, total, hints: hintsUsed() });
    save("attempts:" + slug, attempts.slice(-20));
    if (auto) state.celebrated = true;
    persist();
    markActive();

    const modal = $("modal");
    modal.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <h2>${auto ? "All tests pass 🎉" : "Round report"}</h2>
        <div class="muted">${escapeHtml(ex.title)} · ${ex.difficulty}</div>
        <div class="big-rating ${ratingClass(result.rating)}">${result.rating}</div>
        <div class="muted">Score ${result.score} / 100</div>
        <div class="stats">
          <div class="stat"><b>${fixed}/${total}</b><span>bugs fixed</span></div>
          <div class="stat"><b>${formatTime(state.elapsedMs)}</b><span>of ~${ex.minutes}:00</span></div>
          <div class="stat"><b>${hintsUsed()}</b><span>hints used</span></div>
        </div>
        <ul class="breakdown">${result.parts.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}<li>${state.runs} test run${state.runs === 1 ? "" : "s"}</li></ul>
        ${fixed < total ? `<p class="muted" style="font-size:14px">Still open: ${ex.bugs.filter((b) => !state.passing[b.test]).map((b) => `<code>${b.test}</code>`).join(", ")}</p>` : ""}
        <div class="modal-actions">
          <button class="btn ghost" data-m="close">Keep working</button>
          <button class="btn" data-m="again">Try again</button>
          <a class="btn primary" href="index.html">All exercises</a>
        </div>
      </div>`;
    modal.classList.remove("hidden");
    modal.classList.add("visible");
  }

  $("modal").addEventListener("click", (e) => {
    const b = e.target.closest("[data-m]");
    if (!b && e.target !== $("modal")) return;
    if (b && b.dataset.m === "again") return restart(true);
    $("modal").classList.add("hidden");
    $("modal").classList.remove("visible");
  });

  $("finish").addEventListener("click", () => showReport(false));

  function restart(skipConfirm) {
    if (!skipConfirm && !confirm("Start this exercise over? Your edits, hints and timer will be reset.")) return;
    remove("state:" + slug);
    location.reload();
  }
  $("restart").addEventListener("click", () => restart(false));

  /* ------------------------------------------------------------------- boot */
  if (!(state.openFile in ex.files)) state.openFile = ex.entry;
  renderFiles();
  renderEditor();
  renderSide();
  renderPanel();
  $("timer").textContent = formatTime(state.elapsedMs);
  runner.start();
})();
