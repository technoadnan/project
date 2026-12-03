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

  function save(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (_) { /* storage full or disabled: progress just isn't kept */ }
  }

  function remove(key) {
    try { localStorage.removeItem(PREFIX + key); } catch (_) {}
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  /* `code` spans in plain text from exercise.json -> safe HTML. */
  function inlineMd(text) {
    return escapeHtml(text)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*([^*\s][^*]*)\*/g, "<em>$1</em>");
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

  window.BugBash = { load, save, remove, escapeHtml, inlineMd, formatTime, rate, ratingClass, highlightPython };
})();
