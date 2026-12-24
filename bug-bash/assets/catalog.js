(function () {
  const { load, escapeHtml, inlineMd, ratingClass, highlightPython, themeToggleHtml, applyTheme, ICONS, today } = window.BugBash;
  const exercises = window.BUG_BASH_EXERCISES;
  const TIERS = [["easy", "Easy", ICONS.leaf], ["medium", "Medium", ICONS.bolt], ["hard", "Hard", ICONS.flame]];
  const totalBugs = exercises.reduce((n, e) => n + e.bugs.length, 0);
  const CHIPS = ["off-by-one", "boundary", "mutable default", "float money", "BFS vs DFS", "identity vs equality", "rounding", "midnight wrap"];
  const TIPS = [
    "Run the failing test before you change anything. Reproduce first.",
    "Read the test: it tells you what the code is supposed to do.",
    "Fix the cause, not the symptom. Never special-case the test input.",
    "Re-run the whole suite after every fix. A new red test costs more than an old one.",
    "Say your hypothesis out loud, then check it. Interviewers grade the method.",
  ];
  /* Generic examples for the hero card. They are not answers to any exercise. */
  const DEMOS = [
    { file: "recent.py", pattern: "Off-by-one", lines: [4, 5],
      code: 'def last_n(items, n):\n    """Newest n items."""\n    out = []\n    for i in range(len(items) - n,\n                   len(items) - 1):\n        out.append(items[i])\n    return out',
      text: "range() stops before its end value, so the newest item never makes it into the result.",
      test: "assert last_n([1, 2, 3], 2) == [2, 3]\n  left: [2]" },
    { file: "tags.py", pattern: "Mutable default", lines: [1, 2],
      code: 'def add_tag(tag, tags=[]):\n    tags.append(tag)\n    return tags\n\nfirst = add_tag("urgent")\nsecond = add_tag("billing")',
      text: "The default list is built once, when def runs, and every call without tags shares it.",
      test: "assert second == [\"billing\"]\n  left: ['urgent', 'billing']" },
    { file: "route.py", pattern: "BFS vs DFS", lines: [5],
      code: 'def fewest_steps(g, start, goal):\n    queue = deque([(start, 0)])\n    seen = {start}\n    while queue:\n        node, steps = queue.pop()\n        if node == goal:\n            return steps\n        for nxt in g[node] - seen:\n            seen.add(nxt)\n            queue.append((nxt, steps+1))',
      text: "pop() takes the newest entry, so the search runs depth-first and returns whichever route it finishes first.",
      test: "assert fewest_steps(city, \"A\", \"D\") == 2\n  left: 5" },
  ];

  const attemptsOf = (slug) => load("attempts:" + slug, []);
  const stateOf = (slug) => load("state:" + slug, null);
  const isDone = (slug) => attemptsOf(slug).some((a) => a.fixed === a.total);
  const lastAttempt = (slug) => attemptsOf(slug).slice(-1)[0] || null;
  const fixedIn = (ex) => {
    const st = stateOf(ex.slug);
    return st && st.passing ? ex.bugs.filter((b) => st.passing[b.test]).length : 0;
  };

  let tier = "all";
  let query = "";

  /* ----------------------------------------------------------- sidebar */
  function renderSidebar() {
    const now = new Date();
    const date = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    const hour = now.getHours();
    const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    const count = (k) => exercises.filter((e) => e.difficulty === k).length;
    document.getElementById("sidebar").innerHTML = `
      <a class="brand" href="index.html"><span class="logo">${ICONS.bug}</span>Bug Bash</a>
      <div class="card welcome">
        <div class="welcome-top"><span class="avatar">🐞</span>${themeToggleHtml()}</div>
        <small>${escapeHtml(date)}</small>
        <h2>${greet}.<br>Ready to squash some bugs?</h2>
      </div>
      <nav class="card nav" aria-label="Exercises">
        <a href="#" data-tier="all" class="on">${ICONS.grid}All exercises<span class="count">${exercises.length}</span></a>
        ${TIERS.map(([k, label, icon]) => `<a href="#" data-tier="${k}">${icon}${label}<span class="count">${count(k)}</span></a>`).join("")}
        <a href="#patterns">${ICONS.shape}Bug patterns</a>
        <a href="#how">${ICONS.book}How it works</a>
      </nav>
      <div class="tip"><b>${ICONS.spark}Interview tip</b><p id="tip">${TIPS[0]}</p></div>`;
    applyTheme(document.documentElement.dataset.theme);
    let i = 0;
    setInterval(() => {
      const el = document.getElementById("tip");
      el.style.opacity = 0;
      setTimeout(() => { i = (i + 1) % TIPS.length; el.textContent = TIPS[i]; el.style.opacity = 1; }, 300);
    }, 7000);
  }

  /* -------------------------------------------------------------- main */
  function renderMain() {
    document.getElementById("dash").innerHTML = `
      <div class="dash-top">
        <span class="chip-btn">${ICONS.calendar}This week</span>
        <span class="spacer"></span>
        <span class="muted" style="font-size:13.5px">${exercises.length} exercises · ${totalBugs} bugs · runs in your browser</span>
      </div>
      <section class="hero">
        <div>
          <h1>Which <em>bug</em><br>is it?</h1>
          <p>Type a bug pattern or a topic from the problem.</p>
          <label class="search">${ICONS.search}<span class="sr-only">Search exercises</span>
            <input id="q" type="search" placeholder="off-by-one, rounding, waitlist…" autocomplete="off"></label>
          <div class="chips" id="chips">${CHIPS.map((c) => `<button class="chip" data-chip="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join("")}</div>
        </div>
        <div class="code-card" id="demo"></div>
      </section>
      <section class="bento" id="bento"></section>
      <div id="list"></div>
      <section class="info-grid">
        <div class="card info-card" id="how">
          <h3>How a round works</h3>
          <ol>
            <li><strong>Read the task.</strong> Each project comes with a spec: what it should do, rule by rule.</li>
            <li><strong>Code comprehension.</strong> Answer a few questions about how the code works. Editing unlocks after.</li>
            <li><strong>Fix the bugs.</strong> Each bug has one failing test. Find the root cause in the source; the tests are locked.</li>
            <li><strong>Report.</strong> A rating from bugs fixed, hints used, first-try answers and time.</li>
          </ol>
        </div>
        <div class="card info-card">
          <h3>What interviewers look for</h3>
          <ul>
            <li><strong>Reproduce first:</strong> run the failing test before touching code.</li>
            <li><strong>Read with intent:</strong> start from the failing test and its traceback.</li>
            <li><strong>Root cause, not symptom:</strong> a small, general fix.</li>
            <li><strong>Re-run everything:</strong> a fix that breaks another test counts against you.</li>
            <li><strong>With AI tools:</strong> what's graded is how you check and explain the output.</li>
          </ul>
        </div>
        <div class="card info-card" id="patterns">
          <h3>Bug patterns you'll meet</h3>
          <ul>
            ${TIERS.map(([k, label]) => {
              const pats = [...new Set(exercises.filter((e) => e.difficulty === k).flatMap((e) => e.bugs.map((b) => b.pattern)))];
              return `<li><strong>${label}:</strong> ${pats.map(escapeHtml).join(", ")}.</li>`;
            }).join("")}
          </ul>
        </div>
      </section>
      <p class="footnote">Code runs in your browser with Pyodide (Python compiled to WebAssembly); the first run downloads about 10 MB. Progress is saved in this browser only.</p>`;
  }

  /* ---------------------------------------------------------- demo card */
  let demoIndex = 0;
  let demoTimer = null;
  function renderDemo() {
    const d = DEMOS[demoIndex];
    const lines = highlightPython(d.code).split("\n");
    document.getElementById("demo").innerHTML = `
      <div class="win-bar"><span class="dots"><i></i><i></i><i></i></span><span class="win-tab">${escapeHtml(d.file)}</span></div>
      <div class="win-body">
        <div class="demo-code">${lines.map((l, i) => `<div class="demo-line${d.lines.includes(i + 1) ? " hl" : ""}"><span class="n">${i + 1}</span><span>${l || " "}</span></div>`).join("")}</div>
        <div class="demo-side fade">
          <span class="label">Pattern</span>
          <span class="pattern">${escapeHtml(d.pattern)}</span>
          <p>${escapeHtml(d.text)}</p>
          <div class="test">${escapeHtml(d.test)}</div>
          <div class="demo-steps">${DEMOS.map((_, i) => `<button class="${i === demoIndex ? "on" : ""}" data-demo="${i}" aria-label="Example ${i + 1}"></button>`).join("")}</div>
        </div>
      </div>`;
  }
  function cycleDemo() {
    clearInterval(demoTimer);
    demoTimer = setInterval(() => { demoIndex = (demoIndex + 1) % DEMOS.length; renderDemo(); }, 6500);
  }

  /* -------------------------------------------------------------- bento */
  function renderBento() {
    const order = exercises;
    const inProgress = order.find((e) => !isDone(e.slug) && stateOf(e.slug));
    const next = inProgress || order.find((e) => !isDone(e.slug)) || order[0];
    const solved = exercises.reduce((n, e) => n + fixedIn(e), 0);

    // This week's activity: Monday .. Sunday.
    const now = new Date();
    const dow = (now.getDay() + 6) % 7; // 0 = Monday
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow);
    const active = new Set(load("activity", []));
    const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const days = names.map((name, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return `<span class="${i === dow ? "today" : ""} ${active.has(key) ? "active" : ""}">${name}</span>`;
    }).join("");
    const pos = ((dow + 0.5) / 7) * 100;

    // First-try comprehension accuracy across every exercise started.
    let asked = 0, right = 0;
    for (const e of exercises) {
      const st = stateOf(e.slug);
      if (!st || !st.quiz) continue;
      for (const q of Object.values(st.quiz)) { asked++; if (q.firstCorrect) right++; }
    }
    const read = asked ? Math.round((100 * right) / asked) + "%" : "–";

    document.getElementById("bento").innerHTML = `
      <a class="tile lime" href="play.html?ex=${encodeURIComponent(next.slug)}">
        <h3>${inProgress ? "Continue" : "Next up"}</h3>
        <span class="corner icon-btn">${ICONS.arrow}</span>
        <div class="big-title">${escapeHtml(next.title)}</div>
        <div class="sub">${next.bugs.length} bugs · ~${next.minutes} min · ${next.difficulty}</div>
      </a>
      <div class="tile glow">
        <h3>Bugs fixed</h3>
        <div class="big-num"><b>${solved}</b><span>of ${totalBugs}</span></div>
        <div class="week">
          <div class="week-track"><span class="rail"></span><span class="fill" style="width:${pos}%"></span><span class="knob" style="left:${pos}%"></span></div>
          <div class="week-days">${days}</div>
        </div>
      </div>
      <div class="tile">
        <h3>Read it right</h3>
        <a class="corner icon-btn" href="#how" aria-label="How a round works">${ICONS.arrow}</a>
        <div class="big-num"><b>${read}</b></div>
        <div class="stat-foot">${asked ? `${right} of ${asked} comprehension answers right first time.` : "Comprehension answers you get right first time."} Read before you fix.</div>
      </div>`;
  }

  /* --------------------------------------------------------------- list */
  function matches(e) {
    if (tier !== "all" && e.difficulty !== tier) return false;
    if (!query) return true;
    const hay = [e.title, e.summary, e.brief, e.difficulty, ...e.bugs.map((b) => b.pattern + " " + b.title)].join(" ").toLowerCase();
    return query.toLowerCase().split(/[,\s]+/).filter(Boolean).every((w) => hay.includes(w));
  }

  function card(e) {
    const att = lastAttempt(e.slug);
    const fixed = fixedIn(e);
    const pats = [...new Set(e.bugs.map((b) => b.pattern))];
    return `<a class="ex-card" href="play.html?ex=${encodeURIComponent(e.slug)}">
      <div class="top"><span class="pill ${e.difficulty}">${e.difficulty}</span>${isDone(e.slug) ? '<span class="done">✓ Done</span>' : ""}</div>
      <h3>${escapeHtml(e.title)}</h3>
      <p>${escapeHtml(e.summary)}</p>
      <div class="tags">${pats.map((p) => `<span class="tag">${escapeHtml(p)}</span>`).join("")}</div>
      <div class="foot"><span>${e.bugs.length} bugs</span><span>~${e.minutes} min</span>${fixed && !isDone(e.slug) ? `<span>${fixed}/${e.bugs.length} fixed</span>` : ""}
        ${att ? `<span class="last ${ratingClass(att.rating)}" title="Latest attempt, ${new Date(att.date).toLocaleDateString()}">${escapeHtml(att.rating)}</span>` : ""}</div>
    </a>`;
  }

  function renderList() {
    let html = "";
    for (const [k, label] of TIERS) {
      if (tier !== "all" && tier !== k) continue;
      const all = exercises.filter((e) => e.difficulty === k);
      const shown = all.filter(matches);
      if (!shown.length) continue;
      const done = all.filter((e) => isDone(e.slug)).length;
      html += `<div class="section-head"><h2>${label}</h2><span>${done} of ${all.length} done</span></div>
        <div class="ex-grid" style="margin-top:12px">${shown.map(card).join("")}</div>`;
    }
    document.getElementById("list").innerHTML = html || `<p class="empty-search">No exercise matches “${escapeHtml(query)}”. Try a pattern such as <code>boundary</code> or <code>rounding</code>.</p>`;
    document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c.dataset.chip === query));
  }

  /* ------------------------------------------------------------- events */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tier]");
    if (t) {
      e.preventDefault();
      tier = t.dataset.tier;
      document.querySelectorAll("[data-tier]").forEach((a) => a.classList.toggle("on", a === t));
      renderList();
      document.getElementById("list").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    const c = e.target.closest("[data-chip]");
    if (c) {
      query = query === c.dataset.chip ? "" : c.dataset.chip;
      document.getElementById("q").value = query;
      renderList();
    }
    const d = e.target.closest("[data-demo]");
    if (d) { demoIndex = +d.dataset.demo; renderDemo(); cycleDemo(); }
  });

  renderSidebar();
  renderMain();
  renderDemo();
  cycleDemo();
  renderBento();
  renderList();
  document.getElementById("q").addEventListener("input", (e) => { query = e.target.value.trim(); renderList(); });
})();
