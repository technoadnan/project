/* Backend Dev — app shell: theme, progress store, sidebar, top bar, search, dashboard, lesson extras and review deck. */
(function () {
  "use strict";
  var BD = window.BD;
  var doc = document;
  var root = doc.documentElement;
  var LESSONS = window.BD_LESSONS || [];
  var PHASES = window.BD_PHASES || [];
  var reduce = BD.reduce;
  var h = BD.h;
  var lessonId = doc.body.dataset.lesson || "";
  var page = lessonId ? "lesson" : doc.body.dataset.page || "home";
  var base = lessonId ? "../" : "";

  /* ---------- helpers ---------- */
  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function plain(html) { var d = h("div", null, html || ""); return (d.textContent || "").replace(/\s+/g, " ").trim(); }
  function byId(id) { return LESSONS.find(function (l) { return l.id === id; }); }
  function phaseOf(l) { return PHASES.find(function (p) { return p.id === l.phase; }); }
  function phaseNo(id) { return PHASES.findIndex(function (p) { return p.id === id; }) + 1; }
  function href(l, hash) { return base + "lessons/" + l.file + (hash ? "#" + hash : ""); }
  function secs(dur) { return dur.split(":").reduce(function (a, b) { return a * 60 + (+b); }, 0); }
  function hours(s) { return Math.round(s / 360) / 10; }
  function typing(e) { var t = e.target; return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  function ago(t) {
    var s = (Date.now() - t) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    var d = new Date(t), y = new Date(); y.setDate(y.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "yesterday";
    if (s < 6 * 86400) return d.toLocaleDateString(undefined, { weekday: "short" });
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  var PATHS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    cards: '<rect x="3" y="7" width="14" height="14" rx="2.5"/><path d="M7 3h11.5A2.5 2.5 0 0 1 21 5.5V17"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    out: '<path d="M7 17 17 7M8 7h9v9"/>',
    prev: '<path d="m15 18-6-6 6-6"/>',
    next: '<path d="m9 18 6-6-6-6"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    play: '<path d="M7 4.5v15l12.5-7.5z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h6M9 16h6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    redo: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7 9 3 3-3 3M12.5 15H17"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    send: '<path d="M4 12 20 4l-6 16-3-7z"/><path d="m11 13 9-9"/>'
  };
  function ico(name) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PATHS[name] + "</svg>"; }

  /* ---------- progress store ---------- */
  var P = BD.progress = {
    done: function () { return load("bd-done", []).filter(byId); },
    has: function (id) { return this.done().indexOf(id) !== -1; },
    doneAt: function () { return load("bd-done-at", {}); },
    set: function (id, on) {
      var s = load("bd-done", []).filter(function (x) { return x !== id; }), at = this.doneAt();
      if (on) { s.push(id); at[id] = Date.now(); } else delete at[id];
      save("bd-done", s); save("bd-done-at", at);
      this.log({ k: on ? "done" : "undo", id: id });
    },
    seen: function () { return load("bd-seen", {}); },
    visit: function (id, patch) {
      var all = this.seen(), first = !all[id];
      all[id] = Object.assign(all[id] || { pct: 0 }, patch || {}, { t: Date.now() });
      save("bd-seen", all);
      if (first) this.log({ k: "start", id: id });
    },
    quiz: function () { return load("bd-quiz", {}); },
    grade: function (key, ok, quiet) {
      var q = this.quiz(), r = q[key] || { n: 0, ok: 0 };
      r.n += 1; r.ok += ok ? 1 : 0; r.g = ok ? 1 : 0; r.t = Date.now();
      q[key] = r; save("bd-quiz", q);
      if (!quiet) this.log({ k: "quiz", id: key.split("-")[0], ok: ok ? 1 : 0 });
    },
    log: function (e) {
      var l = load("bd-log", []);
      l.unshift(Object.assign({ t: Date.now() }, e));
      save("bd-log", l.slice(0, 120));
    },
    events: function () { return load("bd-log", []); }
  };
  /* ---------- practice store (exercises live in practice-index.js) ---------- */
  var EXS = window.BD_PRACTICE || [];
  var X = BD.practice = {
    list: function () { return EXS; },
    byId: function (id) { return EXS.find(function (e) { return e.id === id; }); },
    state: function () { return load("bd-px", {}); },
    get: function (id) { return this.state()[id]; },
    isSolved: function (id) { var r = this.state()[id]; return !!(r && r.s); },
    record: function (id, passed, total) {
      var all = this.state(), r = all[id] || { s: 0, best: 0, runs: 0 }, first = false;
      r.runs += 1; r.best = Math.max(r.best || 0, passed); r.total = total; r.t = Date.now();
      if (total > 0 && passed === total && !r.s) { r.s = 1; r.at = Date.now(); first = true; }
      all[id] = r; save("bd-px", all);
      if (first) P.log({ k: "px", x: id });
      return first;
    },
    touch: function (id) { var all = this.state(); all[id] = Object.assign(all[id] || { s: 0, best: 0, runs: 0 }, { t: Date.now() }); save("bd-px", all); save("bd-px-last", id); },
    solved: function () { var st = this.state(); return EXS.filter(function (e) { return st[e.id] && st[e.id].s; }); },
    forLesson: function (lid) { return EXS.filter(function (e) { return e.lesson === lid; }); },
    next: function () {
      var st = this.state(), last = load("bd-px-last", null);
      if (last && this.byId(last) && !(st[last] && st[last].s)) return this.byId(last);
      return EXS.find(function (e) { return !(st[e.id] && st[e.id].s); });
    },
    href: function (e) { return base + "practice.html?ex=" + encodeURIComponent(e.id); }
  };

  function nextLesson() { var d = P.done(); return LESSONS.find(function (l) { return d.indexOf(l.id) === -1; }); }
  function inProgress() {
    var seen = P.seen(), d = P.done();
    return LESSONS.filter(function (l) { return seen[l.id] && d.indexOf(l.id) === -1; })
      .sort(function (a, b) { return seen[b.id].t - seen[a.id].t; })[0];
  }
  function missedCount() { var q = P.quiz(); return Object.keys(q).filter(function (k) { return q[k].g === 0; }).length; }

  /* ---------- theme ---------- */
  function effectiveTheme() {
    if (root.dataset.theme) return root.dataset.theme;
    return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function paintTheme() {
    var cur = effectiveTheme();
    $$("[data-theme-set]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.themeSet === cur)); });
  }
  function setTheme(next, origin) {
    if (next === effectiveTheme()) return;
    var apply = function () {
      root.dataset.theme = next;
      try { localStorage.setItem("bd-theme", next); } catch (e) { /* storage unavailable */ }
      paintTheme();
    };
    if (!doc.startViewTransition || reduce) { apply(); return; }
    var r = origin ? origin.getBoundingClientRect() : { left: innerWidth / 2, top: 0, width: 0, height: 0 };
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    root.style.setProperty("--vt-x", x + "px");
    root.style.setProperty("--vt-y", y + "px");
    root.style.setProperty("--vt-r", Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + "px");
    doc.startViewTransition(apply);
  }
  BD.setTheme = setTheme;
  BD.ico = ico; BD.esc = esc; BD.ago = ago; BD.load = load; BD.save = save;
  BD.toast = function () { return toast.apply(null, arguments); };
  BD.refreshSidebar = function () { renderSidebar(); };

  /* ---------- sidebar ---------- */
  function renderSidebar() {
    var sb = $("#sidebar");
    if (!sb) return;
    var done = P.done(), cur = lessonId && byId(lessonId), nx = inProgress() || nextLesson();
    var hr = new Date().getHours();
    var hi = hr < 5 ? "Burning the midnight oil" : hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    var week = weekCounts();
    var sub = done.length ? done.length + " of " + LESSONS.length + " lessons done" + (week.added ? " · " + week.added + " this week" : "") : LESSONS.length + " lessons, " + Math.round(hours(LESSONS.reduce(function (a, l) { return a + secs(l.dur); }, 0))) + " hours of video";
    var due = missedCount();
    var nav = [
      ["home", "index.html", "Dashboard", page === "home"],
      ["layers", "index.html#lessons", "All lessons", false, '<span class="count">' + LESSONS.length + "</span>"],
      ["code", "practice.html", "Practice", page === "practice", EXS.length ? '<span class="count">' + X.solved().length + "/" + EXS.length + "</span>" : ""],
      ["cards", "review.html", "Review", page === "review", due ? '<span class="count">' + due + "</span>" : ""]
    ];
    var parts = PHASES.map(function (p, i) {
      var items = LESSONS.filter(function (l) { return l.phase === p.id; });
      var n = items.filter(function (l) { return done.indexOf(l.id) !== -1; }).length;
      var open = cur ? cur.phase === p.id : false;
      return '<details class="sb-part"' + (open ? " open" : "") + '><summary><span class="pn">' + (i + 1) + '</span><span class="pt">' + esc(p.title) + '</span><span class="pc">' + n + "/" + items.length + '</span><span class="pbar"><i style="width:' + (n / items.length) * 100 + '%"></i></span></summary><ol>' +
        items.map(function (l) {
          var isDone = done.indexOf(l.id) !== -1;
          return '<li><a href="' + href(l) + '"' + (cur && cur.id === l.id ? ' aria-current="page"' : "") + (isDone ? ' class="done"' : "") + '><span class="no">' + (isDone ? "✓" : l.no) + "</span><span>" + esc(l.title) + "</span></a></li>";
        }).join("") + "</ol></details>";
    }).join("");
    sb.innerHTML =
      '<a class="sb-brand" href="' + base + 'index.html"><span class="logo">BE</span><span>Backend Dev</span></a>' +
      '<div class="sb-card sb-hello"><div class="top"><span class="sb-avatar" aria-hidden="true">' + ico("spark") + '</span>' +
      '<div class="theme-seg" role="group" aria-label="Theme"><button type="button" data-theme-set="dark" aria-label="Dark theme" title="Dark theme">' + ico("moon") + '</button><button type="button" data-theme-set="light" aria-label="Light theme" title="Light theme">' + ico("sun") + "</button></div></div>" +
      '<div class="date">' + esc(new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })) + '</div><div class="hi">' + hi + '</div><div class="sub">' + esc(sub) + "</div></div>" +
      '<nav class="sb-card sb-nav" aria-label="Main">' +
      nav.map(function (n) { return '<a href="' + base + n[1] + '"' + (n[3] ? ' aria-current="page"' : "") + ">" + ico(n[0]) + "<span>" + n[2] + "</span>" + (n[4] || "") + "</a>"; }).join("") +
      '<button type="button" data-open-search>' + ico("search") + '<span>Search</span><span class="end"><kbd>' + (MAC ? "⌘K" : "Ctrl K") + "</kbd></span></button>" +
      '<a href="' + base + '../index.html">' + ico("grid") + "<span>All projects</span></a></nav>" +
      '<div class="sb-card sb-nav"><div class="sb-label"><span>Course</span><span>' + done.length + "/" + LESSONS.length + '</span></div><div class="sb-parts">' + parts + "</div></div>" +
      (nx ? '<a class="sb-promo" href="' + href(nx) + '">' + ico("play") + "<span><b>" + (inProgress() === nx ? "Continue" : "Up next") + " · Lesson " + esc(nx.no) + "</b><small>" + esc(nx.title) + "</small></span></a>"
        : '<a class="sb-promo" href="' + base + 'review.html">' + ico("cards") + "<span><b>Course complete</b><small>Keep it fresh with a review round</small></span></a>");
    paintTheme();
  }

  function initShell() {
    var app = $(".bd-app");
    doc.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target : e.target.parentNode;
      var ts = t.closest("[data-theme-set]");
      if (ts) { setTheme(ts.dataset.themeSet, ts); return; }
      if (t.closest("[data-open-search]")) { e.preventDefault(); openPalette(); return; }
      if (t.closest("[data-open-nav]")) { toggleNav(true); return; }
      if (t.closest("[data-close-nav]") || (app && app.classList.contains("nav-open") && t.closest("#sidebar a"))) toggleNav(false);
    });
    doc.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); return; }
      if (e.key === "/" && !typing(e) && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        var hs = $("#hero-search"), r = hs && hs.getBoundingClientRect();
        if (r && r.top > 0 && r.bottom < innerHeight) hs.focus(); else openPalette();
        return;
      }
      if (e.key === "Escape" && app && app.classList.contains("nav-open")) toggleNav(false);
    });
    if (window.matchMedia) {
      var mq = matchMedia("(prefers-color-scheme: dark)");
      var onChange = function () { if (!root.dataset.theme) paintTheme(); };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
    }
    function toggleNav(on) {
      if (!app) return;
      app.classList.toggle("nav-open", on);
      var b = $("[data-open-nav]");
      if (b) b.setAttribute("aria-expanded", String(on));
      if (on) { var first = $("#sidebar a"); if (first) first.focus(); } else if (b) b.focus();
    }
  }

  /* ---------- toast ---------- */
  var toastEl = null, toastTimer = null;
  function toast(html, action, onAction, ms) {
    if (!toastEl) {
      toastEl = h("div", "bd-toast");
      toastEl.setAttribute("role", "status");
      doc.body.appendChild(toastEl);
    }
    clearTimeout(toastTimer);
    toastEl.innerHTML = "<span>" + html + "</span>" + (action ? '<button type="button" class="act">' + action + "</button>" : "") + '<button type="button" class="x" aria-label="Dismiss">' + ico("x").replace("<svg", '<svg width="14" height="14"') + "</button>";
    var hide = function () { toastEl.classList.remove("on"); };
    if (action) $(".act", toastEl).addEventListener("click", function () { hide(); onAction(); });
    $(".x", toastEl).addEventListener("click", hide);
    requestAnimationFrame(function () { toastEl.classList.add("on"); });
    toastTimer = setTimeout(hide, ms || 6000);
  }

  /* ---------- search ---------- */
  var contentWaiters = null;
  function withContent(cb) {
    if (window.BD_CONTENT) { cb(); return; }
    if (contentWaiters) { contentWaiters.push(cb); return; }
    contentWaiters = [cb];
    var s = doc.createElement("script");
    s.src = base + "assets/content.js";
    s.onload = function () { var w = contentWaiters; contentWaiters = null; w.forEach(function (f) { f(); }); };
    s.onerror = function () { contentWaiters = null; };
    doc.head.appendChild(s);
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, ""); }
  var INDEX = null, INDEX_FULL = false;
  function buildIndex() {
    var items = [];
    LESSONS.forEach(function (l) {
      var ph = phaseOf(l);
      items.push({ type: "lesson", title: l.title, sub: l.blurb, meta: "Lesson " + l.no, href: href(l), l: l, T: norm(l.title), X: norm(l.blurb + " " + (ph ? ph.title : "")) });
      var c = window.BD_CONTENT && window.BD_CONTENT[l.id];
      if (!c) return;
      c.s.forEach(function (s) {
        items.push({ type: "section", title: s[1], sub: l.title, snip: s[3] || s[2], meta: l.no, href: href(l, s[0]), l: l, T: norm(s[1]), X: norm(s[2] + " " + s[3]) });
      });
      c.q.forEach(function (q, i) {
        var qt = plain(q[0]), at = plain(q[1]);
        items.push({ type: "question", title: qt, sub: l.title, snip: at, meta: l.no, href: href(l, "q-" + i), l: l, T: norm(qt), X: norm(at) });
      });
    });
    EXS.forEach(function (e) {
      var l = byId(e.lesson);
      items.push({ type: "exercise", title: e.title, sub: e.summary, meta: (e.kind === "api" ? "FastAPI" : "Python") + " · L" + (l ? l.no : e.lesson), href: X.href(e), l: l, T: norm(e.title), X: norm(e.summary + " " + (l ? l.title : "")) });
    });
    INDEX_FULL = !!window.BD_CONTENT;
    return items;
  }
  function search(q) {
    if (!INDEX || (window.BD_CONTENT && !INDEX_FULL)) INDEX = buildIndex();
    var nq = norm(q).trim(), terms = nq.split(/\s+/).filter(Boolean);
    var groups = { lesson: [], section: [], exercise: [], question: [] };
    if (!terms.length) return { groups: groups, terms: [] };
    INDEX.forEach(function (it) {
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i], at = it.T.indexOf(t);
        if (at !== -1) score += at === 0 || /[^a-z0-9]/.test(it.T.charAt(at - 1)) ? 12 : 7;
        else if (it.X.indexOf(t) !== -1) score += 3;
        else return;
      }
      if (terms.length > 1 && it.T.indexOf(nq) !== -1) score += 12;
      score += it.type === "lesson" ? 6 : it.type === "section" || it.type === "exercise" ? 3 : 0;
      groups[it.type].push({ it: it, score: score });
    });
    Object.keys(groups).forEach(function (k) {
      groups[k] = groups[k].sort(function (a, b) { return b.score - a.score; }).slice(0, k === "lesson" || k === "exercise" ? 5 : 6).map(function (x) { return x.it; });
    });
    return { groups: groups, terms: terms };
  }
  function mark(str, terms) {
    if (!terms.length) return esc(str);
    var re = new RegExp("(" + terms.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")", "gi");
    return String(str).split(re).map(function (part, i) { return i % 2 ? "<mark>" + esc(part) + "</mark>" : esc(part); }).join("");
  }
  function excerpt(text, terms, n) {
    var lt = norm(text), at = -1;
    terms.some(function (t) { at = lt.indexOf(t); return at !== -1; });
    if (at < 40) return text.length > n ? text.slice(0, n) + "…" : text;
    var start = text.lastIndexOf(" ", at - 30);
    return "…" + text.slice(start + 1, start + 1 + n) + (start + n < text.length ? "…" : "");
  }
  var ICON_OF = { lesson: "layers", section: "doc", exercise: "code", question: "help" };
  var LABEL_OF = { lesson: "Lessons", section: "Sections", exercise: "Practice", question: "Questions" };
  function resultsHTML(res, prefix) {
    var out = "", n = 0;
    ["lesson", "section", "exercise", "question"].forEach(function (k) {
      var list = res.groups[k];
      if (!list.length) return;
      out += '<div class="pal-group">' + LABEL_OF[k] + "</div>";
      list.forEach(function (it) {
        var sub = it.type === "lesson" || it.type === "exercise" ? mark(it.sub, res.terms) : esc(it.sub) + (it.snip ? " · " + mark(excerpt(it.snip, res.terms, 90), res.terms) : "");
        out += '<a class="pal-item" role="option" id="' + (prefix || "pal") + "-opt-" + n++ + '" href="' + it.href + '"><span class="ic">' + ico(ICON_OF[k]) + '</span><span><span class="tt">' + mark(it.title, res.terms) + '</span><span class="ss" style="display:block">' + sub + '</span></span><span class="meta">' + esc(it.meta) + "</span></a>";
      });
    });
    return { html: out, count: n };
  }
  function bindListNav(input, list, onPick) {
    var sel = -1;
    function opts() { return $$(".pal-item", list); }
    function select(i) {
      var o = opts();
      if (!o.length) { sel = -1; input.removeAttribute("aria-activedescendant"); return; }
      sel = (i + o.length) % o.length;
      o.forEach(function (x, j) { x.setAttribute("aria-selected", String(j === sel)); });
      input.setAttribute("aria-activedescendant", o[sel].id);
      o[sel].scrollIntoView({ block: "nearest" });
    }
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); select(sel + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); select(sel - 1); }
      else if (e.key === "Enter") { var o = opts()[sel] || opts()[0]; if (o) { e.preventDefault(); onPick(o); } }
    });
    list.addEventListener("mousemove", function (e) { var a = e.target.closest(".pal-item"); if (a) { var i = opts().indexOf(a); if (i !== sel) select(i); } });
    return { reset: function () { sel = -1; select(0); } };
  }
  function go(a) {
    if (a.dataset.action) { runAction(a.dataset.action, a); return; }
    var url = new URL(a.href, location.href);
    if (url.pathname === location.pathname && url.hash) { closePalette(); location.hash = url.hash; openFromHash(); }
    else location.href = a.href;
  }

  var pal = null;
  function openPalette() {
    if (!pal) {
      pal = doc.createElement("dialog");
      pal.className = "palette";
      pal.setAttribute("aria-label", "Search");
      pal.innerHTML = '<div class="pal-head">' + ico("search") + '<input type="text" placeholder="Search lessons, sections and questions…" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="pal-list" autocomplete="off" spellcheck="false"><kbd>esc</kbd></div>' +
        '<div class="pal-body" id="pal-list" role="listbox"></div>' +
        '<div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span><span style="margin-left:auto">' + LESSONS.length + " lessons indexed</span></div>";
      doc.body.appendChild(pal);
      var input = $("input", pal), list = $(".pal-body", pal);
      var nav = bindListNav(input, list, go);
      var render = function () {
        var q = input.value;
        if (!q.trim()) { list.innerHTML = quickHTML(); nav.reset(); return; }
        var r = resultsHTML(search(q));
        list.innerHTML = r.count ? r.html : '<div class="pal-empty">No matches for “' + esc(q) + '”. Try a shorter word, like <b>cache</b> or <b>JWT</b>.</div>';
        nav.reset();
      };
      input.addEventListener("input", render);
      list.addEventListener("click", function (e) { var a = e.target.closest(".pal-item"); if (a) { e.preventDefault(); go(a); } });
      pal.addEventListener("click", function (e) { if (e.target === pal) closePalette(); });
      pal.render = render;
    }
    if (pal.open) { closePalette(); return; }
    var inp = $("input", pal);
    inp.value = "";
    pal.render();
    pal.showModal();
    inp.focus();
    withContent(function () { INDEX = null; if (pal.open) pal.render(); });
  }
  function closePalette() { if (pal && pal.open) pal.close(); }
  function quickHTML() {
    var seen = P.seen(), n = 0;
    var item = function (icon, title, sub, url, meta, action) {
      return '<a class="pal-item" role="option" id="pal-opt-' + n++ + '" href="' + (url || "#") + '"' + (action ? ' data-action="' + action + '"' : "") + '><span class="ic">' + ico(icon) + '</span><span><span class="tt">' + esc(title) + '</span><span class="ss" style="display:block">' + esc(sub) + '</span></span><span class="meta">' + esc(meta || "") + "</span></a>";
    };
    var nx = inProgress() || nextLesson();
    var out = '<div class="pal-group">Jump to</div>';
    if (nx) out += item("play", (inProgress() === nx ? "Continue: " : "Next up: ") + nx.title, phaseOf(nx).title, href(nx), "Lesson " + nx.no);
    out += item("home", "Dashboard", "Progress, next up and all lessons", base + "index.html");
    var px = X.next();
    if (EXS.length) out += item("code", px && X.get(px.id) ? "Practice: " + px.title : "Practice", px ? "Write FastAPI and Python against hidden checks" : "Every exercise solved", px ? X.href(px) : base + "practice.html", X.solved().length + "/" + EXS.length + " solved");
    out += item("cards", "Review", "Flashcards from every lesson's questions", base + "review.html", missedCount() ? missedCount() + " to redo" : "");
    out += item(effectiveTheme() === "dark" ? "sun" : "moon", "Switch to " + (effectiveTheme() === "dark" ? "light" : "dark") + " theme", "Appearance", "#", "", "theme");
    var recent = LESSONS.filter(function (l) { return seen[l.id]; }).sort(function (a, b) { return seen[b.id].t - seen[a.id].t; }).slice(0, 4);
    if (recent.length) {
      out += '<div class="pal-group">Recently opened</div>';
      recent.forEach(function (l) { out += item("layers", l.title, ago(seen[l.id].t), href(l), "Lesson " + l.no); });
    }
    return out;
  }
  function runAction(name, el) {
    if (name === "theme") { closePalette(); setTheme(effectiveTheme() === "dark" ? "light" : "dark", el); }
  }

  /* ---------- top bar ---------- */
  var MAC = /Mac|iPhone|iPad/.test(navigator.platform);
  function renderTopbar() {
    var crumbs = $(".topbar .crumbs"), acts = $(".topbar .tb-actions");
    if (!crumbs) return;
    $$(".finder kbd").forEach(function (k) { k.textContent = MAC ? "⌘K" : "Ctrl K"; });
    if (page === "lesson") {
      var L = byId(lessonId), idx = LESSONS.indexOf(L), ph = phaseOf(L);
      crumbs.innerHTML = '<a class="chip-part" href="../index.html#part-' + ph.id + '">Part ' + phaseNo(ph.id) + " · " + esc(ph.title) + '</a><span class="sep">/</span><span class="here">' + esc(L.no) + ". " + esc(L.title) + "</span>";
      var prev = LESSONS[idx - 1], next = LESSONS[idx + 1];
      acts.innerHTML =
        (prev ? '<a class="icon-btn" href="' + prev.file + '" title="Previous: ' + esc(prev.title) + '" aria-label="Previous lesson">' + ico("prev") + "</a>" : '<span class="icon-btn" aria-disabled="true">' + ico("prev") + "</span>") +
        (next ? '<a class="icon-btn" href="' + next.file + '" title="Next: ' + esc(next.title) + '" aria-label="Next lesson">' + ico("next") + "</a>" : '<span class="icon-btn" aria-disabled="true">' + ico("next") + "</span>") +
        '<button class="pill-btn" type="button" data-complete><span class="box"></span><span class="lbl">Mark complete</span></button>';
    } else if (page === "practice") {
      crumbs.innerHTML = '<a href="index.html">Dashboard</a><span class="sep">/</span><span class="here">Practice</span>';
    } else if (page === "review") {
      crumbs.innerHTML = '<a href="index.html">Dashboard</a><span class="sep">/</span><span class="here">Review</span>';
    } else {
      crumbs.innerHTML = '<span class="here">Dashboard</span>';
    }
  }

  /* ---------- lesson page ---------- */
  function initLesson() {
    var L = byId(lessonId);
    if (!L) return;
    var main = $("main"), idx = LESSONS.indexOf(L);

    // table of contents with active section and reading progress
    var heads = $$("h2", main), links = [];
    heads.forEach(function (hd) {
      if (!hd.id) hd.id = BD.slug(hd.textContent);
      links.push('<a href="#' + hd.id + '">' + esc(hd.textContent) + "</a>");
    });
    var words = (main.textContent || "").split(/\s+/).length, mins = Math.max(1, Math.round(words / 220));
    var toc = $(".toc");
    if (toc && heads.length) toc.innerHTML = "<h4>On this page</h4>" + links.join("") + '<div class="toc-meta"><small>Reading · ~' + mins + ' min</small><div class="bar"><i></i></div><small class="pct">0% read</small></div>';
    var hero = $(".lesson-hero", main);
    if (hero && heads.length) {
      var det = h("details", "toc-mobile", "<summary>On this page</summary><nav>" + links.join("") + "</nav>");
      hero.appendChild(det);
      det.addEventListener("click", function (e) { if (e.target.tagName === "A") det.open = false; });
    }
    var activeId = null;
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          activeId = en.target.id;
          if (!toc) return;
          $$("a.active", toc).forEach(function (a) { a.classList.remove("active"); });
          var a = $('a[href="#' + activeId + '"]', toc);
          if (a) a.classList.add("active");
        });
      }, { rootMargin: "-15% 0px -75% 0px" });
      heads.forEach(function (hd) { io.observe(hd); });
    }
    var bar = $(".topbar .progress-mini i"), tbar = toc && $(".toc-meta .bar i", toc), tpct = toc && $(".toc-meta .pct", toc);
    var seenBefore = P.seen()[lessonId];
    P.visit(lessonId);
    var maxPct = seenBefore ? seenBefore.pct || 0 : 0, saveT = 0;
    var onScroll = function () {
      var max = doc.documentElement.scrollHeight - innerHeight, pct = max > 0 ? Math.min(100, (scrollY / max) * 100) : 0;
      if (bar) bar.style.width = pct + "%";
      if (tbar) { tbar.style.width = pct + "%"; tpct.textContent = Math.round(pct) + "% read"; }
      maxPct = Math.max(maxPct, pct);
      var now = Date.now();
      if (now - saveT > 1200) { saveT = now; P.visit(lessonId, { pct: Math.round(maxPct), sec: activeId }); }
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // pick up where you left off
    if (seenBefore && seenBefore.sec && !location.hash && seenBefore.pct < 96 && !P.has(lessonId)) {
      var sh = doc.getElementById(seenBefore.sec);
      if (sh && heads.indexOf(sh) > 0) {
        setTimeout(function () {
          toast("Pick up where you left off: <b>" + esc(sh.textContent) + "</b>", "Jump there", function () { sh.scrollIntoView({ behavior: reduce ? "auto" : "smooth" }); });
        }, 900);
      }
    }

    // quiz: ids for deep links + self-grading
    var graded = P.quiz();
    $$(".quiz details", main).forEach(function (d, i) {
      var key = lessonId + "-" + i;
      d.id = "q-" + i;
      var g = graded[key];
      if (g) d.dataset.grade = g.g;
      var row = h("div", "grade", '<span class="q">How did you do?</span><button type="button" data-g="0">Not yet</button><button type="button" data-g="1">Got it</button>');
      var paint = function () { var r = P.quiz()[key]; $$("button", row).forEach(function (b) { b.classList.toggle("on", !!r && String(r.g) === b.dataset.g); }); };
      paint();
      row.addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b) return;
        var ok = b.dataset.g === "1";
        P.grade(key, ok);
        d.dataset.grade = ok ? 1 : 0;
        paint();
        renderSidebar();
      });
      var ans = $(":scope > div", d);
      if (ans) ans.appendChild(row);
    });

    // completion: top bar pill and end-of-lesson card
    var end = h("div", "lesson-end");
    var card = h("div", "end-card", '<div class="txt"><b>Finished this lesson?</b><span>Mark it complete to track your progress on the dashboard.</span></div>');
    var btn = h("button", "complete-btn", '<span class="box"></span><span class="lbl"></span>');
    btn.type = "button";
    card.appendChild(btn);
    end.appendChild(card);
    var pill = $("[data-complete]");
    var paint = function () {
      var done = P.has(lessonId);
      btn.classList.toggle("done", done);
      $(".lbl", btn).textContent = done ? "Completed" : "Mark as complete";
      if (pill) { pill.classList.toggle("done", done); $(".lbl", pill).textContent = done ? "Completed" : "Mark complete"; pill.setAttribute("aria-pressed", String(done)); pill.setAttribute("aria-label", done ? "Lesson completed" : "Mark lesson complete"); }
    };
    var toggle = function () {
      var on = !P.has(lessonId);
      P.set(lessonId, on);
      paint();
      renderSidebar();
      if (on) {
        var nx = LESSONS[idx + 1], n = P.done().length;
        toast("Lesson " + esc(L.no) + " complete · " + n + " of " + LESSONS.length + " done", nx ? "Next lesson →" : "Open dashboard", function () { location.href = nx ? nx.file : "../index.html"; });
      }
    };
    btn.addEventListener("click", toggle);
    if (pill) pill.addEventListener("click", toggle);
    paint();
    var exs = X.forLesson(lessonId);
    if (exs.length) {
      var pc = h("section", "practice-card");
      pc.setAttribute("aria-label", "Practice this lesson");
      pc.innerHTML = '<div class="pc-head"><span class="pc-ic">' + ico("code") + '</span><div><b>Practice this lesson</b><span>' + exs.length + " exercise" + (exs.length === 1 ? "" : "s") + ". Write the code, run the hidden checks in your browser.</span></div></div>" +
        '<div class="pc-list">' + exs.map(function (e) {
          var done = X.isSolved(e.id);
          return '<a class="pc-item' + (done ? " solved" : "") + '" href="' + X.href(e) + '"><span class="st" aria-label="' + (done ? "Solved" : "Not solved yet") + '"></span><span class="t"><b>' + esc(e.title) + "</b><small>" + esc(e.summary) + '</small></span><span class="tags"><span class="lv ' + e.level + '">' + e.level + '</span><span class="kd">' + (e.kind === "api" ? "FastAPI" : "Python") + "</span></span></a>";
        }).join("") + "</div>";
      end.insertBefore(pc, card);
    }
    var pager = h("nav", "pager");
    pager.setAttribute("aria-label", "Lesson navigation");
    var prev = LESSONS[idx - 1], next = LESSONS[idx + 1];
    if (prev) pager.appendChild(h("a", "prev", "<small>← Previous</small><span>" + esc(prev.no) + ". " + esc(prev.title) + "</span>")).href = prev.file;
    if (next) pager.appendChild(h("a", "next", "<small>Next →</small><span>" + esc(next.no) + ". " + esc(next.title) + "</span>")).href = next.file;
    else pager.appendChild(h("a", "next", "<small>Finished</small><span>Back to the dashboard</span>")).href = "../index.html";
    end.appendChild(pager);
    main.appendChild(end);

    addEventListener("hashchange", openFromHash);
    openFromHash();
  }
  function openFromHash() {
    var m = /^#q-(\d+)$/.exec(location.hash);
    if (!m) return;
    var d = doc.getElementById("q-" + m[1]);
    if (d) { d.open = true; setTimeout(function () { d.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }); }, 60); }
  }

  /* ---------- dashboard ---------- */
  function weekCounts() {
    var at = P.doneAt(), now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    var days = [0, 0, 0, 0, 0, 0, 0], before = 0, added = 0;
    P.done().forEach(function (id) {
      var t = at[id];
      if (!t || t < start.getTime()) { before++; return; }
      var d = Math.min(6, Math.floor((t - start.getTime()) / 86400000));
      days[d]++; added++;
    });
    return { days: days, before: before, added: added, today: (now.getDay() + 6) % 7 };
  }
  function weekSVG(w) {
    var W = 560, H = 150, x0 = 24, x1 = 536, y0 = 18, y1 = 100;
    var vals = [], acc = w.before;
    w.days.forEach(function (c) { acc += c; vals.push(acc); });
    var lo = w.before, hi = Math.max(lo + 2, vals[6]);
    var X = function (i) { return x0 + (i * (x1 - x0)) / 6; }, Y = function (v) { return y1 - ((v - lo) / (hi - lo)) * (y1 - y0); };
    var solid = vals.slice(0, w.today + 1).map(function (v, i) { return (i ? "L" : "M") + X(i).toFixed(1) + "," + Y(v).toFixed(1); }).join("");
    var rest = "M" + X(w.today).toFixed(1) + "," + Y(vals[w.today]).toFixed(1) + "L" + X(6).toFixed(1) + "," + Y(vals[w.today]).toFixed(1);
    var names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], g = "";
    names.forEach(function (n, i) {
      g += '<text class="wk-label' + (i === w.today ? " today" : "") + '" x="' + X(i) + '" y="138" text-anchor="middle">' + n + "</text>";
      if (i < w.today && w.days[i]) g += '<circle class="wk-pt" cx="' + X(i) + '" cy="' + Y(vals[i]) + '" r="4"><title>' + n + ": " + w.days[i] + " completed</title></circle>";
    });
    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Lessons completed this week: ' + w.added + '">' +
      (w.today < 6 ? '<path class="wk-rest" d="' + rest + '"/>' : "") + (w.today ? '<path class="wk-line" d="' + solid + '"/>' : "") + g +
      '<circle class="wk-dot" cx="' + X(w.today) + '" cy="' + Y(vals[w.today]) + '" r="8"><title>Today: ' + w.days[w.today] + " completed</title></circle></svg>";
  }
  function renderDashboard() {
    var done = P.done(), total = LESSONS.length, seen = P.seen(), quiz = P.quiz();
    var nx = inProgress() || nextLesson(), started = inProgress();
    var w = $("#w-next");
    if (w) {
      if (nx) {
        var pct = started && seen[nx.id] ? seen[nx.id].pct || 0 : 0;
        w.href = href(nx);
        w.innerHTML = "<h2>" + (started ? "Continue reading" : done.length ? "Next up" : "Start here") + '</h2><span class="go">' + ico("out") + '</span><p class="next">' + esc(nx.title) + '</p><p class="sub">Lesson ' + esc(nx.no) + " · " + esc(phaseOf(nx).title) + " · " + esc(nx.dur) + "</p>" +
          (started ? '<div class="meter-row"><i><b style="width:' + pct + '%"></b></i><span>' + pct + "% read</span></div>" : "");
      } else {
        w.href = "review.html";
        w.innerHTML = '<h2>All done</h2><span class="go">' + ico("out") + '</span><p class="next">Every lesson complete</p><p class="sub">Keep it fresh with a review round</p>';
      }
    }
    w = $("#w-done");
    if (w) {
      var wk = weekCounts();
      var streak = 0, day = new Date(); day.setHours(0, 0, 0, 0);
      var daysWith = {};
      P.events().forEach(function (e) { var d = new Date(e.t); d.setHours(0, 0, 0, 0); daysWith[d.getTime()] = 1; });
      while (daysWith[day.getTime()]) { streak++; day.setDate(day.getDate() - 1); }
      w.innerHTML = "<h2>Completed</h2>" + '<p class="num">' + done.length + "<small>of " + total + " lessons</small></p>" +
        '<div class="stat-line"><span><b>+' + wk.added + "</b> this week</span><span><b>" + streak + "</b> day" + (streak === 1 ? "" : "s") + " streak</span><span><b>" + Math.round((done.length / total) * 100) + "%</b> of the course</span></div>" +
        '<div class="week">' + weekSVG(wk) + "</div>";
    }
    w = $("#w-quiz");
    if (w) {
      var keys = Object.keys(quiz), got = keys.filter(function (k) { return quiz[k].g === 1; }).length;
      var perL = {};
      keys.forEach(function (k) { var id = k.split("-")[0]; perL[id] = perL[id] || [0, 0]; perL[id][quiz[k].g === 1 ? 0 : 1]++; });
      var weak = Object.keys(perL).filter(function (id) { return perL[id][1] > 0 && byId(id); }).sort(function (a, b) { return perL[b][1] - perL[a][1]; }).slice(0, 3);
      w.innerHTML = '<h2>Check yourself</h2><span class="go">' + ico("out") + '</span><p class="num">' + (keys.length ? Math.round((got / keys.length) * 100) + "%" : "–") + "</p>" +
        (weak.length ? '<ul class="weak">' + weak.map(function (id) { var l = byId(id); return '<li><span class="dot" style="background:var(--warn)"></span><span class="t">' + esc(l.title) + '</span><span class="s">' + perL[id][0] + "/" + (perL[id][0] + perL[id][1]) + "</span></li>"; }).join("") + "</ul>"
          : '<p class="empty-note">' + (keys.length ? got + " of " + keys.length + " answered right. Nothing to redo." : "120 questions from the end of every lesson. Flip, answer, grade yourself.") + "</p>");
    }
    w = $("#w-gauge");
    if (w) {
      var all = LESSONS.reduce(function (a, l) { return a + secs(l.dur); }, 0);
      var got2 = LESSONS.filter(function (l) { return done.indexOf(l.id) !== -1; }).reduce(function (a, l) { return a + secs(l.dur); }, 0);
      var p2 = all ? got2 / all : 0, len = Math.PI * 100;
      w.innerHTML = "<h2>Video covered</h2><p class=\"hint\">Hours of the series behind lessons you've completed</p>" +
        '<div class="gauge"><svg viewBox="0 0 240 140" aria-hidden="true"><defs><linearGradient id="bd-gauge-grad" x1="0" x2="1"><stop offset="0" stop-color="#3a36c9"/><stop offset=".6" stop-color="#6d63ff"/><stop offset="1" stop-color="#4be37f"/></linearGradient></defs>' +
        '<path class="g-track" d="M20 120 A100 100 0 0 1 220 120"/><path class="g-fill" d="M20 120 A100 100 0 0 1 220 120" stroke-dasharray="' + len.toFixed(1) + '" stroke-dashoffset="' + len.toFixed(1) + '"/></svg>' +
        '<div class="g-val"><b>' + Math.round(p2 * 100) + "%</b><small>" + hours(got2) + " of " + hours(all) + " h</small></div></div>";
      var fill = $(".g-fill", w);
      requestAnimationFrame(function () { setTimeout(function () { fill.setAttribute("stroke-dashoffset", (len * (1 - p2)).toFixed(1)); }, 80); });
    }
    w = $("#w-parts");
    if (w) {
      var curPh = nx ? nx.phase : "";
      w.innerHTML = '<h2>By part</h2><p class="hint">Share of each part completed</p><div class="bars">' + PHASES.map(function (p, i) {
        var items = LESSONS.filter(function (l) { return l.phase === p.id; }), n = items.filter(function (l) { return done.indexOf(l.id) !== -1; }).length;
        return '<a href="#part-' + p.id + '"' + (p.id === curPh ? ' class="cur"' : "") + ' title="Part ' + (i + 1) + " · " + esc(p.title) + ": " + n + " of " + items.length + ' lessons"><span class="col"><i style="height:0%" data-h="' + Math.max(3, (n / items.length) * 100) + '"></i></span><span>P' + (i + 1) + "</span></a>";
      }).join("") + "</div>";
      var bars = $$(".bars i", w);
      setTimeout(function () { bars.forEach(function (i) { i.style.height = i.dataset.h + "%"; }); }, 120);
    }
    w = $("#w-activity");
    if (w) {
      var rows = [], ev = P.events();
      ev.forEach(function (e) {
        var last = rows[rows.length - 1];
        if (e.k === "quiz" && last && last.k === "quiz" && last.id === e.id && last.t - e.t < 3600000) { last.n++; last.ok += e.ok; return; }
        if (e.k === "undo") return;
        rows.push({ k: e.k, id: e.id, x: e.x, t: e.t, n: e.k === "review" ? e.n : 1, ok: e.k === "review" ? e.ok : e.ok || 0 });
      });
      rows = rows.filter(function (r) { return r.k === "review" || (r.k === "px" ? X.byId(r.x) : byId(r.id)); }).slice(0, 6);
      var lk = function (id) { var l = byId(id); return '<a href="' + href(l) + '">' + esc(l.title) + "</a>"; };
      w.innerHTML = "<h2>Recent activity</h2>" + (rows.length ? '<ul class="activity">' + rows.map(function (r) {
        var icon = r.k === "done" ? '<span class="ic ok">' + ico("check") + "</span>" : r.k === "start" ? '<span class="ic acc">' + ico("flag") + "</span>" : r.k === "px" ? '<span class="ic ok">' + ico("code") + "</span>" : '<span class="ic warn">' + ico("cards") + "</span>";
        var ex = r.k === "px" ? X.byId(r.x) : null;
        var txt = ex ? 'Solved <a href="' + X.href(ex) + '">' + esc(ex.title) + "</a>" : r.k === "done" ? "Completed " + lk(r.id) : r.k === "start" ? "Started " + lk(r.id) : r.k === "review" ? "Reviewed " + r.n + " question" + (r.n === 1 ? "" : "s") + " · " + r.ok + " right" : "Checked " + r.n + " answer" + (r.n === 1 ? "" : "s") + " in " + lk(r.id) + " · " + r.ok + "/" + r.n;
        return "<li>" + icon + '<span class="t">' + txt + '</span><span class="when">' + ago(r.t) + "</span></li>";
      }).join("") + "</ul>" : '<p class="empty-note">Your activity shows up here as you open lessons, complete them, answer questions and solve exercises.</p>');
    }
    w = $("#w-practice");
    if (w && EXS.length) {
      var pst = X.state(), solvedN = X.solved().length, nxp = X.next();
      var lv = ["easy", "medium", "hard"].map(function (k) {
        var all = EXS.filter(function (e) { return e.level === k; });
        return [k, all.filter(function (e) { return pst[e.id] && pst[e.id].s; }).length, all.length];
      });
      var lnoOf = function (e) { var l = byId(e.lesson); return l ? l.no : e.lesson; };
      w.innerHTML = '<div class="pw-stats"><h2>Practice</h2><p class="hint">FastAPI and Python exercises for every lesson, graded by hidden checks in your browser</p>' +
        '<p class="num">' + solvedN + "<small>of " + EXS.length + ' solved</small></p><div class="pw-levels">' +
        lv.map(function (x) { return '<div><span class="lv ' + x[0] + '">' + x[0] + '</span><i><b style="width:' + (x[2] ? (x[1] / x[2]) * 100 : 0) + '%"></b></i><span class="c">' + x[1] + "/" + x[2] + "</span></div>"; }).join("") + "</div></div>" +
        (nxp ? '<a class="pw-next" href="' + X.href(nxp) + '"><span class="pw-bar"><i></i><i></i><i></i><span>main.py</span></span><span class="pw-body"><small>' + (pst[nxp.id] ? "Pick up where you left off" : "Next exercise") + " · Lesson " + esc(lnoOf(nxp)) + " · " + (nxp.kind === "api" ? "FastAPI" : "Python") + "</small><b>" + esc(nxp.title) + "</b><span>" + esc(nxp.summary) + '</span><span class="pw-go">Open in the editor ' + ico("out") + "</span></span></a>"
          : '<a class="pw-next" href="practice.html"><span class="pw-body"><small>All solved</small><b>Every exercise passes its checks.</b><span>Open any of them again to try a cleaner solution.</span><span class="pw-go">Open practice ' + ico("out") + "</span></span></a>");
    }
    renderLessonList();
  }

  function renderLessonList() {
    var host = $("#roadmap");
    if (!host) return;
    var done = P.done(), seen = P.seen(), nx = inProgress() || nextLesson();
    var filter = load("bd-list-filter", "all"), view = load("bd-list-view", "grid");
    var counts = { all: LESSONS.length, todo: LESSONS.length - done.length, done: done.length };
    $$("[data-filter]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
      var c = $(".c", b); if (c) c.textContent = counts[b.dataset.filter];
    });
    $$("[data-view]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.view === view)); });
    var html = "";
    PHASES.forEach(function (p, i) {
      var items = LESSONS.filter(function (l) { return l.phase === p.id; });
      var n = items.filter(function (l) { return done.indexOf(l.id) !== -1; }).length;
      var shown = items.filter(function (l) { var d = done.indexOf(l.id) !== -1; return filter === "all" || (filter === "done" ? d : !d); });
      if (!shown.length) return;
      html += '<section class="phase" id="part-' + p.id + '"><div class="phase-head"><span class="num">Part ' + (i + 1) + "</span><h3>" + esc(p.title) + '</h3><span class="pp"><i><b style="width:' + (n / items.length) * 100 + '%"></b></i>' + n + "/" + items.length + "</span><p>" + esc(p.blurb) + '</p></div><div class="lesson-grid' + (view === "list" ? " list" : "") + '">' +
        shown.map(function (l) {
          var d = done.indexOf(l.id) !== -1, s = !d && seen[l.id];
          return '<a class="lesson-card' + (d ? " done" : s ? " started" : "") + '" href="' + href(l) + '">' + (nx && nx.id === l.id ? '<span class="tag-now">' + (s ? "Continue" : "Next") + "</span>" : "") +
            '<div class="top"><span class="no">' + esc(l.no) + "</span><span>·</span><span>" + esc(l.dur) + '</span><span class="tick" aria-label="' + (d ? "Completed" : s ? "In progress" : "Not started") + '"></span></div><h3>' + esc(l.title) + "</h3><p>" + esc(l.blurb) + "</p></a>";
        }).join("") + "</div></section>";
    });
    host.innerHTML = html || '<div class="no-match">' + (filter === "done" ? "No completed lessons yet. Finish one and it shows up here." : "Every lesson is complete. Nice work.") + "</div>";
  }

  function initDashboard() {
    renderDashboard();
    doc.addEventListener("click", function (e) {
      var f = e.target.closest("[data-filter]"), v = e.target.closest("[data-view]");
      if (f) { save("bd-list-filter", f.dataset.filter); renderLessonList(); }
      if (v) { save("bd-list-view", v.dataset.view); renderLessonList(); }
    });
    // hero search with a live dropdown
    var input = $("#hero-search"), drop = $("#search-drop");
    if (!input || !drop) return;
    var nav = bindListNav(input, drop, go);
    var render = function () {
      var q = input.value.trim();
      if (!q) { drop.hidden = true; input.setAttribute("aria-expanded", "false"); return; }
      var r = resultsHTML(search(q), "hs");
      drop.innerHTML = r.count ? r.html : '<div class="pal-empty">No matches for “' + esc(q) + "”.</div>";
      drop.hidden = false;
      input.setAttribute("aria-expanded", "true");
      nav.reset();
    };
    input.addEventListener("focus", function () { withContent(function () { INDEX = null; render(); }); });
    input.addEventListener("input", function () { withContent(render); });
    input.addEventListener("keydown", function (e) { if (e.key === "Escape") { input.value = ""; render(); } });
    drop.addEventListener("click", function (e) { var a = e.target.closest(".pal-item"); if (a) { e.preventDefault(); go(a); } });
    doc.addEventListener("click", function (e) { if (!e.target.closest(".search")) drop.hidden = true; });
    $$("[data-q]").forEach(function (b) {
      b.addEventListener("click", function () { input.value = b.dataset.q; input.focus(); withContent(render); });
    });
  }

  /* ---------- review deck ---------- */
  function initReview() {
    var host = $("#deck");
    if (!host) return;
    withContent(function () {
      var C = window.BD_CONTENT, all = [];
      LESSONS.forEach(function (l) { (C[l.id] ? C[l.id].q : []).forEach(function (q, i) { all.push({ key: l.id + "-" + i, l: l, i: i, q: q[0], a: q[1] }); }); });
      var modeSel = $("#rv-mode"), lessonSel = $("#rv-lesson"), sizeSel = $("#rv-size");
      lessonSel.innerHTML = '<option value="">All lessons</option>' + LESSONS.map(function (l) { return '<option value="' + l.id + '">' + esc(l.no) + ". " + esc(l.title) + "</option>"; }).join("");
      var qs = new URLSearchParams(location.search);
      if (qs.get("lesson") && byId(qs.get("lesson"))) lessonSel.value = qs.get("lesson");
      var deck = [], at = 0, score = 0, missed = [], shown = false;

      function stats() {
        var q = P.quiz(), keys = Object.keys(q).filter(function (k) { return all.some(function (x) { return x.key === k; }); });
        var got = keys.filter(function (k) { return q[k].g === 1; }).length;
        $("#rv-stats").innerHTML = "<div><small>Answered</small><b>" + keys.length + "<span class=\"muted\" style=\"font-size:15px\"> / " + all.length + "</span></b></div><div><small>Accuracy</small><b>" + (keys.length ? Math.round((got / keys.length) * 100) + "%" : "–") + "</b></div>" +
          "<div><small>To redo</small><b>" + keys.filter(function (k) { return q[k].g === 0; }).length + "</b></div><div><small>Mastered</small><b>" + keys.filter(function (k) { return q[k].g === 1 && q[k].ok >= 2; }).length + "</b></div>";
      }
      function build() {
        var q = P.quiz(), pool = all.filter(function (x) { return !lessonSel.value || x.l.id === lessonSel.value; });
        var mode = modeSel.value;
        if (mode === "shuffle") pool = shuffle(pool);
        else if (mode === "smart") {
          var rank = function (x) { var r = q[x.key]; return !r ? 1 : r.g === 0 ? 0 : 2; };
          pool = shuffle(pool).sort(function (a, b) {
            var d = rank(a) - rank(b);
            if (d) return d;
            var ra = q[a.key], rb = q[b.key];
            return (ra ? ra.t : 0) - (rb ? rb.t : 0);
          });
        }
        var size = +sizeSel.value;
        deck = size ? pool.slice(0, size) : pool;
        at = 0; score = 0; missed = [];
        show();
      }
      function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
      function show() {
        shown = false;
        host.className = "flash";
        void host.offsetWidth;
        host.classList.add("enter");
        if (at >= deck.length) { finish(); return; }
        var c = deck[at], r = P.quiz()[c.key];
        host.innerHTML = '<div class="fl-top"><a href="' + href(c.l, "q-" + c.i) + '">Lesson ' + esc(c.l.no) + " · " + esc(c.l.title) + "</a>" + (r ? '<span class="chip ' + (r.g ? "ok" : "warn") + '">' + (r.g ? "got it last time" : "missed last time") + "</span>" : '<span class="chip acc">new</span>') +
          '<span class="prog"><i><b style="width:' + (at / deck.length) * 100 + '%"></b></i>' + (at + 1) + " / " + deck.length + "</span></div>" +
          '<div class="fl-q">' + c.q + "</div><div class=\"fl-slot\"></div>" +
          '<div class="fl-act"><button class="btn-main" type="button" data-act="reveal">Show answer</button><button class="btn-ghost" type="button" data-act="skip">Skip</button><span class="k"><kbd>Space</kbd> reveal</span></div>';
      }
      function reveal() {
        if (shown || at >= deck.length) return;
        shown = true;
        var c = deck[at];
        $(".fl-slot", host).innerHTML = '<div class="fl-a">' + c.a + "</div>";
        $(".fl-act", host).innerHTML = '<button class="btn-ghost btn-miss" type="button" data-act="miss">Not yet</button><button class="btn-ghost btn-got" type="button" data-act="got">Got it</button><span class="k"><kbd>1</kbd> not yet <kbd>2</kbd> got it</span>';
        $("[data-act=got]", host).focus({ preventScroll: true });
      }
      function grade(ok) {
        if (!shown) return;
        var c = deck[at];
        P.grade(c.key, ok, true);
        if (ok) score++; else missed.push(c);
        at++;
        stats();
        show();
      }
      function finish() {
        if (deck.length) P.log({ k: "review", n: deck.length, ok: score });
        renderSidebar();
        host.className = "flash done-card enter";
        host.innerHTML = deck.length ? '<div class="fl-top"><span>Round complete</span></div><p class="score">' + score + "/" + deck.length + '</p><p class="muted" style="margin:0">' + (score === deck.length ? "A perfect round." : missed.length + " to revisit. Open the lesson to reread the section, then try again.") + "</p>" +
          (missed.length ? '<ul class="missed">' + missed.map(function (c) { return '<li><a href="' + href(c.l, "q-" + c.i) + '"><small>Lesson ' + esc(c.l.no) + " · " + esc(c.l.title) + "</small>" + plain(c.q) + "</a></li>"; }).join("") + "</ul>" : "") +
          '<div class="fl-act"><button class="btn-main" type="button" data-act="again">' + ico("redo").replace("<svg", '<svg width="17" height="17"') + ' Another round</button><a class="btn-ghost" href="index.html">Back to dashboard</a></div>'
          : '<div class="fl-q">Nothing to review with these settings.</div><p class="muted">Pick another lesson or switch to “All lessons”.</p>';
      }
      host.addEventListener("click", function (e) {
        var b = e.target.closest("[data-act]");
        if (!b) return;
        var a = b.dataset.act;
        if (a === "reveal") reveal(); else if (a === "got") grade(true); else if (a === "miss") grade(false);
        else if (a === "skip") { at++; show(); } else if (a === "again") build();
      });
      doc.addEventListener("keydown", function (e) {
        if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || (pal && pal.open)) return;
        if ((e.key === " " || e.key === "Enter") && !shown && !e.target.closest("button,a")) { e.preventDefault(); reveal(); }
        else if (e.key === "1") grade(false);
        else if (e.key === "2") grade(true);
      });
      [modeSel, lessonSel, sizeSel].forEach(function (s) { s.addEventListener("change", build); });
      stats();
      build();
    });
  }

  function init() {
    initShell();
    renderSidebar();
    renderTopbar();
    if (page === "lesson") initLesson();
    if (page === "home") initDashboard();
    if (page === "review") initReview();
    paintTheme();
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init); else init();
})();
