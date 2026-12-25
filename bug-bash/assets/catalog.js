(function () {
  const { load, escapeHtml, inlineMd, ratingClass, highlightPython, themeToggleHtml, applyTheme, ICONS, today } = window.BugBash;
  const exercises = window.BUG_BASH_EXERCISES;
  const projects = window.BUGBASH_PROJECTS || [];
  const patterns = window.BUGBASH_PATTERNS || [];
  const allPatterns = patterns.flatMap((g) => g.patterns);
  const TIERS = [["easy", "Easy", ICONS.leaf], ["medium", "Medium", ICONS.bolt], ["hard", "Hard", ICONS.flame]];
  const totalBugs = exercises.reduce((n, e) => n + e.bugs.length, 0);
  const CHIPS = ["off-by-one", "boundary", "rounding", "concurrency", "authorization", "SQL", "mutable default", "BFS vs DFS", "midnight wrap"];
  const KINDS = [["all", "All"], ["build", "Build"], ["debug", "Debug"], ["open", "Not submitted"]];
  const TIPS = [
    "Run the failing test before you change anything. Reproduce first.",
    "Read the test: it tells you what the code is supposed to do.",
    "Fix the cause, not the symptom. Never special-case the test input.",
    "Re-run the whole suite after every fix. A new red test costs more than an old one.",
    "Say your hypothesis out loud, then check it. Interviewers grade the method.",
  ];
  /* Generic examples for the hero card. They are not answers to any exercise. */
  const DEMOS = [
    { file: "recent.py", pattern: "Off-by-one", id: "off-by-one", lines: [4, 5],
      code: 'def last_n(items, n):\n    """Newest n items."""\n    out = []\n    for i in range(len(items) - n,\n                   len(items) - 1):\n        out.append(items[i])\n    return out',
      text: "range() stops before its end value, so the newest item never makes it into the result.",
      test: "assert last_n([1, 2, 3], 2) == [2, 3]\n  left: [2]" },
    { file: "tags.py", pattern: "Mutable default", id: "mutable-default", lines: [1, 2],
      code: 'def add_tag(tag, tags=[]):\n    tags.append(tag)\n    return tags\n\nfirst = add_tag("urgent")\nsecond = add_tag("billing")',
      text: "The default list is built once, when def runs, and every call without tags shares it.",
      test: "assert second == [\"billing\"]\n  left: ['urgent', 'billing']" },
    { file: "route.py", pattern: "BFS vs DFS", id: "queue-or-stack", lines: [5],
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

  /* What has happened in a project so far, from its session and its reports. */
  function progressOf(slug) {
    const session = load("project:" + slug, null);
    const history = load("report-history:" + slug, []);
    const last = history[history.length - 1];
    return {
      best: history.length ? Math.max(...history.map((h) => h.total)) : null,
      last: last ? last.total : null,
      reportedAt: last ? last.at : 0,
      open: !!(session && session.startedAt && !session.submittedAt),
      touchedAt: session && session.events && session.events.length ? session.events[session.events.length - 1].t : 0,
    };
  }
  const progress = Object.fromEntries(projects.map((p) => [p.slug, progressOf(p.slug)]));
  const scoreClass = (total) => "rating-" + (total >= 85 ? "Excellent" : total >= 70 ? "Good" : total >= 50 ? "Fair" : "Needs");

  let tier = "all";
  let kind = "all";
  let query = "";

  /* ----------------------------------------------------------- sidebar */
  function renderSidebar() {
    const now = new Date();
    const date = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    const hour = now.getHours();
    const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    const count = (k) => [...projects, ...exercises].filter((e) => e.difficulty === k).length;
    document.getElementById("sidebar").innerHTML = `
      <a class="brand" href="index.html"><span class="logo">${ICONS.bug}</span>Bug Bash</a>
      <div class="card welcome">
        <div class="welcome-top"><span class="avatar">🐞</span>${themeToggleHtml()}</div>
        <small>${escapeHtml(date)}</small>
        <h2>${greet}.<br>Ready to squash some bugs?</h2>
      </div>
      <nav class="card nav" aria-label="Contents">
        <a href="#projects">${ICONS.folder}Projects<span class="count">${projects.length}</span></a>
        <a href="#exercises">${ICONS.bug}Exercises<span class="count">${exercises.length}</span></a>
        <a href="patterns.html">${ICONS.shape}Bug patterns<span class="count">${allPatterns.length}</span></a>
        <span class="nav-label">Level</span>
        <a href="#" data-tier="all" class="on">${ICONS.grid}All levels<span class="count">${projects.length + exercises.length}</span></a>
        ${TIERS.map(([k, label, icon]) => `<a href="#" data-tier="${k}">${icon}${label}<span class="count">${count(k)}</span></a>`).join("")}
        <span class="nav-label">Good to know</span>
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
        <span class="muted" style="font-size:13.5px">${projects.length} projects · ${exercises.length} exercises · ${allPatterns.length} bug patterns · runs in your browser</span>
      </div>
      <section class="hero">
        <div>
          <h1>Which <em>bug</em><br>is it?</h1>
          <p>Type a bug pattern or a topic from the problem.</p>
          <label class="search">${ICONS.search}<span class="sr-only">Search projects, exercises and bug patterns</span>
            <input id="q" type="search" placeholder="off-by-one, rounding, waitlist…" autocomplete="off"></label>
          <div class="chips" id="chips">${CHIPS.map((c) => `<button class="chip" data-chip="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join("")}</div>
        </div>
        <div class="code-card" id="demo"></div>
      </section>
      <section class="bento" id="bento"></section>
      <section id="projects"></section>
      <section id="exercises"></section>
      <section id="patterns"></section>
      <section class="info-grid">
        <div class="card info-card" id="how">
          <h3>How a project works</h3>
          <ol>
            <li><strong>Read the README.</strong> It has all the rules. The public tests check only a few of them.</li>
            <li><strong>Write it, or direct it.</strong> Type the code yourself, or tell Rookie, the AI agent. It takes every sentence literally, and whatever you don't mention is missing.</li>
            <li><strong>Check it.</strong> Run the tests, try things in the terminal, add tests of your own.</li>
            <li><strong>Submit.</strong> Answer the reflection questions and get a report: hidden tests, code quality, how you directed the agent and how you checked its work.</li>
          </ol>
        </div>
        <div class="card info-card">
          <h3>How an exercise works</h3>
          <ol>
            <li><strong>Read the task.</strong> Each exercise comes with a spec: what it should do, rule by rule.</li>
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
            <li><strong>With AI tools:</strong> what's graded is what you ask for, how you check it, and whether you can explain it.</li>
          </ul>
        </div>
      </section>
      <p class="footnote">Code runs in your browser with Pyodide (Python compiled to WebAssembly); the first run downloads about 10 MB. Progress is saved in this browser only. Rookie is a program that follows fixed rules: it needs no account, and nothing you write leaves your computer.</p>`;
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
          <p>${escapeHtml(d.text)} <a href="patterns.html#${d.id}">Learn this pattern</a></p>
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
    // Whatever was left half done comes first, then the warm-up and the next project.
    const open = projects.filter((p) => progress[p.slug].open).sort((a, b) => progress[b.slug].touchedAt - progress[a.slug].touchedAt)[0];
    const half = exercises.find((e) => !isDone(e.slug) && stateOf(e.slug));
    const fresh = projects.find((p) => progress[p.slug].best === null);
    const next = open || half || fresh || exercises.find((e) => !isDone(e.slug)) || exercises[0];
    const isProject = projects.includes(next);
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

    const reported = projects.filter((p) => progress[p.slug].best !== null);
    const latest = [...reported].sort((a, b) => progress[b.slug].reportedAt - progress[a.slug].reportedAt)[0];
    const average = Math.round(reported.reduce((n, p) => n + progress[p.slug].best, 0) / (reported.length || 1));

    document.getElementById("bento").innerHTML = `
      <a class="tile lime" href="${isProject ? "project.html?p=" : "play.html?ex="}${encodeURIComponent(next.slug)}">
        <h3>${open || half ? "Continue" : next.warmup ? "Start here" : "Next up"}</h3>
        <span class="corner icon-btn">${ICONS.arrow}</span>
        <div class="big-title">${escapeHtml(next.title)}</div>
        <div class="sub">${isProject ? (next.warmup ? "Warm-up project" : "Project") : `${next.bugs.length} bugs`} · ~${next.minutes} min · ${next.difficulty}</div>
      </a>
      <div class="tile glow">
        <h3>Bugs fixed</h3>
        <div class="big-num"><b>${solved}</b><span>of ${totalBugs}</span></div>
        <div class="week">
          <div class="week-track"><span class="rail"></span><span class="fill" style="width:${pos}%"></span><span class="knob" style="left:${pos}%"></span></div>
          <div class="week-days">${days}</div>
        </div>
      </div>
      <a class="tile" href="${latest ? `report.html?p=${encodeURIComponent(latest.slug)}` : "#projects"}">
        <h3>Reports</h3>
        <span class="corner icon-btn">${ICONS.arrow}</span>
        <div class="big-num"><b>${reported.length}</b><span>of ${projects.length}</span></div>
        <div class="stat-foot">${latest ? `Your best scores average ${average} of 100. Last report: ${escapeHtml(latest.title)}, ${progress[latest.slug].last}.`
          : "Submit a project to get a report like the one an interviewer would read."}</div>
      </a>`;
  }

  /* -------------------------------------------------------------- lists */
  const words = () => query.toLowerCase().split(/[,\s]+/).filter(Boolean);
  const mentions = (...texts) => words().every((w) => texts.join(" ").toLowerCase().includes(w));
  const finds = (e, ...texts) => (tier === "all" || e.difficulty === tier) && mentions(...texts);
  const solvedIn = (p) => ((load("pattern:" + p.id, null) || {}).problems || []).filter((q) => q && q.solved).length;

  const matches = (e) => finds(e, e.title, e.summary, e.brief, e.difficulty, ...e.bugs.map((b) => b.pattern + " " + b.title));
  const matchesProject = (p) => finds(p, p.title, p.summary, p.kind, p.difficulty, ...p.topics)
    && (kind === "all" || (kind === "open" ? progress[p.slug].best === null : p.kind === kind));

  function projectCard(p) {
    const { best, last, open } = progress[p.slug];
    const more = p.topics.length - 3;
    return `<article class="ex-card pr-card${p.warmup ? " warmup" : ""}">
      <div class="top"><span class="no">${p.warmup ? "Warm-up" : p.order}</span><span class="pill ${p.difficulty}">${p.difficulty}</span><span class="pill">${p.kind}</span>
        ${best !== null ? `<a class="score ${scoreClass(best)}" href="report.html?p=${encodeURIComponent(p.slug)}" title="Best ${best}, last ${last}. Open the last report">${best}<small>/100</small></a>`
          : open ? '<span class="going">In progress</span>' : ""}</div>
      <h3><a class="cover" href="project.html?p=${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></h3>
      <p>${inlineMd(p.summary)}</p>
      <div class="tags">${p.topics.slice(0, 3).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}${more > 0 ? `<span class="tag more" title="${escapeHtml(p.topics.slice(3).join(", "))}">+${more}</span>` : ""}</div>
      <div class="foot"><span>~${p.minutes} min</span><span>${p.rules} rules in the README</span></div>
    </article>`;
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

  /* First-try comprehension accuracy across every exercise started. */
  function readingScore() {
    const quizzes = exercises.map((e) => stateOf(e.slug)).filter((st) => st && st.quiz).flatMap((st) => Object.values(st.quiz));
    return quizzes.length ? Math.round((100 * quizzes.filter((q) => q.firstCorrect).length) / quizzes.length) : null;
  }

  function renderLists() {
    const shown = projects.filter(matchesProject), drills = TIERS.flatMap(([k]) => exercises.filter((e) => e.difficulty === k && matches(e)));
    const nothing = (what) => `<p class="empty-search">No ${what} matches${query ? ` “${escapeHtml(query)}”` : " these filters"}.${query ? " Try a topic such as <code>concurrency</code> or a pattern such as <code>rounding</code>." : ""}</p>`;
    const submitted = projects.filter((p) => progress[p.slug].best !== null).length, read = readingScore();
    document.getElementById("projects").innerHTML = `
      <div class="section-head"><h2>Projects</h2><span>${submitted} of ${projects.length} submitted</span>
        <div class="kinds" role="group" aria-label="Kind of project">${KINDS.map(([k, label]) => `<button data-kind="${k}" class="${k === kind ? "on" : ""}" aria-pressed="${k === kind}">${label}</button>`).join("")}</div></div>
      <p class="section-note">Like the project round of an interview: a README with the rules, several files, hidden tests and a report. Rookie, the AI agent in the workspace, is junior on purpose, so what counts is what you ask for and how you check it.</p>
      ${shown.length ? `<div class="ex-grid pr-grid">${shown.map(projectCard).join("")}</div>` : nothing("project")}`;
    document.getElementById("exercises").innerHTML = `
      <div class="section-head"><h2>Exercises</h2><span>${exercises.filter((e) => isDone(e.slug)).length} of ${exercises.length} done${read === null ? "" : ` · ${read}% of questions right first time`}</span></div>
      <p class="section-note">Shorter: one small module, a few bugs, and one failing test for each of them.</p>
      ${drills.length ? `<div class="ex-grid">${drills.map(card).join("")}</div>` : nothing("exercise")}`;
    const groups = patterns.map((g) => ({ name: g.name, patterns: g.patterns.filter((p) => mentions(p.name, p.idea, g.name, ...p.clues, ...p.tags)) })).filter((g) => g.patterns.length);
    const solved = allPatterns.reduce((n, p) => n + solvedIn(p), 0), all = allPatterns.reduce((n, p) => n + p.problems, 0);
    document.getElementById("patterns").innerHTML = `
      <div class="section-head"><h2>Bug patterns</h2><span>${solved} of ${all} problems solved</span><a class="btn small" href="patterns.html">See all patterns</a></div>
      <p class="section-note">Most bugs are one of these. For each pattern you see what gives it away, follow one example step by step and solve two short problems. The solutions stay behind a button.</p>
      ${groups.length ? `<div class="pattern-grid">${groups.map((g) => `<div class="card pattern-group"><h3>${escapeHtml(g.name)}</h3>
        ${g.patterns.map((p) => `<a href="patterns.html#${p.id}">${escapeHtml(p.name)}${solvedIn(p) === p.problems ? '<span title="Solved">✓</span>' : ""}</a>`).join("")}</div>`).join("")}</div>` : nothing("pattern")}`;
    document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c.dataset.chip === query));
  }

  /* ------------------------------------------------------------- events */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tier]");
    if (t) {
      e.preventDefault();
      tier = t.dataset.tier;
      document.querySelectorAll("[data-tier]").forEach((a) => a.classList.toggle("on", a === t));
      renderLists();
      document.getElementById("projects").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    const k = e.target.closest("[data-kind]");
    if (k) {
      kind = k.dataset.kind;
      renderLists();
      document.querySelector(`[data-kind="${kind}"]`).focus();
    }
    const c = e.target.closest("[data-chip]");
    if (c) {
      query = query === c.dataset.chip ? "" : c.dataset.chip;
      document.getElementById("q").value = query;
      renderLists();
    }
    const d = e.target.closest("[data-demo]");
    if (d) { demoIndex = +d.dataset.demo; renderDemo(); cycleDemo(); }
  });

  renderSidebar();
  renderMain();
  renderDemo();
  cycleDemo();
  renderBento();
  renderLists();
  document.getElementById("q").addEventListener("input", (e) => { query = e.target.value.trim(); renderLists(); });
  // The sections didn't exist yet when the browser looked for the address's #part.
  const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (target) target.scrollIntoView();
  // Coming back with the Back button can show an old copy of this page.
  window.addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
})();
