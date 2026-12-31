/* A drawing of boxes and arrows in which a request travels, one step at a time. */
import { $, $$, esc, icon, make, still } from "./util.js";

const W = 760, SIZE = { w: 132, h: 54 };

/** Where a line from the middle of a box to another box leaves it. */
function rim([x, y], [tx, ty]) {
  const dx = tx - x, dy = ty - y;
  const k = Math.min(dx ? SIZE.w / 2 / Math.abs(dx) : 9, dy ? SIZE.h / 2 / Math.abs(dy) : 9, 1);
  return [x + dx * k, y + dy * k];
}

function shape([x, y, name, sub, kind]) {
  const { w, h } = SIZE, l = x - w / 2, t = y - h / 2;
  let body = `<rect x="${l}" y="${t}" width="${w}" height="${h}" rx="${kind === "client" ? 27 : 10}"/>`;
  if (kind === "db") body = `<path d="M${l} ${t + 7}v${h - 14}c0 9 ${w} 9 ${w} 0v${14 - h}"/><ellipse cx="${x}" cy="${t + 7}" rx="${w / 2}" ry="7"/>`;
  if (kind === "queue") body += `<path class="thin" d="M${l + w - 10} ${t + 8}v${h - 16}M${l + w - 16} ${t + 8}v${h - 16}M${l + w - 22} ${t + 8}v${h - 16}"/>`;
  const dy = kind === "db" ? 6 : 0, dx = kind === "queue" ? -9 : 0;
  return `${body}<text x="${x + dx}" y="${y + dy + (sub ? -3 : 5)}" class="nm">${esc(name)}</text>${sub ? `<text x="${x + dx}" y="${y + dy + 13}" class="sb">${esc(sub)}</text>` : ""}`;
}

export function flow(el, data, { auto = false } = {}) {
  const N = data.nodes, line = {};
  const edges = data.edges.map(([a, b]) => {
    const d = `M${rim(N[a], N[b])}L${rim(N[b], N[a])}`;
    line[`${a}>${b}`] = [d, 1]; line[`${b}>${a}`] = [d, -1];
    return `<path class="ed" data-e="${a}>${b}" d="${d}"/>`;
  });
  const nodes = Object.entries(N).map(([k, n]) => `<g class="nd k-${n[4]}" data-n="${k}">${shape(n)}</g>`);
  const box = make(`<figure class="flow">
    <div class="flow-in"><svg viewBox="0 0 ${W} ${data.h}" role="img" aria-label="${esc(Object.values(N).map(n => n[2]).join(", "))}">${edges.join("")}${nodes.join("")}<g class="pk" hidden><rect rx="9" height="20" y="-10"/><text y="4.5"></text></g></svg></div>
    <figcaption><p aria-live="polite"></p><div class="row">
      <button class="btn sq" data-d="-1" aria-label="Step back">${icon("back")}</button><button class="btn sq" data-play aria-label="Play">${icon("play")}</button><button class="btn sq" data-d="1" aria-label="Next step">${icon("next")}</button>
      <span class="dots">${data.steps.map((_, i) => `<button data-i="${i}" aria-label="Step ${i + 1}"></button>`).join("")}</span></div></figcaption></figure>`);
  el.append(box);
  const pk = $(".pk", box), view = $(".flow-in", box), note = $("figcaption p", box), play = $("[data-play]", box);
  let at = 0, raf = 0, wait = 0, on = false;

  function show(i, move = true) {
    cancelAnimationFrame(raf); clearTimeout(wait); at = i;
    const s = data.steps[i], used = new Set(s.path.slice(1).flatMap((b, k) => [`${s.path[k]}>${b}`, `${b}>${s.path[k]}`]));
    note.innerHTML = s.note;
    $$(".dots button", box).forEach((b, n) => b.setAttribute("aria-current", n === i));
    $$(".ed", box).forEach(e => e.classList.toggle("on", used.has(e.dataset.e)));
    $$(".nd", box).forEach(n => n.classList.toggle("on", s.path.includes(n.dataset.n)));
    const legs = s.path.slice(1).map((b, k) => {
      const [d, way] = line[`${s.path[k]}>${b}`], p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", d); const [ax, ay] = N[s.path[k]], [bx, by] = N[b], dx = Math.abs(ax - bx), dy = Math.abs(ay - by), side = dx / SIZE.w > dy / SIZE.h;
      return { p, way, len: p.getTotalLength(), room: side ? dx - SIZE.w : 999, top: Math.min(ay, by) - SIZE.h / 2 - 14 };
    });
    const text = $("text", pk), r = $("rect", pk);
    text.textContent = s.tag || ""; pk.removeAttribute("hidden"); pk.setAttribute("class", `pk ${s.tone || ""}`);
    const w = s.tag ? text.getComputedTextLength() + 16 : 14; r.setAttribute("width", w); r.setAttribute("x", -w / 2); r.setAttribute("height", s.tag ? 20 : 14); r.setAttribute("y", s.tag ? -10 : -7);
    const wide = view.scrollWidth - view.clientWidth > 4, k1 = view.scrollWidth / W, half = view.clientWidth / 2;      // on a phone the drawing is wider than the screen and follows the request
    // the label rides above two boxes that stand side by side if there is no room for it between them
    const put = (leg, t) => { const c = leg.p.getPointAtLength((leg.way > 0 ? t : 1 - t) * leg.len); pk.setAttribute("transform", `translate(${c.x} ${leg.room < w + 12 ? leg.top : c.y})`); if (wide) view.scrollLeft = c.x * k1 - half; };
    const done = () => { if (on) wait = setTimeout(() => (at + 1 < data.steps.length ? show(at + 1) : auto ? show(0) : stop()), 2600); };
    if (!move || still()) { put(legs.at(-1), .5); return done(); }
    const all = legs.reduce((n, l) => n + l.len, 0), T = 500 + all * 2.4, t0 = performance.now();
    const step = t => {
      let d = Math.min(1, Math.max(0, (t - t0) / T)) * all, k = 0;
      while (k < legs.length - 1 && d > legs[k].len) { d -= legs[k].len; k++; }
      put(legs[k], Math.min(1, d / legs[k].len));
      if (t - t0 < T) raf = requestAnimationFrame(step); else done();
    };
    step(t0);
  }
  const face = () => { play.innerHTML = icon(on ? "pause" : "play"); play.setAttribute("aria-label", on ? "Pause" : "Play"); };
  const stop = () => { on = false; clearTimeout(wait); face(); };
  box.onclick = e => {
    const b = e.target.closest("button"), n = data.steps.length; if (!b) return;
    if (b.dataset.d) { stop(); show((at + +b.dataset.d + n) % n); }
    else if (b.dataset.i) { stop(); show(+b.dataset.i); }
    else if (on) stop();
    else { on = true; face(); show(at === n - 1 ? 0 : at); }
  };
  if (auto && !still()) { on = true; face(); }
  show(0, auto);
  return () => { on = false; cancelAnimationFrame(raf); clearTimeout(wait); };
}
