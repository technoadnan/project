/* The player: one panel, three ways to work with a solution.
   Watch: step through the recorded run. Rebuild: pick each next line. Write: type it yourself and watch your own code. */
import { $, $$, esc, rich, svg, show, bare, shuffle, day, nice } from "./util.js";
import { parseViz, stage, paint, calc, callTree, splitArgs } from "./views.js";
import { python, warm } from "./python.js";
import { editor } from "./edit.js";
import * as store from "./store.js";

const WORD = /("[^"]*"|'[^']*')|(#.*$)|\b(def|return|if|elif|else|while|for|in|not|and|or|is|break|continue|lambda|nonlocal|import|from|del|None|True|False|try|except|finally|raise|with|as|yield|global|assert|class|pass)\b|\b(\d+)\b|\b([A-Za-z_]\w*)(?=\()/g;
export const paintCode = s => esc(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(WORD, (m, str, com, kw, num, fn) =>
  str ? `<i class="s">${str}</i>` : com ? `<i class="c">${com}</i>` : kw ? `<i class="k">${kw}</i>` : num ? `<i class="n">${num}</i>` : `<i class="f">${fn}</i>`);
const quotes = s => s.replace(/'([^'"\\]*)'/g, '"$1"');
/** What people type isn't always Python: curly quotes, "s = " in front, null and true, a text without its quotes. `was` is a value that fits there. */
export function tidy(v, name, was = "") {
  v = v.trim().replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'"); const front = v.match(/^([A-Za-z_]\w*)\s*=(?!=)\s*/), text = /^["']/.test(was);
  if (front && (!text || front[1] === name || /^["']/.test(v.slice(front[0].length)))) v = v.slice(front[0].length);
  if (text) return /^(["'])(\\.|(?!\1).)*\1/.test(v) || v === "None" ? v : JSON.stringify(v.replace(/^["']|["']$/g, ""));
  return v.replace(/[,;]$/, "").replace(/"(\\.|[^"])*"|'(\\.|[^'])*'|\b(null|true|false)\b/g, m => ({ null: "None", true: "True", false: "False" })[m] || m);
}
const indent = l => l.match(/^ */)[0].length;

/** How many blocks each line sits in. An empty line counts the spaces already typed. */
function depths(lines) {
  let open = 0;
  return lines.map(l => {
    if (!l.trim()) return Math.min(open, Math.floor(l.length / 4));
    const d = Math.min(open, Math.floor(indent(l) / 4)); open = d + (/:\s*$/.test(l) ? 1 : 0); return d;
  });
}
export const codeHTML = (lines, at, paint = paintCode) => { const deep = depths(lines); return lines.map((l, i) => `<li data-l="${i + 1}" data-s="${at?.[i] || 0}"><i class="g"></i><span class="t">${"<b>    </b>".repeat(deep[i])}${" ".repeat(indent(l) - 4 * deep[i])}${paint(l.trimStart()) || " "}</span></li>`).join(""); };

export function unpack(frames) {
  let st = {}, calls = [], nodes = null;
  return frames.map((f, i) => {
    st = { ...st, ...f.d }; f.x?.forEach(k => delete st[k]);
    if (f.c) calls = f.c; if (f.n) nodes = f.n;
    return { i, l: f.l, t: f.t, v: f.v, st, calls, nodes, d: f.d ? Object.keys(f.d) : [] };
  });
}

export class Player {
  constructor(root, item, run, { mode = "watch", modes = ["watch", "rebuild", "write"], veil = false, ask = "" } = {}) {
    Object.assign(this, { root, item, run, i: 0, speed: 1, timer: 0, mode: null, veil, ask });
    this.lines = item.code.split("\n");
    root.classList.add("player");
    root.innerHTML = `
      <div class="p-top"><span class="lights"><i></i><i></i><button data-whole><svg viewBox="0 0 12 12" aria-hidden="true"><path class="out" d="M2 2h5.2L2 7.2zM10 10H4.8L10 4.8z"/><path class="in" d="M5.4 5.4V.9L.9 5.4zM6.6 6.6v4.5l4.5-4.5z"/></svg></button></span><div class="seg" role="tablist" aria-label="Mode">${modes.map(m => `<button role="tab" data-mode="${m}">${{ watch: "Watch", rebuild: "Rebuild", write: "Write" }[m]}</button>`).join("")}</div><span class="file">${esc(item.run.split("(")[0])}.py</span><button class="btn small quiet" data-hide></button><span class="acts"></span><p class="p-hint"></p></div>
      <div class="p-body"></div>`;
    root.addEventListener("click", e => { const b = e.target.closest("button[data-mode]"); if (b) this.setMode(b.dataset.mode); });
    $("[data-whole]", root).onclick = () => this.whole(!this.big); this.whole(false);
    $("[data-hide]", root).onclick = () => { this.veil = !this.veil; this.cover(); };
    this.ro = new ResizeObserver(() => { const w = this.scene?.clientWidth; if (w && Math.abs(w - this.cw) > 8 && this.frames) { this.build(); this.draw(); this.hold(); } });
    this.setMode(mode);
  }
  destroy() { this.leave?.(); clearInterval(this.timer); this.ro.disconnect(); this.whole(false); }

  /** Focus mode, the green light: the player fills the window and the question stands on the left of every tab. Green again or Esc goes back. */
  whole(on) {
    const R = this.root, b = $("[data-whole]", R), t = on ? "Leave focus mode (Esc)" : "Focus mode"; b.title = t; b.setAttribute("aria-label", t); b.setAttribute("aria-pressed", on);
    if (on === !!this.big) return; this.big = on; if (on) this.y = scrollY;
    if (on) {
      const gap = document.createElement("div"), off = []; gap.style.height = R.offsetHeight + "px"; R.before(gap);                          // the page behind keeps its place
      for (let x = R; x !== document.body; x = x.parentElement) for (const y of x.parentElement.children) if (y !== x && y.tagName !== "DIALOG" && !y.inert) { y.inert = true; off.push(y); }
      if (this.ask) $(".p-top", R).insertAdjacentHTML("afterend", `<aside class="task"><div tabindex="0" role="region" aria-label="The question">${this.ask}</div></aside>`);
      const esc = e => { if (e.key === "Escape" && !$("dialog[open]")) { this.whole(false); b.focus({ preventScroll: true }); } }; addEventListener("keydown", esc);
      this.back = () => { gap.remove(); off.forEach(y => (y.inert = false)); R.querySelector(":scope > .task")?.remove(); removeEventListener("keydown", esc); };
    } else this.back();
    R.classList.toggle("whole", on); document.documentElement.classList.toggle("held", on); if (!on) scrollTo({ top: this.y, behavior: "instant" });
    if (this.frames && this.scene?.isConnected) { this.build(); this.draw(); this.hold(); }
  }

  setMode(m) {
    if (m === this.mode && !(m === "write" && this.mine)) return;                                       // watching your own code, Write leads back to it
    this.leave?.(); this.stop(); this.mode = m; this.root.dataset.mode = m;
    $$(".seg [data-mode]", this.root).forEach(b => b.setAttribute("aria-selected", b.dataset.mode === m));
    this.turn = null;
    if (m === "watch") this.own ? this.watch(...this.own) : this.example(this.shown || 0);
    if (m === "rebuild") this.rebuild();
    if (m === "write") this.write();
    this.cover();
  }
  /** The solution (code, steps and the line under them) can be blurred. The animation never is. Rebuild and Write have nothing to cover. */
  cover() {
    const on = this.veil && this.mode === "watch", b = $("[data-hide]", this.root), v = $(".veil", this.root);
    this.root.classList.toggle("veiled", on); $$(".stage .pane, .steps", this.root).forEach(x => (x.inert = on)); if (v) v.hidden = !on;
    b.hidden = this.mode !== "watch"; b.innerHTML = `${svg(on ? "eye" : "shut", 17)}<span>${on ? "Show code" : "Hide code"}</span>`;
    $(".p-hint", this.root).textContent = { watch: "Space plays, arrow keys step.", rebuild: "Pick the next line. Mind the indentation.", write: "Your version, tested and animated." }[this.mode];
  }

  /* ---------- watch ---------- */
  /** The examples of the question, recorded: the first is the main run. */
  get runs() { return [[this.item.run, this.item.out, this.run.frames], ...(this.run.more || [])]; }
  example(k) { this.stop(); this.turn = this.own = null; this.shown = k; const [call, out, frames] = this.runs[k]; this.watch(this.item.code, this.item.at, frames, call, out); }
  watch(code, at, frames, call, out, { mine, error } = {}) {
    $(".acts", this.root).innerHTML = ""; this.frames = unpack(frames); this.at = at || []; this.i = 0; this.mine = mine;
    const body = $(".p-body", this.root), lines = code.split("\n");
    this.src = lines;
    const args = this.args = this.cut(call), room = k => Math.min(34, args.names[k].length + 5 + Math.max(...this.runs.map(([c]) => (this.cut(c).vals[k] || "").length), args.vals[k].length));
    const deep = this.frames.some(f => new Set(f.calls.map(c => c.split("(")[0])).size < f.calls.length);
    body.innerHTML = `
      <div class="p-call">${mine || !this.run.more ? "" : `<div class="picks" role="group" aria-label="Examples from the question">${this.runs.map(([c], k) => `<button data-ex="${k}" aria-pressed="${c === call}">Example ${k + 1}</button>`).join("")}</div>`}<div class="args" role="group" aria-label="Input">${args.vals.map((v, k) => `<label style="--w:${room(k)}"><span>${esc(args.names[k])} =</span><input data-k="${k}" id="arg-${this.item.id}-${k}" spellcheck="false" autocomplete="off" autocapitalize="off" value="${esc(v)}"></label>`).join("")}</div><button class="btn small" data-do="input">Run</button>${mine ? `<button class="btn small" data-do="edit">Edit my code</button>` : ""}<span class="p-msg" role="status"></span></div>
      <div class="stage" style="--c:min(56%,max(42%,${Math.round(Math.max(...lines.map(l => l.length)) * 8.45 + 104)}px))">
        <div class="pane"><ol class="code">${codeHTML(lines, at)}</ol></div>
        ${mine ? "" : `<div class="veil" hidden><div><p>Try it first. The animation is there if you want a hint.</p><p class="row"><button class="btn main" data-show>${svg("eye", 18)} Show the solution</button><button class="btn" data-mode="write">Write it myself</button></p></div></div>`}
        <div class="scene">
          <div class="views"></div>
          ${deep ? `<div class="calls"><h4>Open calls</h4><ol style="height:${27 * Math.min(9, Math.max(...this.frames.map(f => f.calls.length)))}px"></ol></div>` : ""}
          <dl class="vars"></dl>
          ${mine || !this.item.step ? "" : `<ol class="steps">${this.item.step.map((s, n) => `<li><button data-step="${n + 1}">${rich(s)}</button></li>`).join("")}</ol>`}
        </div>
      </div>
      <div class="now" aria-live="off"><code></code><span class="verdict"></span></div>
      <div class="controls">
        <button class="ib" data-do="start" aria-label="Back to the start">${svg("start")}</button>
        <button class="ib" data-do="prev" aria-label="One step back">${svg("prev")}</button>
        <button class="ib main" data-do="play" aria-label="Play">${svg("play")}</button>
        <button class="ib" data-do="next" aria-label="One step forward">${svg("next")}</button>
        <input type="range" min="0" max="${this.frames.length - 1}" value="0" aria-label="Position in the run" id="seek-${this.item.id}">
        <output></output>
        <button class="btn small quiet" data-do="speed" aria-label="Speed">${this.speed}×</button>
      </div>`;
    this.deep = deep; this.scene = $(".scene", body); this.out = out; this.error = error;
    body.onclick = e => {
      if (e.target.closest(".veil")) { if (!e.target.closest("button[data-mode]")) { this.veil = false; this.cover(); $('.controls [data-do="play"]', body).focus({ preventScroll: true }); } return; }
      const x = e.target.closest("[data-ex]")?.dataset.ex;
      if (x) { this.example(+x); $(`[data-ex="${x}"]`, body).focus({ preventScroll: true }); return; }
      const s = e.target.closest("[data-step]"), l = e.target.closest(".code li"), b = e.target.closest("[data-do]")?.dataset.do;
      if (s) return this.jump(f => this.at[f.l - 1] === +s.dataset.step);
      if (l) return this.jump(f => f.l === +l.dataset.l);
      if (b === "start") { this.stop(); this.go(0); }
      if (b === "prev") { this.stop(); this.go(this.i - 1); }
      if (b === "next") { this.stop(); this.go(this.i + 1); }
      if (b === "play") this.toggle();
      if (b === "speed") { this.speed = { 1: 2, 2: 4, 4: .5, .5: 1 }[this.speed]; e.target.textContent = this.speed + "×"; if (this.timer) { this.stop(); this.play(); } }
      if (b === "input") this.input();
      if (b === "edit") { this.mode = null; this.setMode("write"); }
    };
    $("input[type=range]", body).oninput = e => { this.stop(); this.go(+e.target.value); };
    const row = $(".p-call", body), hush = () => ($(".p-msg", row).textContent = "");
    row.onkeydown = e => { if (e.key === "Enter" && e.target.matches("input")) this.input(); };
    row.addEventListener("focusin", e => { if (e.target.matches("input")) warm(); }); row.oninput = () => { this.turn = null; hush(); };
    row.onpaste = e => { const all = this.spread(e.clipboardData.getData("text")); if (all) { e.preventDefault(); $$("input", row).forEach((x, k) => (x.value = all[k])); hush(); } };
    this.cover(); this.build(); this.draw(); this.ro.disconnect(); this.ro.observe(this.scene); this.hold(); if (document.fonts?.status !== "loaded") document.fonts?.ready.then(() => this.scene?.isConnected && this.hold());
  }
  build() {
    const cs = getComputedStyle(this.scene); this.cw = this.scene.clientWidth; this.W = Math.max(240, this.cw - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
    let specs = parseViz(this.item.viz);
    const has = s => this.frames.some(f => (s.kind === "tree" || s.kind === "list" ? f.nodes : s.kind === "trail" ? s.args.some(n => n in f.st) : f.st[s.name] !== undefined));
    specs = specs.filter(has);
    if (this.mine) specs = this.guess(specs);
    this.stages = stage(specs, this.frames, this.W);
    const ct = this.deep && !specs.some(s => s.kind === "tree" || s.kind === "graph") && callTree(this.frames, this.W);
    if (ct) this.stages.unshift(ct);
    const box = $(".calls", this.root); if (box) box.hidden = !!ct;
    $(".views", this.root).innerHTML = this.stages.map(v => `<figure>${!v.spec.name ? "" : `<figcaption>${esc(v.spec.name)}</figcaption>`}<div class="scroll"><svg width="${v.w}" height="${v.h}" role="img" aria-label="${esc(v.spec.name || v.spec.kind)}"><defs><marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L8,4L0,8z"/></marker></defs></svg></div></figure>`).join("");
    $$(".views svg", this.root).forEach((s, i) => { this.stages[i].svg = s; s.classList.add("still"); });
    const drawn = new Set(this.stages.map(v => v.spec.name));
    this.drawn = drawn; this.vars = (this.mine ? [] : this.item.var || []).map(v => { const [n, ...m] = v.split(" = "); return { names: splitArgs(n), text: m.join(" = ") }; });
    const named = new Set(this.vars.flatMap(v => v.names.map(n => n.split(/[\[(]/)[0])));
    const params = new Set((this.src.find(l => l.startsWith("def ")) || "").match(/\(([^)]*)/)?.[1].split(",").map(x => x.trim()));
    this.rest = [...new Set(this.frames.flatMap(f => Object.keys(f.st)))].filter(k => !named.has(k) && !drawn.has(k) && (this.mine || !params.has(k)));
    if (!this.mine) this.rest = this.rest.filter(k => this.frames.some(f => k in f.st && (typeof f.st[k] !== "object" || f.st[k] === null))).slice(0, 5);
  }
  /** Views for code we have never seen: keep the known ones, add every list and map, point with whatever indexes it. */
  guess(specs) {
    const src = this.src.join("\n"), have = new Set(specs.map(s => s.name)), last = {};
    this.frames.forEach(f => Object.entries(f.st).forEach(([k, v]) => { if (v && typeof v === "object" && !("$n" in v)) last[k] = v; }));
    const idx = n => [...new Set([...src.matchAll(new RegExp(`\\b${n}\\[([A-Za-z_]\\w*)`, "g"))].map(m => m[1]))];
    specs.forEach(s => { if (s.args.length && !s.args.some(a => this.frames.some(f => calc(a, f.st) !== null)) && ["arr", "str", "dp", "hist"].includes(s.kind)) s.args = idx(s.name); });
    for (const [k, v] of Object.entries(last)) if (!have.has(k) && specs.length < 6) {
      if (v.$m) specs.push({ kind: "map", name: k, args: [], opt: {} });
      else if (v.$s) specs.push({ kind: "set", name: k, args: [], opt: {} });
      else if (Array.isArray(v)) specs.push({ kind: v.length && v.every(Array.isArray) ? "grid" : "arr", name: k, args: idx(k), opt: {} });
    }
    return specs;
  }
  go(i) { this.i = Math.max(0, Math.min(this.frames.length - 1, i)); this.draw(); }
  jump(test) { this.stop(); const n = this.frames.length; for (let k = 1; k <= n; k++) { const j = (this.i + k) % n; if (test(this.frames[j])) return this.go(j); } }
  play() {
    if (this.i >= this.frames.length - 1) this.go(0);
    this.timer = setInterval(() => { this.go(this.i + 1); if (this.i >= this.frames.length - 1) this.stop(); }, 900 / this.speed);
    this.face();
  }
  stop() { clearInterval(this.timer); this.timer = 0; this.face(); }
  toggle() { this.timer ? this.stop() : this.play(); }
  face() { const b = $('[data-do="play"]', this.root); if (b) { b.innerHTML = svg(this.timer ? "pause" : "play"); b.setAttribute("aria-label", this.timer ? "Pause" : "Play"); } }

  draw() {
    const f = this.frames[this.i], prev = this.frames[this.i - 1], R = this.root; if (!f) return;
    const li = $$(".code li", R), step = this.at[f.l - 1];
    li.forEach((x, i) => { x.classList.toggle("on", i === f.l - 1); const s = j => !!step && this.at[j] === step; x.classList.toggle("same", s(i)); x.classList.toggle("first", s(i) && !s(i - 1)); x.classList.toggle("last", s(i) && !s(i + 1)); });
    const pane = $(".pane", R), cur = li[f.l - 1];
    if (cur && pane.scrollHeight > pane.clientHeight + 4) { const y = cur.offsetTop; if (y < pane.scrollTop + 30 || y > pane.scrollTop + pane.clientHeight - 60) pane.scrollTop = y - pane.clientHeight / 2; }
    this.stages.forEach(v => { const o = v.draw(f, prev); paint(v.svg, o);
      if (v.w > this.W + 2) { const c = o?.els.find(e => e.t !== "text" && / cur\b/.test(e.cls)), s = v.svg.parentElement; if (c && (c.x < s.scrollLeft + 40 || c.x > s.scrollLeft + this.W - 90)) s.scrollLeft = c.x - this.W / 2; } });
    requestAnimationFrame(() => $$(".views svg.still", R).forEach(s => s.classList.remove("still")));
    $(".vars", R).innerHTML = this.facts(this.i);
    const calls = $(".calls ol", R); if (calls) calls.innerHTML = f.calls.slice(-9).map((c, i, a) => `<li class="${i === a.length - 1 ? "on" : ""}">${esc(c)}</li>`).join("");
    $$(".steps li", R).forEach((x, n) => x.classList.toggle("on", n + 1 === step));
    $(".now", R).innerHTML = this.said(this.i);
    const r = $("input[type=range]", R); r.value = this.i; r.style.setProperty("--p", this.frames.length > 1 ? this.i / (this.frames.length - 1) * 100 + "%" : "100%");
    $("output", R).textContent = `${this.i + 1} / ${this.frames.length}`;
  }

  /** The variables at step i. */
  facts(i) {
    const f = this.frames[i];
    const fresh = new Set(f.d), val = n => { if (/^\w+\(/.test(n)) return f.calls.findLast(c => c.startsWith(n.split("(")[0] + "(")) ?? null; const base = n.split(/[\[(]/)[0]; if (n.includes("[")) { let a = f.st[base]; for (const [, k] of n.matchAll(/\[([^\]]+)\]/g)) { const i = calc(k, f.st); a = i === null || a === undefined || a === null ? undefined : a.$m ? a.$m.find(e => String(e[0]) === String(i))?.[1] : a[i]; } return a === undefined ? null : show(a, f.nodes); } return base in f.st ? show(f.st[base], f.nodes) : null; };
    const line = (names, text) => { const seen = names.every(n => this.drawn.has(n) && f.st[n] !== null && typeof f.st[n] === "object"), vs = seen ? [] : names.map(val), some = vs.some(x => x !== null); return `<div class="${names.some(n => fresh.has(n.split(/[\[(]/)[0])) ? "new" : ""}${text ? "" : " bare"}"><dt>${esc(names.join(", "))}</dt><dd class="v">${some ? esc(vs.map(x => x ?? "–").join(", ").slice(0, 44)) : seen ? "" : "–"}</dd>${text ? `<dd class="m">${rich(text)}</dd>` : ""}</div>`; };
    return this.vars.map(v => line(v.names, v.text)).join("") + this.rest.map(n => line([n])).join("");
  }
  /** The line under the code at step i: what just happened, and the verdict. */
  said(i) {
    const f = this.frames[i], last = i === this.frames.length - 1, bad = last && this.error;
    const v = bad ? this.error : f.v === undefined ? (last ? "Result: " + show(this.out).slice(0, 60) : "") : f.v ? "True" : "False";
    return `<code>${paintCode(f.t || this.src[f.l - 1].trim())}</code><span class="verdict${bad ? " no" : f.v === undefined ? "" : f.v ? " yes" : " no"}">${esc(v)}</span>`;
  }
  /** Nothing may move while it plays, so both boxes get the height of their tallest step from the start. */
  hold() {
    if (!this.frames) return;
    for (const [q, html] of [[".vars", i => this.facts(i)], [".now", i => this.said(i)]]) {
      const box = $(q, this.root), all = new Set(this.frames.map((_, i) => html(i))), g = document.createElement("div");
      g.className = "gauge"; g.style.width = box.offsetWidth + "px"; g.innerHTML = [...all].map(h => `<div class="${q.slice(1)}">${h}</div>`).join("");
      box.after(g); const h = Math.max(...[...g.children].map(x => x.getBoundingClientRect().height)); g.remove(); box.style.minHeight = Math.ceil(h) + "px";
    }
  }

  /** Run the values in the boxes. */
  async input() {
    const row = $(".p-call", this.root), msg = $(".p-msg", row), boxes = $$("input", row), { glue, names, vals } = this.args, like = this.cut(this.item.run), turn = (this.turn = {});
    const say = (t, bad) => { msg.textContent = t; msg.classList.toggle("bad", !!bad); };
    const one = boxes.map(x => x.value).find(v => v.startsWith(this.item.run.split("(")[0] + "(") || (vals.length > 1 && this.spread(v)));
    const all = (one && this.spread(one)) || boxes.map((x, k) => tidy(x.value, names[k], like.vals[like.names.indexOf(names[k])] || vals[k]));
    boxes.forEach((x, k) => (x.value = all[k]));
    const gap = all.indexOf(""); if (gap >= 0) { say(`Fill in ${names[gap]}.`, true); return boxes[gap].focus(); }
    const code = this.mine ?? this.item.code, at = this.mine ? null : this.item.at, call = glue.map((g, k) => g + (all[k] ?? "")).join("");
    this.stop(); say("Running.");
    try {
      const py = await python(say); if (this.turn !== turn) return;                                         // something else was opened meanwhile
      const r = await py.trace(code, call); if (this.turn !== turn) return;
      const text = r.error?.match(/^NameError: name '(\w+)'/)?.[1];
      if (!r.frames.length) return say(text ? `Text needs quotes: "${text}".` : /never closed|does not match|unterminated/.test(r.error) ? "A bracket or a quote isn't closed." : r.error || "Nothing ran. Check the input.", true);
      const run = [code, at, r.frames, call, r.result, { mine: this.mine, error: r.error }]; if (!this.mine) this.own = run;
      this.watch(...run); $('[data-do="play"]', this.root).focus({ preventScroll: true }); this.play();
    } catch (e) { if (this.turn === turn) say(e.message, true); }
  }

  /* ---------- rebuild ---------- */
  rebuild() {
    $(".acts", this.root).innerHTML = ""; this.frames = null; this.ro.disconnect();
    const L = this.lines.map((raw, n) => ({ raw, n, ind: indent(raw), text: raw.trim(), step: this.item.at[n] })).filter(l => l.text);
    let k = this.re?.k || L.findIndex(l => l.text.startsWith("def ")) + 1; const slips = this.re?.slips || [];
    const body = $(".p-body", this.root); body.onclick = null;
    const loop = t => /^(while|for)\b/.test(t), head = t => /:\s*$/.test(t);
    const parent = (i, ind) => { for (let j = i - 1; j >= 0; j--) if (L[j].ind < ind) return L[j]; return null; };
    const turn = () => {
      if (k >= L.length) return done(); this.re = { k, slips };
      const cur = L[k], prev = L[k - 1], base = cur.ind ? 4 : 0, opts = [{ ...cur, ok: 1 }], glue = /^(else|elif)\b/.test(cur.text) || cur.text.startsWith("def ");
      if (!head(prev.text) && !glue) for (const d of [cur.ind - 4, cur.ind + 4, cur.ind + 8]) if (d >= base && d <= prev.ind && opts.length < 3) opts.push({ ...cur, ind: d, why: "ind" });
      for (let j = k + 1; j < L.length && opts.length < 4; j++) {
        const o = L[j]; if (/^(else|elif|def)\b/.test(o.text) || opts.some(x => x.text === o.text && x.why !== "ind") || o.text === cur.text) continue;
        if (!head(cur.text) && !head(o.text) && o.step === cur.step && o.ind === cur.ind) continue;         // order doesn't matter there
        opts.push({ ...o, ind: cur.ind, why: "order" });
      }
      if (opts.length === 1) { k++; return turn(); }
      const mix = shuffle(opts), step = cur.step && this.item.step?.[cur.step - 1];
      body.innerHTML = `<div class="re"><div class="pane"><ol class="code">${codeHTML(L.slice(0, k).map(l => l.raw))}</ol>
        <div class="opts">${mix.map((o, i) => `<button data-o="${i}"><kbd>${i + 1}</kbd><span class="t">${"<b>    </b>".repeat(o.ind / 4)}${paintCode(o.text)}</span></button>`).join("")}</div></div>
        <aside><p class="ask">${step ? rich(step) : "What comes next?"}</p><p class="why" role="status"></p><p class="count">${L.length - k} lines to go${slips.length ? `, ${slips.length} ${slips.length === 1 ? "slip" : "slips"}` : ""}</p></aside></div>`;
      const pick = b => {
        const o = mix[+b.dataset.o]; if (!o || b.disabled) return;
        if (o.ok) { k++; return turn(); }
        b.disabled = true; b.classList.add("bad"); slips.push(cur.n);
        const mine = parent(k, cur.ind), his = parent(k, o.ind); let why = "That line comes later. Something has to happen first.";
        if (o.why === "ind") why = o.ind > cur.ind ? (loop(his.text) ? `Inside <code>${esc(his.text)}</code> it would run every round. It belongs after that loop.` : `Not only when <code>${esc(his.text)}</code>. It belongs further out.`)
          : loop(mine.text) ? `Right line, wrong depth. It has to happen in every round of <code>${esc(mine.text)}</code>.` : `Right line, wrong depth. It belongs under <code>${esc(mine.text)}</code>.`;
        $(".why", body).innerHTML = why;
      };
      $$(".opts button", body).forEach(b => (b.onclick = () => pick(b)));
      this.key = e => { const b = $$(".opts button", body)[+e.key - 1]; if (b) { pick(b); return true; } };
      $(".opts", body).scrollIntoView({ block: "nearest" });
    };
    const done = () => {
      this.key = this.re = null; const bad = new Set(slips), n = slips.length, was = store.get(this.item.id).slips;
      store.set(this.item.id, { slips: was === undefined ? n : Math.min(was, n) });
      body.innerHTML = `<div class="re"><div class="pane"><ol class="code">${codeHTML(this.lines)}</ol></div><aside><p class="ask">${n ? `Rebuilt with ${n} ${n === 1 ? "slip" : "slips"}. The marked lines are the ones to look at again.` : "Rebuilt without a slip."}</p><p class="row"><button class="btn" data-again>Again</button><button class="btn main" data-mode="write">Write it yourself</button></p></aside></div>`;
      $$(".code li", body).forEach((li, i) => li.classList.toggle("slip", bad.has(i)));
      $("[data-again]", body).onclick = () => this.rebuild();
    };
    turn();
  }

  /* ---------- write ---------- */
  starter() {
    const main = this.item.run.split("(")[0], used = [...this.item.run.matchAll(/([A-Za-z_]\w*)\(/g)].map(m => m[1]), out = [];
    this.lines.forEach((l, i) => { const m = l.match(/^def (\w+)/); if (m && m[1] !== main && used.includes(m[1])) { let j = i + 1; while (j < this.lines.length && (!this.lines[j] || this.lines[j].startsWith(" "))) j++; out.push(this.lines.slice(i, j).join("\n").trimEnd(), ""); } });
    out.push(this.lines.find(l => l.startsWith("def " + main + "(")), "    ");
    return out.join("\n");
  }
  /** A test call as the text around its inputs and the inputs: "f(tree([1, 2]), 3)" has two. tree() and linked() only build an input, so they stay out of sight. */
  cut(call) {
    const [, f, inner, end = ""] = call.match(/^(\w+)\((.*)\)(\.\w+)?$/s), P = (this.lines.find(l => l.startsWith(`def ${f}(`)) || "").match(/\((.*)\)/)?.[1].split(",").map(p => p.split("=")[0].trim()) || [];
    const glue = [f + "("], names = [], vals = [], add = t => (glue[glue.length - 1] += t);
    splitArgs(inner).forEach((a, i) => {
      const w = a.match(/^(tree|linked)\((.*)\)$/s), many = a.match(/^\[(?=.*linked\()/s);
      if (many) { add((i ? ", " : "") + "[linked(x or []) for x in "); names.push(P[i]); vals.push(a.replace(/linked\((\[.*?\])\)/g, "$1")); glue.push("]"); return; }
      add((i ? ", " : "") + (w ? w[1] + "(" : ""));
      (w ? splitArgs(w[2]) : [a]).forEach((v, k) => { if (k) add(", "); names.push(k ? "pos" : P[i] || "input " + (i + 1)); vals.push(quotes(v)); glue.push(""); });
      if (w) add(")");
    });
    add(")" + end); return { glue, names, vals };
  }
  /** The whole input pasted into one box, as LeetCode shows it (s = "abc", t = "b") or as a call: one value for each box, or nothing. */
  spread(text, { names, vals } = this.args) {
    const f = this.item.run.split("(")[0]; text = text.trim(); let P = [];
    if (text.startsWith(f + "(")) { if (text.endsWith(")")) P = this.cut(text).vals; }
    else if (vals.length > 1) P = splitArgs(text.replace(/\s*\n\s*/g, ", ")).map(x => x.trim()).filter(Boolean);
    const whole = P.every(p => /^[A-Za-z_]\w*\s*=(?!=)/.test(p) || /^(["'\u201c\u2018[({]|-?\d|None$|True$|False$)/.test(p));
    return P.length === vals.length && whole ? P.map((p, k) => tidy(p, names[k], vals[k])) : null;
  }
  /** Every day you practise has its own editor. A new day starts empty, unless you are still in the middle of it at midnight. */
  write() {
    warm(); this.frames = this.mine = null; this.ro.disconnect(); this.key = null;
    const today = () => "code:" + day(), idle = () => Date.now() - (this.wrote || 0) > 36e5; if (!this.page || (this.day !== today() && idle())) this.page = today(); this.day = today();
    const id = this.item.id, page = this.page, saved = store.get(id)[page], { tests, hidden } = this.run, body = $(".p-body", this.root); body.onclick = null;
    body.innerHTML = `<div class="wr"><div class="desk">${this.ask && `<aside class="task"><div tabindex="0" role="region" aria-label="The question">${this.ask}</div></aside>`}<div class="ed"><div class="cases days" role="group" aria-label="Your practice days"></div><label class="sr" for="code-${id}">Your code</label><div class="pane type"><div><ol class="code" aria-hidden="true"></ol><textarea id="code-${id}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"></textarea></div></div></div></div>
      <section class="io"><div class="io-tabs" role="tablist" aria-label="Tests"><button role="tab" data-tab="case">${svg("box", 17)} Testcase</button><button role="tab" data-tab="result">${svg("term", 17)} Test Result</button></div>
        <div class="io-body"><div data-pane="case"><div class="cases"></div><div class="fields"></div></div><div data-pane="result"><div class="sum"><p class="verdict-line"><b class="msg" role="status"></b><span></span></p><div class="cases"></div></div><div class="fields"></div></div></div></section></div>`;
    $(".acts", this.root).innerHTML = `<button class="btn small main" data-run title="Cmd or Ctrl + Enter">Run tests</button><button class="btn small" data-see></button><button class="btn small quiet hist" data-undo aria-label="Undo">${svg("undo", 18)}</button><button class="btn small quiet hist" data-redo aria-label="Redo">${svg("redo", 18)}</button><button class="btn small quiet" data-reset title="Start over" aria-label="Start over">${svg("back", 18)}</button>`;
    const ta = $("textarea", body), msg = $(".msg", body), io = $(".io", body);
    ta.value = saved || this.starter();
    /* The panel under the code. Testcase: the inputs, yours to change. Test Result: what your code gave for each. */
    const call = c => c.glue.map((g, k) => g + (c.vals[k] ?? "")).join(""), like = this.cut(this.item.run), clean = () => this.cases.forEach(c => (c.vals = c.vals.map(v => this.spread(v, c)).find(Boolean) || c.vals.map((v, k) => tidy(v, c.names[k], like.vals[like.names.indexOf(c.names[k])])))), look = v => quotes(show(v));
    const fresh = () => { this.cases = tests.map(([t, want]) => ({ ...this.cut(t), want })); this.at0 = this.cases.map(call); this.sel = 0; this.res = this.more = null; };
    const pick = r => this.cases.map((c, k) => { const ok = r?.[k][0]; return `<button data-case="${k}" aria-pressed="${k === this.sel}">${!r ? "" : `<i class="${ok ? "ok" : "no"}">${svg(ok ? "check" : "close", 11)}</i>`}Case ${k + 1}</button>${!r && c.own ? `<button class="x" data-drop="${k}" aria-label="Remove case ${k + 1}">${svg("close", 13)}</button>` : ""}`; }).join("");
    const wide = n => `style="--w:${Math.max(14, Math.min(60, n + 6))}"`, box = (h, v, cls = "") => `<div class="ln ${cls}" ${wide(h.length + v.length)}><h4>${h}</h4><pre>${esc(v)}</pre></div>`;
    const tab = t => {
      this.tab = t; const c = this.cases[this.sel], r = this.res, [ok, got, err, said] = r?.[this.sel] || [], P = $(`[data-pane="${t}"]`, io);
      $$("[data-tab]", io).forEach(b => b.setAttribute("aria-selected", b.dataset.tab === t)); $$("[data-pane]", io).forEach(p => (p.inert = p !== P));
      const eye = $("[data-see]", this.root); eye.textContent = `Watch Case ${this.sel + 1}`; eye.disabled = !!c.big; eye.title = c.big ? "This input is too long to watch." : "";
      if (t === "case") {
        $(".cases", P).innerHTML = pick() + (this.cases.length < 15 ? `<button class="add" data-add aria-label="Add your own case">${svg("plus", 17)}</button>` : "");
        $(".fields", P).innerHTML = c.vals.map((v, k) => `<label ${wide(c.names[k].length + v.length)}><span>${esc(c.names[k])} =</span><input data-k="${k}" value="${esc(v)}" spellcheck="false" autocomplete="off" autocapitalize="off"></label>`).join(""); return;
      }
      const bad = r?.findIndex(x => !x[0]), e = r?.[bad]?.[2], good = r?.filter(x => x[0]).length;
      msg.className = "msg" + (!r ? "" : bad < 0 ? " yes" : " no");
      msg.textContent = !r ? "Run your code first." : bad < 0 ? "Accepted" : this.cases[bad].wrong ? "Invalid Testcase" : !e ? "Wrong Answer" : /^(never|too slow)/.test(e) ? "Time Limit Exceeded" : /^(Syntax|Indentation|Tab)Error/.test(e) ? "Syntax Error" : "Runtime Error";
      const typo = msg.textContent === "Syntax Error";                                                 // no case ran: the error is all there is to see
      msg.nextElementSibling.textContent = r && !typo ? `${good + (this.more?.good || 0)} / ${r.length + (this.more?.left || 0)} cases passed${this.more?.found ? `. Case ${r.length} was hidden.` : ""}` : "";
      $(".cases", P).innerHTML = r && !typo ? pick(r) : "";
      $(".fields", P).innerHTML = !r ? "" : typo ? box("Error", e.replace(/^\w+: (.*?) \((?:<\w+>, )?line (\d+)\)$/s, "Line $2: $1"), "bad") : `<div class="ln given" ${wide(c.vals.join("").length + 8 * c.vals.length)}><h4>Input</h4>${c.vals.map((v, k) => `<pre><span>${esc(c.names[k])} =</span>${esc(v)}</pre>`).join("")}</div>${err ? box("Error", err.replace(/<\w+>, /, "").replace(/^(never|too slow)/, m => m[0].toUpperCase() + m.slice(1)), "bad") : box("Output", look(got), ok ? "" : "bad")}${c.wrong ? "" : box("Expected", look(c.want), ok ? "" : "good")}${said ? box("Stdout", said, "said") : ""}`;
    };
    const near = () => $$(".cases", io).forEach(x => { const on = $("[aria-pressed=true]", x); if (on) x.scrollLeft = on.offsetLeft - 60; });      // on a phone the row of cases scrolls
    if (!this.cases) fresh();
    tab(this.tab || "case");
    io.onclick = e => {
      const b = e.target.closest("button"), d = b?.dataset; if (!b) return;
      if (d.tab) return tab(d.tab);
      if (d.case) this.sel = +d.case;
      if ("add" in d) { const c = this.cases[this.sel]; this.cases.push({ ...c, vals: [...c.vals], want: undefined, wrong: false, own: true }); this.sel = this.cases.length - 1; this.res = null; }
      if (d.drop) { this.cases.splice(+d.drop, 1); this.sel = Math.min(this.sel, this.cases.length - 1); this.res = null; }
      tab(this.tab); near(); $("add" in d ? ".fields input" : `[data-pane="${this.tab}"] [data-case="${this.sel}"]`, io).focus({ preventScroll: true });
    };
    const other = () => { const c = this.cases[this.sel], k = this.cases.indexOf(c); c.want = !c.own && call(c) === this.at0[k] ? tests[k][1] : undefined; c.wrong = c.big = false; $("[data-see]", this.root).disabled = false; this.res = null; };
    io.oninput = e => { this.cases[this.sel].vals[+e.target.dataset.k] = e.target.value; other(); };
    io.onpaste = e => { const c = this.cases[this.sel], all = e.target.matches("input") && this.spread(e.clipboardData.getData("text"), c); if (all) { e.preventDefault(); c.vals = all; $$(".fields input", io).forEach((x, k) => (x.value = all[k])); other(); } };
    io.onkeydown = e => { if (e.key === "Enter" && e.target.matches("input")) { e.preventDefault(); test(); } };
    // The same painted code as in Watch, with an invisible text field exactly on top of it.
    const ink = $(".type .code", body), win = $(".type", body);
    const mark = () => {
      const before = ta.value.slice(0, ta.selectionDirection === "backward" ? ta.selectionStart : ta.selectionEnd).split("\n"), n = before.length - 1;
      if (before[n].length < 8) win.scrollLeft = 0;                                           // back at the start of a line: show the numbers again
      $$("li", ink).forEach((x, k) => x.classList.toggle("on", k === n));
    };
    const draw = () => { ink.innerHTML = codeHTML(ta.value.split("\n")); mark(); };
    /** The window keeps its height and width, so after typing it scrolls to the place you are at. */
    const pen = document.createElement("canvas").getContext("2d");
    const follow = () => {
      const li = $("li.on", ink), y = li.offsetTop, end = y + li.offsetHeight - win.clientHeight; if (y - 14 < win.scrollTop) win.scrollTop = y - 14; else if (end + 14 > win.scrollTop) win.scrollTop = end + 14;
      const cs = getComputedStyle(ta), c = ta.selectionDirection === "backward" ? ta.selectionStart : ta.selectionEnd, line = ta.value.slice(ta.value.lastIndexOf("\n", c - 1) + 1, c), left = parseFloat(cs.paddingLeft); pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const x = left + pen.measureText(line).width; if (x - left - 24 < win.scrollLeft) win.scrollLeft = line.length < 8 ? 0 : x - left - 24; else if (x + 36 > win.scrollLeft + win.clientWidth) win.scrollLeft = x + 36 - win.clientWidth;
    };
    draw(); ["keyup", "click", "select", "focus"].forEach(t => ta.addEventListener(t, mark));
    const ed = editor(ta, id + page, { change: v => { draw(); follow(); this.wrote = Date.now(); store.set(id, { [page]: v }, true); }, mod: key => key === "Enter" && (test(), true) });
    ta.addEventListener("keydown", e => requestAnimationFrame(() => { mark(); if (/^(Arrow|Page|Home|End)/.test(e.key)) follow(); }));
    win.scrollTop = ed.back(); mark();
    /* The days, only when there is more than today. A day nobody wrote anything on isn't one. */
    const days = $(".days", body), empty = this.starter().trim(), list = () => {
      const s = store.get(id), P = [...new Set([today(), page, ...store.pages(s).filter(k => s[k].trim() !== empty)])].sort().reverse(), name = k => (k === today() ? "Today" : k === "code" ? "Earlier" : nice(k.slice(5)));
      const html = P.length < 2 ? "" : P.map(k => `<button data-page="${k}" aria-pressed="${k === page}">${name(k)}</button>`).join(""); if (days.innerHTML === html) return;
      days.innerHTML = html; if (html) days.scrollLeft = $("[aria-pressed=true]", days).offsetLeft - 60;
    };
    const turn = k => { const q = $(".desk .task > div", body), y = q?.scrollTop; this.leave(); this.page = k; this.res = this.more = null; this.tab = "case"; this.write(); if (y) $(".desk .task > div", body).scrollTop = y; };
    days.onclick = e => { const k = e.target.closest("button")?.dataset.page; if (k && k !== page) { turn(k); $(`[data-page="${k}"]`, body).focus({ preventScroll: true }); } };
    const wake = () => { if (document.hidden || this.day === today()) return; if (idle()) return turn(today()); this.day = today(); list(); };          // the page stayed open over night
    list(); addEventListener("focus", wake); document.addEventListener("visibilitychange", wake);
    const off = store.on(() => { const c = store.get(id)[page]; if (c && c !== ta.value && !ed.touched) ed.take(c); list(); });                  // your code from another device or tab came in after this page
    this.leave = () => { ed.leave(win.scrollTop); off(); removeEventListener("focus", wake); document.removeEventListener("visibilitychange", wake); this.leave = null; };
    ed.hear((u, r) => { $("[data-undo]", this.root).disabled = !u; $("[data-redo]", this.root).disabled = !r; });
    /** Both buttons may have to load Python first; that is told where the result will be. */
    const wait = async (say, work) => {
      if (io.classList.contains("busy")) return; const was = this.tab; tab("result"); io.classList.add("busy"); msg.className = "msg"; msg.textContent = say; msg.nextElementSibling.textContent = "";
      try { await work(await python(t => (msg.textContent = t)), was); } catch (e) { msg.textContent = e.message; } finally { io.classList.remove("busy"); }
    };
    const test = () => wait("Running.", async py => {
      clean(); const code = ta.value, cases = [...this.cases];
      const own = cases.filter(c => c.want === undefined);                                              // your own inputs: the solution says what is right
      if (own.length) (await py.grade(this.item.code, own.map(c => [call(c), null]))).forEach(([, got, err], k) => { own[k].want = err ? undefined : got; own[k].wrong = !!err; });
      const res = await py.grade(code, cases.map(c => [call(c), c.want ?? null, ...(c.big ? [1] : [])]), this.item.same), known = cases.map(call), rest = hidden.filter(h => !known.includes(call(this.cut(h[0]))));
      const deep = await py.grade(code, rest, this.item.same, true), lost = res.every(x => x[0]) ? deep.findIndex(x => !x[0]) : -1;     // the hidden cases
      if (!io.isConnected || cases.length !== this.cases.length || cases.some((c, k) => c !== this.cases[k])) return clean();   // left, or changed meanwhile
      this.res = res.map((r, k) => (this.cases[k].wrong ? [false, null, r[2] || "The solution can't handle this input."] : r));
      this.more = { good: deep.filter(x => x[0]).length, left: rest.length - (lost >= 0), found: lost >= 0 };
      if (lost >= 0) { const [t, want, big] = rest[lost]; this.cases.push({ ...this.cut(t), want, big, own: true }); this.res.push(deep[lost]); }                                     // it joins your cases, so you can watch it
      const bad = this.res.findIndex(r => !r[0]); if (bad >= 0) this.sel = bad;
      tab("result"); near(); io.scrollIntoView({ block: "nearest" });
      if (bad < 0 && this.at0.every((t, k) => this.cases[k] && call(this.cases[k]) === t)) store.set(id, { passed: true });
    });
    const see = () => wait("Running.", async (py, was) => {
      clean();
      const code = ta.value, run = call(this.cases[this.sel]), r = await py.trace(code, run); if (!io.isConnected) return;
      if (!r.frames.length) { msg.textContent = !r.error || /expected an indented block after function/.test(r.error) ? "Nothing to watch yet. Write at least one line inside the function." : r.error.replace(/<\w+>, /, ""); return; }
      this.tab = was; this.watch(code, null, r.frames, run, r.result, { mine: code, error: r.error });
    });
    $("[data-run]", this.root).onclick = test; $("[data-see]", this.root).onclick = see;
    for (const k of ["undo", "redo"]) $(`[data-${k}]`, this.root).onclick = () => { ed[k](); ta.focus({ preventScroll: true }); };
    $("[data-reset]", this.root).onclick = () => {                                                        // one step, so undo brings your code back
      ed.set(this.starter()); ta.focus({ preventScroll: true });
      fresh(); tab("case");
    };
  }

  /** Keyboard: space, arrows, 1-4. Returns true when used. */
  press(e) {
    const r = this.root.getBoundingClientRect(); if (r.top > innerHeight - 120 || r.bottom < 120) return false;       // out of sight: Space scrolls as usual
    if (this.key && /^[1-4]$/.test(e.key)) return this.key(e);
    if (!this.frames) return false;
    if (e.key === " ") { this.toggle(); return true; }
    if (e.key === "ArrowRight") { this.stop(); this.go(this.i + 1); return true; }
    if (e.key === "ArrowLeft") { this.stop(); this.go(this.i - 1); return true; }
    return false;
  }
}
