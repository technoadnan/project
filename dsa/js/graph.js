/* The map: a small force layout on a canvas. Patterns are the big nodes, problems hang off them. */
import { ink, onTheme } from "./theme.js";
export const FAMILY = {
  arrays: { name: "Arrays", short: "Arrays", c: "var(--f-arrays)" }, lists: { name: "Linked lists", short: "Lists", c: "var(--f-lists)" }, stacks: { name: "Stacks", short: "Stacks", c: "var(--f-stacks)" }, search: { name: "Search and greedy", short: "Search", c: "var(--f-search)" },
  heaps: { name: "Heaps", short: "Heaps", c: "var(--f-heaps)" }, trees: { name: "Recursion and trees", short: "Trees", c: "var(--f-trees)" }, graphs: { name: "Graphs", short: "Graphs", c: "var(--f-graphs)" }, dp: { name: "Dynamic programming", short: "DP", c: "var(--f-dp)" }
};
const RING = ["arrays", "stacks", "heaps", "graphs", "trees", "dp", "search", "lists"];

export class Graph {
  constructor(canvas, nodes, links, { onPick, onOpen, onZoom, mini, focus } = {}) {
    Object.assign(this, { canvas, nodes, links, onPick, onOpen, onZoom, mini, focus, k: 1, x: 0, y: 0, hot: null, picked: null, lit: null, heat: 1 });
    this.c = canvas.getContext("2d"); this.by = new Map(nodes.map(n => [n.id, n]));
    this.near = new Map(nodes.map(n => [n.id, new Set([n.id])]));
    links.forEach(l => { l.a = this.by.get(l.s); l.b = this.by.get(l.t); this.near.get(l.s).add(l.t); this.near.get(l.t).add(l.s); });
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - .5;
    const tall = !mini && canvas.parentElement?.clientWidth < 620; this.tall = tall; const count = {}; nodes.forEach(n => {
      const i = RING.indexOf(n.family), a = i / RING.length * 6.283 - 2.2, r = mini ? 0 : 330;
      n.ax = Math.cos(a) * r * (tall ? .62 : 1.35); n.ay = Math.sin(a) * r * (tall ? 1.3 : .86); count[n.pat] = (count[n.pat] || 0) + 1;
      n.r = n.kind === "pattern" ? (mini && n.id !== focus ? 7 : 10.5) : n.kind === "problem" ? 4.6 : 3; n.m = n.kind === "pattern" ? 9 : 1;
    });
    const pat = {}; nodes.forEach(n => { if (n.kind === "pattern") { n.x = n.ax + rnd() * 160; n.y = n.ay + rnd() * 160; pat[n.id] = n; } });
    nodes.forEach(n => { if (n.kind !== "pattern") { const p = pat[n.pat] || n; n.x = (p.x ?? 0) + rnd() * 90; n.y = (p.y ?? 0) + rnd() * 90; } n.vx = n.vy = 0; });
    if (mini) {                                                  // few nodes: a plain ring reads best
      const ring = nodes.filter(n => n.id !== focus), c = this.by.get(focus); c.x = c.y = 0;
      ring.forEach((n, i) => { const a = i / ring.length * 6.283 - 1.2; n.x = Math.cos(a) * 150; n.y = Math.sin(a) * 82; });
    } else for (let i = 0; i < 320; i++) this.step(1 - i / 340);
    this.heat = 0; this.events();
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(canvas.parentElement); this.off = onTheme(() => this.ask());
  }
  destroy() { this.ro.disconnect(); this.off(); cancelAnimationFrame(this.raf); this.dead = true; }

