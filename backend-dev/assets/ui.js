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
  /* ---------- spaced repetition store (the Review page) ----------
     Each card's state: i = interval in days (0 = still learning, comes back this session),
     e = ease, d = the day it is due, r = reviews, l = lapses (forgotten after it was learned). */
  function dayNo() { var d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); }
  var S = BD.srs = {
    all: function () { return load("bd-srs", {}); },
    next: function (s, g) { // SM-2 style: 1 again, 2 hard, 3 good, 4 easy
      s = Object.assign({ i: 0, e: 2.5, r: 0, l: 0 }, s || {});
      var learning = !s.i;
      if (g === 1) { if (!learning) s.l += 1; s.e = Math.max(1.3, s.e - 0.2); s.i = 0; }
      else if (learning) { s.i = g === 2 ? 0 : g === 3 ? 1 : 4; if (g === 4) s.e += 0.15; }
      else if (g === 2) { s.e = Math.max(1.3, s.e - 0.15); s.i = Math.max(s.i + 1, Math.round(s.i * 1.2)); }
      else if (g === 3) s.i = Math.max(s.i + 1, Math.round(s.i * s.e));
      else { s.e += 0.15; s.i = Math.max(s.i + 2, Math.round(s.i * s.e * 1.3)); }
      s.i = Math.min(s.i, 365);
      s.r += 1; s.d = dayNo() + s.i; s.t = Date.now();
      return s;
    },
    grade: function (key, g) { var all = this.all(); all[key] = this.next(all[key], g); save("bd-srs", all); return all[key]; },
    level: function (s) { return !s ? "new" : s.i >= 21 ? "mastered" : "learning"; },
    due: function (prefix) { var t = dayNo(), a = this.all(); return Object.keys(a).filter(function (k) { return a[k].d <= t && (!prefix || k.indexOf(prefix) === 0); }).length; },
    day: function (deck) { var l = load("bd-srs-day", {}); return l.d === dayNo() && l[deck] ? l[deck] : { n: 0, r: 0, x: 0 }; },
    bump: function (deck, field, n) {
      var l = load("bd-srs-day", {});
      if (l.d !== dayNo()) l = { d: dayNo() };
      l[deck] = Object.assign({ n: 0, r: 0, x: 0 }, l[deck]);
      l[deck][field] += n;
      save("bd-srs-day", l);
    }
  };
  function when(days) { return days <= 0 ? "soon" : days < 14 ? days + "d" : days < 60 ? Math.round(days / 7) + "w" : days < 365 ? Math.round(days / 30) + "mo" : "1y"; }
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
    var pct = Math.round((done.length / LESSONS.length) * 100);
    var due = S.due();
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
      return '<details class="sb-part"' + (open ? " open" : "") + '><summary><span class="pn">' + (i + 1) + '</span><span class="pt" title="' + esc(p.title) + '">' + esc(p.title) + '</span><span class="pc">' + n + "/" + items.length + '</span><span class="pbar"><i style="width:' + (n / items.length) * 100 + '%"></i></span></summary><ol>' +
        items.map(function (l) {
          var isDone = done.indexOf(l.id) !== -1;
          return '<li><a href="' + href(l) + '"' + (cur && cur.id === l.id ? ' aria-current="page"' : "") + (isDone ? ' class="done"' : "") + '><span class="no">' + (isDone ? "✓" : l.no) + "</span><span>" + esc(l.title) + "</span></a></li>";
        }).join("") + "</ol></details>";
    }).join("");
    sb.innerHTML =
      '<a class="sb-brand" href="' + base + 'index.html"><span class="logo">BE</span><span>Backend Dev</span></a>' +
      '<div class="sb-card sb-prog"><div class="row"><span class="txt"><b>' + done.length + "</b>/" + LESSONS.length + " lessons<small>" + pct + "%</small></span>" +
      '<div class="theme-seg" role="group" aria-label="Theme"><button type="button" data-theme-set="dark" aria-label="Dark theme" title="Dark theme">' + ico("moon") + '</button><button type="button" data-theme-set="light" aria-label="Light theme" title="Light theme">' + ico("sun") + "</button></div></div>" +
      '<span class="bar" role="progressbar" aria-label="Lessons completed" aria-valuemin="0" aria-valuemax="' + LESSONS.length + '" aria-valuenow="' + done.length + '"><i style="width:' + pct + '%"></i></span></div>' +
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
  function withContent(cb) { // lesson sections and questions (content.js) plus flashcards (recall-data.js)
    if (window.BD_CONTENT && window.BD_RECALL) { cb(); return; }
    if (contentWaiters) { contentWaiters.push(cb); return; }
    contentWaiters = [cb];
    var need = [!window.BD_CONTENT && "content.js", !window.BD_RECALL && "recall-data.js"].filter(Boolean), left = need.length;
    var done = function () { if (--left) return; var w = contentWaiters; contentWaiters = null; w.forEach(function (f) { f(); }); };
    need.forEach(function (f) {
      var s = doc.createElement("script");
      s.src = base + "assets/" + f;
      s.onload = s.onerror = done; // a missing file just means fewer results
      doc.head.appendChild(s);
    });
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, ""); }
  var INDEX = null, INDEX_SIG = 0;
  function indexSig() { return (window.BD_CONTENT ? 1 : 0) + (window.BD_RECALL ? 2 : 0); }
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
    var R = window.BD_RECALL;
    if (R) R.cards.forEach(function (c) {
      var qt = plain(c.q), at = plain(c.a), tp = (R.topics.filter(function (t) { return t.id === c.t; })[0] || {}).title || "";
      items.push({ type: "card", title: qt, sub: tp, snip: at, meta: "Card", href: base + "review.html?card=e:" + c.id, T: norm(qt), X: norm(at + " " + tp) });
    });
    INDEX_SIG = indexSig();
    return items;
  }
  function search(q) {
    if (!INDEX || INDEX_SIG !== indexSig()) INDEX = buildIndex();
    var nq = norm(q).trim(), terms = nq.split(/\s+/).filter(Boolean);
    var groups = { lesson: [], section: [], exercise: [], card: [], question: [] };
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
  var ICON_OF = { lesson: "layers", section: "doc", exercise: "code", card: "cards", question: "help" };
  var LABEL_OF = { lesson: "Lessons", section: "Sections", exercise: "Practice", card: "Flashcards", question: "Lesson questions" };
  function resultsHTML(res, prefix) {
    var out = "", n = 0;
    ["lesson", "section", "exercise", "card", "question"].forEach(function (k) {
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
    out += item("cards", "Review", "Flashcards with spaced repetition: backend essentials and lesson questions", base + "review.html", S.due() ? S.due() + " due" : "");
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
    var done = P.done(), total = LESSONS.length, seen = P.seen();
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
      var srs = S.all(), ess = (window.BD_RECALL ? window.BD_RECALL.cards : []).map(function (c) { return S.level(srs["e:" + c.id]); });
      var em = ess.filter(function (x) { return x === "mastered"; }).length, el = ess.filter(function (x) { return x === "learning"; }).length, dueNow = S.due();
      w.innerHTML = '<h2>Daily review</h2><span class="go">' + ico("out") + '</span><p class="num">' + dueNow + "<small>" + (dueNow === 1 ? "card" : "cards") + " due</small></p>" +
        (ess.length ? '<div class="wq-m">' + mbar(em, el, ess.length) + '<p class="empty-note">' + (em + el ? em + " mastered · " + el + " learning · " + (ess.length - em - el) + " new of " + ess.length + " backend essentials"
          : ess.length + " questions every backend engineer should answer from memory. Ten new a day, spaced repetition does the rest.") + "</p></div>" : "");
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
  function mbar(m, l, n, cls) {
    n = n || 1;
    return '<span class="rc-mbar' + (cls ? " " + cls : "") + '" role="img" aria-label="' + m + " mastered, " + l + " learning, " + Math.max(0, n - m - l) + ' new"><i class="m" style="width:' + (m / n) * 100 + '%"></i><i class="l" style="width:' + (l / n) * 100 + '%"></i></span>';
  }

  function initReview() {
    var root = $("#rc");
    if (!root) return;
    withContent(function () {
      var C = window.BD_CONTENT || {}, R = window.BD_RECALL || { topics: [], cards: [] };
      var DECKS = {
        e: { name: "Backend essentials", all: "All topics", topics: R.topics, cards: [] },
        q: { name: "Lesson questions", all: "All lessons", topics: LESSONS.map(function (l) { return { id: l.id, title: l.no + ". " + l.title }; }), cards: [] }
      };
      R.cards.forEach(function (c) { DECKS.e.cards.push({ key: "e:" + c.id, id: c.id, topic: c.t, q: c.q, a: c.a, l: c.l ? byId(c.l) : null, h: c.h }); });
      LESSONS.forEach(function (l) {
        (C[l.id] ? C[l.id].q : []).forEach(function (q, i) { DECKS.q.cards.push({ key: "q:" + l.id + "-" + i, id: l.id + "-" + i, topic: l.id, q: q[0], a: q[1], l: l, h: "q-" + i }); });
      });

      var ui = Object.assign({ deck: "e", view: "study", topic: "", per: 10 }, load("bd-rc-ui", {}));
      var qs = new URLSearchParams(location.search), focusKey = qs.get("card");
      if (qs.get("lesson") && byId(qs.get("lesson"))) { ui.deck = "q"; ui.topic = qs.get("lesson"); ui.view = "study"; }
      if (focusKey) { ui.deck = focusKey.charAt(0) === "q" ? "q" : "e"; ui.topic = ""; ui.view = "browse"; }
      if (!DECKS[ui.deck] || !DECKS[ui.deck].cards.length) ui.deck = DECKS.e.cards.length ? "e" : "q";
      var saveUi = function () { save("bd-rc-ui", { deck: ui.deck, view: ui.view, topic: ui.topic, per: ui.per }); };

      var host = $("#deck"), list = $("#rc-list"), topicSel = $("#rc-topic"), perSel = $("#rc-per"), findIn = $("#rc-q"), statusSel = $("#rc-status");
      var queue = [], pos = 0, shown = false, mode = "study", tally = { 1: 0, 2: 0, 3: 0, 4: 0 }, missed = [];

      function deck() { return DECKS[ui.deck]; }
      function topicTitle(id) { var t = deck().topics.filter(function (x) { return x.id === id; })[0]; return t ? t.title : ""; }
      function pool() { return deck().cards.filter(function (c) { return !ui.topic || c.topic === ui.topic; }); }
      function newLeft() { var d = S.day(ui.deck); return Math.max(0, +ui.per + d.x - d.n); }
      function learnLink(c) { return c.l ? '<a class="rc-learn" href="' + href(c.l, c.h) + '">' + ico("doc") + "<span>Learn it: Lesson " + esc(c.l.no) + " · " + esc(c.l.title) + "</span></a>" : ""; }
      function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
      // New cards: one per topic in turn, so a day's batch mixes subjects. Lesson questions: lessons you finished first.
      function newOrder(cards) {
        if (ui.deck === "q") {
          var done = P.done();
          return cards.slice().sort(function (a, b) { return (done.indexOf(b.topic) !== -1) - (done.indexOf(a.topic) !== -1); });
        }
        var by = {}, order = [], out = [];
        cards.forEach(function (c) { if (!by[c.topic]) { by[c.topic] = []; order.push(c.topic); } by[c.topic].push(c); });
        for (var r = 0; out.length < cards.length; r++) order.forEach(function (t) { if (by[t][r]) out.push(by[t][r]); });
        return out;
      }
      function counts(cards) {
        var st = S.all(), t = dayNo(), o = { n: cards.length, m: 0, l: 0, due: 0, fresh: 0, tomorrow: 0 };
        cards.forEach(function (c) {
          var s = st[c.key], lv = S.level(s);
          if (lv === "mastered") o.m++; else if (lv === "learning") o.l++; else o.fresh++;
          if (s && s.d <= t) o.due++;
          if (s && s.d === t + 1) o.tomorrow++;
        });
        return o;
      }

      /* ---------- header: decks, views, mastery, stats */
      function paint() {
        $$("[data-deck]", root).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.deck === ui.deck)); $(".n", b).textContent = DECKS[b.dataset.deck].cards.length; });
        $$("[data-view]", root).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.view === ui.view)); });
        $("#rc-study").hidden = ui.view !== "study";
        $("#rc-browse").hidden = ui.view !== "browse";
        var all = counts(deck().cards);
        var mh = mbar(all.m, all.l, all.n) + '<div class="rc-legend"><span><i class="m"></i><b>' + all.m + "</b> mastered</span><span><i class=\"l\"></i><b>" + all.l + "</b> learning</span><span><i class=\"n\"></i><b>" + all.fresh + "</b> new</span>" +
          '<span class="muted">Mastered: next review is 3+ weeks away</span></div>';
        $("#rc-mastery").innerHTML = mh;
        $("#rc-mastery-b").innerHTML = mh;
        topicSel.innerHTML = '<option value="">' + deck().all + " (" + deck().cards.length + ")</option>" + deck().topics.map(function (t) {
          var n = deck().cards.filter(function (c) { return c.topic === t.id; }).length;
          return n ? '<option value="' + t.id + '"' + (t.id === ui.topic ? " selected" : "") + ">" + esc(t.title) + " (" + n + ")</option>" : "";
        }).join("");
        perSel.value = String(ui.per);
        stats();
      }
      function stats() {
        var p = counts(pool()), d = S.day(ui.deck);
        $("#rv-stats").innerHTML = "<div><small>Due now</small><b>" + p.due + "</b></div><div><small>New today</small><b>" + Math.min(newLeft(), p.fresh) + "</b></div>" +
          "<div><small>Reviewed today</small><b>" + d.r + "</b></div><div><small>Mastered</small><b>" + p.m + '<span class="muted" style="font-size:15px"> / ' + p.n + "</span></b></div>";
      }

      /* ---------- study session */
      function start() {
        mode = "study";
        var st = S.all(), t = dayNo(), cards = pool();
        var due = cards.filter(function (c) { return st[c.key] && st[c.key].d <= t; }).sort(function (a, b) { return st[a.key].d - st[b.key].d || st[a.key].i - st[b.key].i; });
        var fresh = newOrder(cards.filter(function (c) { return !st[c.key]; })).slice(0, newLeft());
        queue = [];
        var di = 0, ni = 0; // three reviews, then a new card
        while (di < due.length || ni < fresh.length) {
          for (var k = 0; k < 3 && di < due.length; k++) queue.push(due[di++]);
          if (ni < fresh.length) queue.push(fresh[ni++]);
        }
        pos = 0; tally = { 1: 0, 2: 0, 3: 0, 4: 0 }; missed = [];
        show();
      }
      function cram() {
        var st = S.all();
        mode = "cram";
        queue = shuffle(pool().filter(function (c) { return st[c.key]; })).slice(0, 10);
        pos = 0; tally = { 1: 0, 2: 0, 3: 0, 4: 0 }; missed = [];
        show();
      }
      function show() {
        shown = false;
        host.className = "flash";
        void host.offsetWidth;
        host.classList.add("enter");
        if (pos >= queue.length) { finish(); return; }
        var c = queue[pos], s = S.all()[c.key];
        var tag = mode === "cram" ? '<span class="chip">practice</span>' : !s ? '<span class="chip acc">new</span>' : !s.i ? '<span class="chip warn">relearning</span>' : '<span class="chip ok">review</span>';
        host.innerHTML = '<div class="fl-top"><span class="rc-topicname">' + esc(topicTitle(c.topic)) + "</span>" + tag +
          '<span class="prog"><i><b style="width:' + (pos / queue.length) * 100 + '%"></b></i>' + (queue.length - pos) + " left</span></div>" +
          '<div class="fl-q">' + c.q + "</div>" +
          '<div class="fl-slot"><textarea class="rc-type" rows="3" aria-label="Your answer, optional" placeholder="Answer from memory before you flip. Type the key points (' + (MAC ? "⌘" : "Ctrl") + '+Enter flips), or say them out loud."></textarea></div>' +
          '<div class="fl-act"><button class="btn-main" type="button" data-act="reveal">Show answer</button><span class="k"><kbd>Space</kbd> flip</span></div>';
      }
      function reveal() {
        if (shown || pos >= queue.length) return;
        shown = true;
        var c = queue[pos], s = S.all()[c.key], typed = $(".rc-type", host).value.trim();
        $(".fl-slot", host).innerHTML = (typed ? '<div class="rc-yours"><small>Your answer</small><p>' + esc(typed) + "</p></div>" : "") +
          '<div class="fl-a">' + c.a + "</div>" + learnLink(c);
        var btn = function (g, name) {
          var label = mode === "cram" && g > 1 ? "no change" : when(S.next(s, g).i);
          return '<button type="button" class="rc-g g' + g + '" data-g="' + g + '"><b>' + name + "</b><small>" + label + "</small></button>";
        };
        $(".fl-act", host).innerHTML = '<div class="rc-grades" role="group" aria-label="How well did you remember it?">' + btn(1, "Again") + btn(2, "Hard") + btn(3, "Good") + btn(4, "Easy") + "</div>" +
          '<span class="k"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd></span>';
        $(".rc-g.g3", host).focus({ preventScroll: true });
      }
      function grade(g) {
        if (!shown || pos >= queue.length) return;
        var c = queue[pos], fresh = !S.all()[c.key];
        if (mode === "cram") { if (g === 1) S.grade(c.key, 1); }
        else {
          S.grade(c.key, g);
          if (fresh) S.bump(ui.deck, "n", 1);
          S.bump(ui.deck, "r", 1);
        }
        if (ui.deck === "q") P.grade(c.id, g > 1, true);
        tally[g]++;
        if (g === 1 && missed.indexOf(c) === -1) missed.push(c);
        // Not learned yet: it comes back a few cards later in this session.
        if (g === 1 || (mode === "study" && !S.all()[c.key].i)) queue.splice(Math.min(queue.length, pos + 1 + (g === 1 ? 3 : 6)), 0, c);
        pos++;
        paint();
        show();
      }
      function finish() {
        var done = tally[1] + tally[2] + tally[3] + tally[4], st = S.all();
        if (done) P.log({ k: "review", n: done, ok: done - tally[1] });
        renderSidebar();
        var p = counts(pool()), learned = p.m + p.l, more = Math.min(10, p.fresh);
        host.className = "flash done-card enter";
        host.innerHTML = '<div class="fl-top"><span>' + (done ? (mode === "cram" ? "Practice round done" : "Session complete") : "All caught up") + "</span></div>" +
          (done ? '<p class="score">' + done + '</p><p class="muted" style="margin:0">' + (done === 1 ? "card" : "cards") + " · " + tally[1] + " again · " + tally[2] + " hard · " + (tally[3] + tally[4]) + " good or easy</p>"
            : '<div class="fl-q">' + (p.n ? "Nothing is due right now." : "No cards here yet.") + "</div>") +
          '<p class="muted">' + (p.due ? p.due + " still due today. " : "") + (p.tomorrow ? p.tomorrow + (p.tomorrow === 1 ? " card comes" : " cards come") + " back tomorrow. " : "") +
          (p.fresh && !newLeft() ? "You've had today's " + ui.per + " new cards. " : "") + "A few minutes every day beats an hour once a week.</p>" +
          (missed.length ? '<ul class="missed">' + missed.map(function (c) { return "<li>" + (c.l ? '<a href="' + href(c.l, c.h) + '">' : '<a href="review.html?card=' + c.key + '">') + "<small>" + esc(topicTitle(c.topic)) + "</small>" + esc(plain(c.q)) + "</a></li>"; }).join("") + "</ul>" : "") +
          '<div class="fl-act">' + (p.due ? '<button class="btn-main" type="button" data-act="again">Continue</button>' : more ? '<button class="btn-main" type="button" data-act="more">Learn ' + more + " new " + (more === 1 ? "card" : "cards") + "</button>" : "") +
          (learned ? '<button class="btn-ghost" type="button" data-act="cram">Practice ' + Math.min(10, learned) + " at random</button>" : "") +
          '<button class="btn-ghost" type="button" data-act="browse">Browse all cards</button></div>' +
          (learned ? '<p class="muted rc-note">Practice rounds don\'t move a card\'s next review, except that Again brings it back today.</p>' : "");
      }

      /* ---------- browse */
      function renderBrowse() {
        var terms = norm(findIn.value).trim().split(/\s+/).filter(Boolean), status = statusSel.value, st = S.all(), t = dayNo(), html = "";
        deck().topics.forEach(function (tp) {
          var cards = deck().cards.filter(function (c) { return c.topic === tp.id; });
          if (!cards.length) return;
          var vis = cards.filter(function (c) {
            var s = st[c.key];
            if (status === "due" ? !(s && s.d <= t) : status && S.level(s) !== status) return false;
            var text = norm(plain(c.q) + " " + plain(c.a));
            return terms.every(function (x) { return text.indexOf(x) !== -1; });
          });
          if (!vis.length) return;
          var k = counts(cards);
          html += '<section class="rc-topic"><header><h2>' + esc(tp.title) + '</h2><span class="rc-tc">' + k.m + "/" + k.n + " mastered</span>" + mbar(k.m, k.l, k.n, "sm") +
            '<button class="btn-ghost sm" type="button" data-study="' + tp.id + '">Study</button></header>' +
            vis.map(function (c) {
              var s = st[c.key], lv = S.level(s), due = s && s.d <= t;
              return '<details class="rc-card" id="card-' + c.key.replace(":", "-") + '"><summary><span class="st ' + lv + '" title="' + lv + '"></span><span class="q">' + esc(plain(c.q)) + '</span><span class="when' + (due ? " due" : "") + '">' + (!s ? "new" : due ? "due" : "in " + when(s.d - t)) + "</span></summary>" +
                '<div class="rc-ans">' + c.a + learnLink(c) + "</div></details>";
            }).join("") + "</section>";
        });
        list.innerHTML = html || '<p class="muted rc-none">No cards match.</p>';
      }

      /* ---------- events */
      root.addEventListener("click", function (e) {
        var b = e.target.closest("[data-deck],[data-view],[data-act],[data-g],[data-study]");
        if (!b) return;
        if (b.dataset.deck) { if (ui.deck === b.dataset.deck) return; ui.deck = b.dataset.deck; ui.topic = ""; saveUi(); paint(); start(); if (ui.view === "browse") renderBrowse(); }
        else if (b.dataset.view) { ui.view = b.dataset.view; saveUi(); paint(); if (ui.view === "browse") renderBrowse(); }
        else if (b.dataset.g) grade(+b.dataset.g);
        else if (b.dataset.study) { ui.topic = b.dataset.study; ui.view = "study"; saveUi(); paint(); start(); window.scrollTo({ top: root.offsetTop, behavior: "smooth" }); }
        else {
          var a = b.dataset.act;
          if (a === "reveal") reveal();
          else if (a === "again") start();
          else if (a === "more") { S.bump(ui.deck, "x", Math.min(10, counts(pool()).fresh)); paint(); start(); }
          else if (a === "cram") cram();
          else if (a === "browse") { ui.view = "browse"; saveUi(); paint(); renderBrowse(); }
        }
      });
      topicSel.addEventListener("change", function () { ui.topic = topicSel.value; saveUi(); paint(); start(); });
      perSel.addEventListener("change", function () { ui.per = +perSel.value; saveUi(); paint(); if (pos >= queue.length) start(); else stats(); });
      findIn.addEventListener("input", renderBrowse);
      statusSel.addEventListener("change", renderBrowse);
      doc.addEventListener("keydown", function (e) {
        if (ui.view !== "study" || (pal && pal.open) || e.altKey) return;
        if (e.target.classList && e.target.classList.contains("rc-type") && (e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); reveal(); return; }
        if (typing(e) || e.metaKey || e.ctrlKey) return;
        if ((e.key === " " || e.key === "Enter") && !shown && !e.target.closest("button,a,summary")) { e.preventDefault(); reveal(); }
        else if (shown && /^[1-4]$/.test(e.key)) { e.preventDefault(); grade(+e.key); }
      });

      paint();
      start();
      if (ui.view === "browse") renderBrowse();
      if (focusKey) {
        var el = doc.getElementById("card-" + focusKey.replace(":", "-"));
        if (el) { el.open = true; setTimeout(function () { el.scrollIntoView({ block: "center" }); el.classList.add("flash-hl"); }, 60); }
      }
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
