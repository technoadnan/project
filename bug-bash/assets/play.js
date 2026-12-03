(function () {
  const { load, save, remove, escapeHtml, inlineMd, formatTime, rate, ratingClass, highlightPython } = window.BugBash;
  const $ = (id) => document.getElementById(id);

  const slug = new URLSearchParams(location.search).get("ex");
  const ex = window.BUG_BASH_EXERCISES.find((e) => e.slug === slug);
  if (!ex) {
    location.replace("index.html");
    return;
  }

  const BUG_TESTS = new Map(ex.bugs.map((b, i) => [b.test, i]));
  const ICON_FILE = '<svg class="icon" viewBox="0 0 16 16" fill="currentColor"><path d="M3.75 1.5a.25.25 0 0 0-.25.25v12.5c0 .14.11.25.25.25h8.5a.25.25 0 0 0 .25-.25V6H9.75A1.75 1.75 0 0 1 8 4.25V1.5Zm5.75.56v2.19c0 .14.11.25.25.25h2.19ZM2 1.75C2 .78 2.78 0 3.75 0h5.09c.46 0 .9.18 1.23.51l3.42 3.42c.33.33.51.77.51 1.23v9.09A1.75 1.75 0 0 1 12.25 16h-8.5A1.75 1.75 0 0 1 2 14.25Z"/></svg>';
  const ICON_FOLDER = '<svg class="icon" viewBox="0 0 16 16" fill="currentColor"><path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.22.78 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1Zm-.25 1.75c0-.14.11-.25.25-.25H5c.08 0 .15.04.2.1l.9 1.2c.33.44.85.7 1.4.7h6.75c.14 0 .25.11.25.25v8.5a.25.25 0 0 1-.25.25H1.75a.25.25 0 0 1-.25-.25Z"/></svg>';
  const ICON_LOCK = '<svg class="icon" viewBox="0 0 16 16" fill="currentColor"><path d="M4 4a4 4 0 0 1 8 0v2h.25c.97 0 1.75.78 1.75 1.75v5.5A1.75 1.75 0 0 1 12.25 15h-8.5A1.75 1.75 0 0 1 2 13.25v-5.5C2 6.78 2.78 6 3.75 6H4Zm8.25 3.5h-8.5a.25.25 0 0 0-.25.25v5.5c0 .14.11.25.25.25h8.5a.25.25 0 0 0 .25-.25v-5.5a.25.25 0 0 0-.25-.25ZM10.5 6V4a2.5 2.5 0 1 0-5 0v2Z"/></svg>';

  /* ------------------------------------------------------------------ state */
  function freshState() {
    return { edits: {}, quiz: {}, stage1Done: false, hints: {}, passing: {}, elapsedMs: 0, runs: 0,
      activeBug: 0, openFile: ex.entry, openStage: 1, celebrated: false };
  }
  let state = Object.assign(freshState(), load("state:" + slug, {}));
  let lastResults = null;
  const persist = () => save("state:" + slug, state);

  const currentFiles = () => Object.assign({}, ex.files, state.edits);
  const isLocked = (path) => path.startsWith("tests/") || path === "conftest.py";
  const isReadOnly = (path) => isLocked(path) || !state.stage1Done;
  const hintsUsed = () => Object.values(state.hints).reduce((a, b) => a + b, 0);
  const quizMisses = () => Object.values(state.quiz).filter((q) => !q.firstCorrect).length;
  const fixedCount = () => ex.bugs.filter((b) => state.passing[b.test]).length;

  document.title = `${ex.title} · Bug Bash`;
  $("ex-title").textContent = ex.title;
  $("ex-level").textContent = ex.difficulty;
  $("ex-level").classList.add(ex.difficulty);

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
        } else if (msg.type === "fatal") {
          setPyStatus("Python failed to load", "error");
          $("results").innerHTML = `<div class="empty-out">Couldn't load Pyodide: ${escapeHtml(msg.message)}. Check your connection and reload.</div>`;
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
      ro.innerHTML = ICON_LOCK + " Tests are read-only";
      ro.classList.remove("hidden");
    } else if (!state.stage1Done) {
      ro.innerHTML = ICON_LOCK + " Editing opens after Code comprehension";
      ro.classList.remove("hidden");
    } else {
      ro.classList.add("hidden");
    }
    $("reset-file").classList.toggle("hidden", !(path in state.edits));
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
    const fileBtn = (p, nested) => `
      <button class="file${nested ? " nested" : ""}${p === state.openFile ? " active" : ""}" data-path="${escapeHtml(p)}">
        ${ICON_FILE}<span>${escapeHtml(p.split("/").pop())}</span>
        ${isLocked(p) ? `<span class="lock" title="Read-only">${ICON_LOCK}</span>` : p in state.edits ? '<span class="dot" title="Edited"></span>' : ""}
      </button>`;
    let html = "";
    for (const name of Object.keys(folders).sort()) {
      html += `<div class="folder">${ICON_FOLDER}${escapeHtml(name)}</div>`;
      html += folders[name].sort().map((p) => fileBtn(p, true)).join("");
    }
    html += top.sort().map((p) => fileBtn(p, false)).join("");
    $("files").innerHTML = html;
  }

  $("files").addEventListener("click", (e) => {
    const btn = e.target.closest(".file");
    if (btn) openFile(btn.dataset.path);
  });

  /* ----------------------------------------------------------------- stages */
  function renderStages() {
    const s1Open = state.openStage === 1;
    const s2Open = state.openStage === 2 && state.stage1Done;
    $("stages").innerHTML = `
      <div class="stage ${s1Open ? "open" : ""} ${state.stage1Done ? "done" : ""}" data-stage="1">
        <div class="stage-head">
          <span class="stage-num">${state.stage1Done ? "✓" : "1"}</span>
          <span class="stage-title">Code comprehension <small>5 min</small></span>
          <span class="chev">⌃</span>
          <span class="stage-sub">Read the project, then answer ${ex.quiz.length} questions</span>
        </div>
        <div class="stage-body">${stage1Body()}</div>
      </div>
      <div class="stage ${s2Open ? "open" : ""} ${state.stage1Done ? "" : "locked"} ${fixedCount() === ex.bugs.length ? "done" : ""}" data-stage="2">
        <div class="stage-head">
          <span class="stage-num">${fixedCount() === ex.bugs.length ? "✓" : "2"}</span>
          <span class="stage-title">Fix ${ex.bugs.length === 1 ? "a bug" : ex.bugs.length + " bugs"} <small>${ex.minutes} min</small></span>
          <span class="chev">⌃</span>
          <span class="stage-sub">Hints available · ${fixedCount()} of ${ex.bugs.length} fixed</span>
        </div>
        <div class="stage-body">${state.stage1Done ? stage2Body() : ""}</div>
        ${state.stage1Done ? "" : `<div class="stage-body" style="display:block;padding-top:0"><div class="locked-note">${ICON_LOCK} Opens after Code comprehension. Hints are available in this stage.</div></div>`}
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
      ${state.stage1Done ? "" : '<p class="muted" style="font-size:13px">Browse the files on the right while you answer. Editing unlocks once every question is answered.</p>'}`;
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

  $("stages").addEventListener("click", (e) => {
    const opt = e.target.closest(".option");
    if (opt && !opt.disabled) return answerQuiz(+opt.dataset.q, +opt.dataset.o);
    const tab = e.target.closest(".bug-tab");
    if (tab) {
      state.activeBug = +tab.dataset.bug;
      persist();
      return renderStages();
    }
    const action = e.target.closest("[data-action]");
    if (action) {
      const bug = ex.bugs[state.activeBug];
      if (action.dataset.action === "hint") {
        state.hints[state.activeBug] = Math.min(bug.hints.length, (state.hints[state.activeBug] || 0) + 1);
        persist();
        renderStages();
      } else if (action.dataset.action === "open-test") {
        const testFile = Object.keys(ex.files).find((p) => p.startsWith("tests/") && new RegExp(`def ${bug.test}\\(`).test(ex.files[p]));
        if (testFile) {
          const line = ex.files[testFile].split("\n").findIndex((l) => l.startsWith(`def ${bug.test}(`)) + 1;
          openFile(testFile, line);
        }
      }
      return;
    }
    const head = e.target.closest(".stage-head");
    if (head) {
      const n = +head.parentElement.dataset.stage;
      if (n === 2 && !state.stage1Done) return;
      state.openStage = state.openStage === n ? 0 : n;
      persist();
      renderStages();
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
        renderStages();
        renderEditor();
      }, 1200);
    }
    persist();
    renderStages();
  }

  /* ------------------------------------------------------------- running */
  async function runTests() {
    if (!runner.ready || runner.pending) return;
    const btn = $("run");
    btn.disabled = true;
    btn.textContent = "Running…";
    $("summary").textContent = "";
    const t0 = performance.now();
    const msg = await runner.run(currentFiles());
    const secs = ((performance.now() - t0) / 1000).toFixed(2);
    btn.textContent = "▶ Run tests";
    btn.disabled = !runner.ready;
    state.runs += 1;

    if (msg.timeout) {
      $("summary").innerHTML = '<span class="f">Timed out</span>';
      $("results").innerHTML = '<div class="empty-out">The tests ran for more than 12 seconds and were stopped. Is there an infinite loop? Python is restarting…</div>';
      persist();
      return;
    }
    if (msg.error) {
      $("results").innerHTML = `<div class="failure"><span class="msg">${escapeHtml(msg.error)}</span></div>`;
      persist();
      return;
    }
    lastResults = msg.results;
    for (const b of ex.bugs) {
      const r = lastResults.find((t) => t.name === b.test);
      state.passing[b.test] = !!(r && r.status === "passed");
    }
    persist();
    renderResults(secs);
    renderStages();

    const allPass = lastResults.length > 0 && lastResults.every((r) => r.status === "passed");
    if (allPass && !state.celebrated) showReport(true);
  }

  function renderResults(secs) {
    const passed = lastResults.filter((r) => r.status === "passed").length;
    const failed = lastResults.length - passed;
    $("summary").innerHTML = `${failed ? `<span class="f">${failed} failed</span>, ` : ""}<span class="p">${passed} passed</span> <span class="muted">in ${secs}s</span>`;

    const order = (r) => (r.status === "passed" ? 1 : 0);
    const rows = [...lastResults].sort((a, b) => order(a) - order(b)).map((r) => {
      const bugIdx = BUG_TESTS.get(r.name);
      let tag = bugIdx !== undefined ? `<span class="tag">Bug ${bugIdx + 1}</span>` : "";
      if (bugIdx === undefined && r.status !== "passed") tag = '<span class="tag regress">was passing</span>';
      const mark = r.status === "passed" ? "✓" : "✗";
      let body = "";
      if (r.status !== "passed") {
        const frames = (r.frames || []).map((f) =>
          `  <a class="frame" data-file="${escapeHtml(f.file)}" data-line="${f.line}">${escapeHtml(f.file)}:${f.line}</a> in ${escapeHtml(f.func)}\n      ${escapeHtml(f.code)}`).join("\n");
        body = `<div class="failure">${frames ? "Traceback (most recent call last):\n" + frames + "\n\n" : ""}<span class="msg">${escapeHtml(r.message || "")}</span>${r.stdout ? `\n\n<span class="stdout">--- printed output ---\n${escapeHtml(r.stdout)}</span>` : ""}</div>`;
      }
      return `<details class="test-row ${r.status}" ${r.status !== "passed" ? "open" : ""}>
        <summary><span class="mark">${mark}</span>${escapeHtml(r.name)} ${tag}</summary>${body}</details>`;
    });
    $("results").innerHTML = rows.join("") || '<div class="empty-out">No tests found.</div>';
  }

  $("results").addEventListener("click", (e) => {
    const link = e.target.closest("a.frame");
    if (link) openFile(link.dataset.file, +link.dataset.line);
    const sum = e.target.closest(".test-row.passed > summary");
    if (sum) e.preventDefault();
  });

  $("run").addEventListener("click", runTests);
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && e.target !== textarea) {
      e.preventDefault();
      runTests();
    }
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
  renderStages();
  $("timer").textContent = formatTime(state.elapsedMs);
  runner.start();
})();