  step(heat) {
    const N = this.nodes, big = this.mini ? 420 : 1;
    for (let i = 0; i < N.length; i++) {
      const a = N[i];
      for (let j = i + 1; j < N.length; j++) {
        const b = N[j]; let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy; if (d2 > 60000) continue; if (d2 < 9) { dx = .5 + dx; d2 = 9; }
        const q = this.mini ? 90 : a.m > 1 && b.m > 1 ? 330 : a.m > 1 || b.m > 1 ? 62 : 26, f = q / d2 * heat * 6, w = a.m + b.m;
        a.vx += dx * f * b.m / w * 2; a.vy += dy * f * b.m / w * 2; b.vx -= dx * f * a.m / w * 2; b.vy -= dy * f * a.m / w * 2;
      }
      if (a.kind === "pattern" || this.mini) { a.vx += (a.ax - a.x) * (this.tall ? .05 : .02) * heat; a.vy += (a.ay - a.y) * .02 * heat; }
    }
    this.links.forEach(l => {
      const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, d = Math.hypot(dx, dy) || 1, home = l.kind === "has" ? 1 : 0;
      const len = this.mini ? 95 : home ? (l.b.kind === "drill" || l.a.kind === "drill" ? 74 : 48) : l.kind === "not" ? 170 : 150, f = (d - len) / d * heat * (home || this.mini ? .16 : .012), w = l.a.m + l.b.m;
      l.a.vx += dx * f * l.b.m / w * 2; l.a.vy += dy * f * l.b.m / w * 2; l.b.vx -= dx * f * l.a.m / w * 2; l.b.vy -= dy * f * l.a.m / w * 2;
    });
    N.forEach(n => { if (n === this.held) { n.vx = n.vy = 0; return; } n.vx *= .6; n.vy *= .6; n.x += Math.max(-24, Math.min(24, n.vx)); n.y += Math.max(-24, Math.min(24, n.vy)); });
  }
  size() {
    const p = this.canvas.parentElement, w = p.clientWidth, h = p.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || !h) return;
    this.canvas.width = w * d; this.canvas.height = h * d; this.canvas.style.width = w + "px"; this.canvas.style.height = h + "px"; this.w = w; this.h = h; this.d = d;
    if (!this.moved) this.fit(); this.ask();
  }
  /** Space taken by panels on top of the canvas: { l, r, t, b }. */
  fit(ids, inset = this.inset || {}, near) {
    const N = ids ? this.nodes.filter(n => ids.has(n.id)) : this.nodes, pad = this.mini ? 42 : near ? Math.min(96, this.w * .13) : this.tall ? 26 : 46, { l = 0, r = 0, t = 0, b = 0 } = inset;
    const xs = N.map(n => n.x), ys = N.map(n => n.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), W = this.w - l - r, H = this.h - t - b;
    const k = Math.min(this.mini ? 1.15 : 1.9, (W - pad * 2) / Math.max(60, x1 - x0), (H - pad * 2) / Math.max(60, y1 - y0));
    this.glide(k, l + W / 2 - (x0 + x1) / 2 * k, t + H / 2 - (y0 + y1) / 2 * k);
  }
  glide(k, x, y) {
    if (!this.drawn || matchMedia("(prefers-reduced-motion: reduce)").matches) { this.k = k; this.x = x; this.y = y; return this.ask(); }
    this.to = { k, x, y }; this.ask();
  }
  ask() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(() => { this.raf = 0; this.frame(); }); }
  frame() {
    if (this.heat > .02) { this.step(this.heat); this.heat *= this.held ? .995 : .95; }
    if (this.to) { const t = this.to, e = .2; this.k += (t.k - this.k) * e; this.x += (t.x - this.x) * e; this.y += (t.y - this.y) * e; if (Math.abs(t.x - this.x) + Math.abs(t.y - this.y) < .6 && Math.abs(t.k - this.k) < .003) { Object.assign(this, t); this.to = null; } }
    this.paint(); if (this.heat > .02 || this.to) this.ask();
  }

  /** Calm by default: every node navy. The chosen one is teal, what it connects to violet, and the path you walk gets arrows. */
  paint() {
    const { c, d, k, x, y } = this, I = ink; this.drawn = true;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, this.w, this.h);
    if (!this.mini) { const g = 26; c.fillStyle = I("--m-dot"); for (let i = x % g; i < this.w; i += g) for (let j = y % g; j < this.h; j += g) c.fillRect(i, j, 1.4, 1.4); }
    const main = this.hot || this.picked || (this.mini ? this.focus : null), set = main ? this.near.get(main) : this.lit, dim = id => set && !set.has(id), way = this.path || [];
    const P = n => [n.x * k + x, n.y * k + y], z = Math.max(this.tall ? .5 : .75, Math.min(1.5, Math.sqrt(k))), onWay = (s, t) => { for (let i = 1; i < way.length; i++) if ((way[i - 1] === s && way[i] === t) || (way[i - 1] === t && way[i] === s)) return true; return false; };
    for (const l of this.links) {
      const on = main ? l.s === main || l.t === main : set ? set.has(l.s) && set.has(l.t) : false, [ax, ay] = P(l.a), [bx, by] = P(l.b); if (onWay(l.s, l.t)) continue;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.strokeStyle = I(on ? "--m-on" : "--m-link"); c.lineWidth = on ? 1.4 : 1;
      c.globalAlpha = on ? .8 : set ? .12 : l.kind === "has" ? .75 : l.kind === "not" ? .5 : .28; c.stroke();
    }
    c.globalAlpha = 1;
    for (let i = 1; i < way.length; i++) {                                      // the path, with arrowheads
      const a = this.by.get(way[i - 1]), b = this.by.get(way[i]); if (!a || !b) continue; const [ax, ay] = P(a), [bx, by] = P(b), L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L, r = b.r * z + 7, ex = bx - ux * r, ey = by - uy * r;
      c.strokeStyle = c.fillStyle = I("--m-way"); c.lineWidth = 2.4; c.beginPath(); c.moveTo(ax + ux * (a.r * z + 3), ay + uy * (a.r * z + 3)); c.lineTo(ex, ey); c.stroke();
      c.beginPath(); c.moveTo(ex + ux * 5, ey + uy * 5); c.lineTo(ex - ux * 7 - uy * 6, ey - uy * 7 + ux * 6); c.lineTo(ex - ux * 7 + uy * 6, ey - uy * 7 - ux * 6); c.fill();
    }
    for (const n of this.nodes) {
      const [px, py] = P(n), r = n.r * z, off = dim(n.id) && !way.includes(n.id); if (px < -80 || py < -40 || px > this.w + 80 || py > this.h + 40) continue;
      const me = n.id === main, lit = me || (set && set.has(n.id)), big = n.kind === "pattern"; c.globalAlpha = off ? .3 : 1;
      c.beginPath(); c.arc(px, py, r, 0, 6.283); c.fillStyle = I(me ? "--m-me" : lit || way.includes(n.id) ? "--m-near" : n.done ? "--m-done" : "--m-node"); c.fill();
      c.lineWidth = big ? 1.4 : 1; c.strokeStyle = I(me ? "--m-me" : lit ? "--m-near" : n.done ? "--m-done" : "--m-ring"); c.stroke();
      if (me) { c.beginPath(); c.arc(px, py, r + 4, 0, 6.283); c.lineWidth = 1.6; c.stroke(); }
      if (big && n.share && !me) { c.beginPath(); c.arc(px, py, r + 3.5, -1.571, -1.571 + 6.283 * n.share); c.lineWidth = 2.2; c.strokeStyle = I("--m-done"); c.stroke(); }          // how much is solved
    }
    c.textAlign = "center"; c.textBaseline = "middle"; const boxes = this.nodes.filter(n => n.kind === "pattern" || n.id === main).filter(n => !dim(n.id)).map(n => { const [px, py] = P(n), r = n.r * z + 3; return [px - r, py - r, px + r, py + r]; }), small = this.w < 620, free = b => { if (boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return false; boxes.push(b); return true; };
    for (const n of [...this.nodes].sort((a, b) => (b.id === main) - (a.id === main) || way.includes(b.id) - way.includes(a.id) || b.r - a.r)) {
      const big = n.kind === "pattern", me = n.id === main, close = main && set.has(n.id), walk = way.includes(n.id); if (!big && !close && !walk && k < 1.7) continue; if (dim(n.id) && !walk) continue;
      let [px, py] = P(n); c.font = `500 ${small ? 12.5 : 13}px Geist, system-ui, sans-serif`; const t = n.name.length > 30 ? n.name.slice(0, 29) + "…" : n.name, w = c.measureText(t).width + 14, top = py + n.r * z + 7; if (this.mini) px = Math.max(w / 2 + 6, Math.min(this.w - w / 2 - 6, px)); if (px < -60 || px > this.w + 60) continue;
      if (!free([px - w / 2, top, px + w / 2, top + 21]) && !me) continue;
      c.globalAlpha = 1; c.beginPath(); c.roundRect(px - w / 2, top, w, 21, 5); c.fillStyle = I("--m-pill"); c.fill(); if (me || walk) { c.lineWidth = 1.4; c.strokeStyle = I(me ? "--m-me" : "--m-way"); c.stroke(); }
      c.fillStyle = I(me ? "--m-name" : big ? "--m-name" : "--m-sub"); c.fillText(t, px, top + 11);
    }
    c.globalAlpha = 1; this.onZoom?.(k);
  }

  at(px, py) { let best = null, bd = 1e9; for (const n of this.nodes) { const d = Math.hypot(n.x * this.k + this.x - px, n.y * this.k + this.y - py), lim = Math.max(14, n.r * this.k + 8); if (d < lim && d - n.r * 2 < bd) { bd = d - n.r * 2; best = n; } } return best; }
  zoom(px, py, f) { const k = Math.max(.25, Math.min(4, this.k * f)); this.x = px - (px - this.x) * k / this.k; this.y = py - (py - this.y) * k / this.k; this.k = k; this.moved = true; this.to = null; this.ask(); }
  pick(id, move) { this.picked = id; if (move && id) { this.moved = true; this.fit(this.near.get(id)); } this.ask(); }
  events() {
    const el = this.canvas, pts = new Map(); let start = null, gap = 0;
    const xy = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.onpointerdown = e => { el.setPointerCapture(e.pointerId); const [px, py] = xy(e); pts.set(e.pointerId, [px, py]); if (pts.size === 1) { const n = this.at(px, py); start = { px, py, x: this.x, y: this.y, n, far: false }; } else { const [a, b] = [...pts.values()]; gap = Math.hypot(a[0] - b[0], a[1] - b[1]); start = null; this.held = null; } };
    el.onpointermove = e => {
      const [px, py] = xy(e);
      if (pts.has(e.pointerId)) pts.set(e.pointerId, [px, py]);
      if (pts.size === 2 && !this.mini) { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); this.zoom((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, g / (gap || g)); gap = g; return; }
      if (!start) { const n = this.at(px, py), id = n?.id || null; if (id !== this.hot) { this.hot = id; el.style.cursor = id ? "pointer" : ""; this.ask(); } return; }
      if (Math.hypot(px - start.px, py - start.py) > 5) start.far = true; if (!start.far) return;
      if (start.n) { this.held = start.n; if (this.mini) return; start.n.x = (px - this.x) / this.k; start.n.y = (py - this.y) / this.k; this.heat = Math.max(this.heat, .35); this.ask(); }
      else if (!this.mini) { this.x = start.x + px - start.px; this.y = start.y + py - start.py; this.moved = true; this.to = null; this.ask(); }
    };
    const up = e => { pts.delete(e.pointerId); if (start && !start.far && e.type === "pointerup") { const n = start.n; this.hot = null; this.onPick?.(n?.id || null); } start = null; this.held = null; };
    el.onpointerup = up; el.onpointercancel = up; el.onpointerleave = () => { if (!start && this.hot) { this.hot = null; this.ask(); } };
    el.ondblclick = e => { const n = this.at(...xy(e)); if (n) this.onOpen?.(n.id); };
    if (!this.mini) el.addEventListener("wheel", e => { e.preventDefault(); const [px, py] = xy(e); this.zoom(px, py, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016))); }, { passive: false });
  }
}
