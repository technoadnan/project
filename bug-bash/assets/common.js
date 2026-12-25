/* Shared helpers for the catalog and the workspace. */
(function () {
  const PREFIX = "bugbash:v1:";

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  /* False if the browser's storage is full or turned off. */
  function save(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  /* Every saved key that starts with `start`. */
  function savedKeys(start) {
    try {
      return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX + start)).map((k) => k.slice(PREFIX.length));
    } catch (_) {
      return [];
    }
  }

  function remove(key) {
    try { localStorage.removeItem(PREFIX + key); } catch (_) {}
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  /* `code` and *emphasis* in plain text -> safe HTML. A star in code stays a star. */
  function inlineMd(text) {
    return escapeHtml(text).replace(/`([^`]+)`|\*([^*\s][^*]*)\*/g,
      (_, code, stressed) => (code ? `<code>${code}</code>` : `<em>${stressed}</em>`));
  }

  function formatTime(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  /* Score an attempt the way an interviewer's rubric might: bugs fixed matter
   * most; hints, a shaky read of the code and running well over time cost a bit. */
  function rate({ fixed, total, hints, quizMisses, ms, minutes }) {
    const parts = [];
    let score = Math.round((100 * fixed) / total);
    parts.push(`${fixed} of ${total} bugs fixed: ${score}`);
    if (hints) {
      score -= 7 * hints;
      parts.push(`${hints} hint${hints > 1 ? "s" : ""} used: -${7 * hints}`);
    }
    if (quizMisses) {
      score -= 4 * quizMisses;
      parts.push(`${quizMisses} comprehension answer${quizMisses > 1 ? "s" : ""} wrong first time: -${4 * quizMisses}`);
    }
    const budget = minutes * 60000;
    if (ms > budget) {
      const over = Math.min(20, 5 * Math.ceil((ms - budget) / (budget / 4)));
      score -= over;
      parts.push(`over the ${minutes}-minute budget: -${over}`);
    }
    score = Math.max(0, score);
    const rating = fixed < total ? (fixed === 0 ? "Needs work" : score >= 50 ? "Fair" : "Needs work")
      : score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 50 ? "Fair" : "Needs work";
    return { score, rating, parts };
  }

  function ratingClass(rating) {
    return "rating-" + String(rating).split(" ")[0];
  }

  /* ------------------------------------------------ Python syntax colouring */
  const KEYWORDS = new Set(("False None True and as assert async await break class continue def del elif else except " +
    "finally for from global if import in is lambda nonlocal not or pass raise return try while with yield").split(" "));
  const BUILTINS = new Set(("abs all any bool dict enumerate filter float frozenset getattr hasattr int isinstance " +
    "iter len list map max min next object open print range repr reversed round set sorted str sum super tuple " +
    "type zip input ValueError KeyError TypeError IndexError Exception AssertionError").split(" "));
  const TOKEN = /("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$))|([rbfRBF]{0,2}"(?:[^"\\\n]|\\.)*"?|[rbfRBF]{0,2}'(?:[^'\\\n]|\\.)*'?)|(#[^\n]*)|(@[\w.]+)|\b(\d[\d_]*(?:\.\d+)?)\b|([A-Za-z_]\w*)/g;

  function highlightPython(src) {
    let out = "";
    let last = 0;
    let prevWord = "";
    let m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(src))) {
      out += escapeHtml(src.slice(last, m.index));
      const text = escapeHtml(m[0]);
      if (m[1]) out += `<span class="tok-doc">${text}</span>`;
      else if (m[2]) out += `<span class="tok-str">${text}</span>`;
      else if (m[3]) out += `<span class="tok-com">${text}</span>`;
      else if (m[4]) out += `<span class="tok-dec">${text}</span>`;
      else if (m[5]) out += `<span class="tok-num">${text}</span>`;
      else if (m[6]) {
        const w = m[6];
        if (prevWord === "def" || prevWord === "class") out += `<span class="tok-fn">${text}</span>`;
        else if (KEYWORDS.has(w)) out += `<span class="tok-kw">${text}</span>`;
        else if (w === "self") out += `<span class="tok-self">${text}</span>`;
        else if (BUILTINS.has(w)) out += `<span class="tok-bi">${text}</span>`;
        else out += text;
        prevWord = w;
      }
      if (!m[6]) prevWord = "";
      last = m.index + m[0].length;
      if (m[0].length === 0) TOKEN.lastIndex++;
    }
    return out + escapeHtml(src.slice(last));
  }

  /* ---------------------------------------------------------------- theme */
  function getTheme() {
    return load("theme", null) || "dark";
  }
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll("[data-theme-btn]").forEach((b) => b.classList.toggle("on", b.dataset.themeBtn === theme));
  }
  function themeToggleHtml() {
    return `<div class="theme-toggle" role="group" aria-label="Colour theme">
      <button type="button" data-theme-btn="dark" title="Dark theme" aria-label="Dark theme">${ICONS.moon}</button>
      <button type="button" data-theme-btn="light" title="Light theme" aria-label="Light theme">${ICONS.sun}</button></div>`;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-theme-btn]");
    if (!b) return;
    save("theme", b.dataset.themeBtn);
    applyTheme(b.dataset.themeBtn);
  });
  applyTheme(getTheme());

  /* ------------------------------------------------------ activity per day */
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function markActive() {
    const days = load("activity", []);
    if (!days.includes(today())) {
      days.push(today());
      save("activity", days.slice(-60));
    }
  }

  /* ---------------------------------------------------------------- icons */
  const svg = (d, extra = "") => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
  const ICONS = {
    moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    bug: svg('<rect x="8" y="6" width="8" height="14" rx="4"/><path d="M19 7l-3 2M5 7l3 2M19 19l-3-2M5 19l3-2M20 13h-4M4 13h4M10 4l1 2M14 4l-1 2"/>'),
    grid: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
    leaf: svg('<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 1 8-1.5 5.8-5.8 10-9 10Z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/>'),
    flame: svg('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4.1 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.3 1.6 1.3 2.8 3.5 2.8Z"/>'),
    bolt: svg('<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/>'),
    shape: svg('<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>'),
    book: svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14Z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
    arrow: svg('<path d="M7 17 17 7M8 7h9v9"/>'),
    back: svg('<path d="m15 18-6-6 6-6"/>'),
    chev: svg('<path d="m6 9 6 6 6-6"/>'),
    calendar: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
    spark: svg('<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'),
    play: svg('<path d="M6 4l14 8-14 8Z" fill="currentColor"/>'),
    file: svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>'),
    folder: svg('<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>'),
    lock: svg('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    task: svg('<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'),
    steps: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  };

  window.BugBash = { load, save, remove, savedKeys, escapeHtml, inlineMd, formatTime, rate, ratingClass, highlightPython,
    applyTheme, themeToggleHtml, markActive, today, ICONS };
})();
