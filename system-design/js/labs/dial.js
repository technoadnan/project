/* Sliders with a result: turn one and see what happens. Used by the basics. */
import { $, esc, many } from "../util.js";

const big = n => (n >= 1e9 ? `${+(n / 1e9).toPrecision(3)} billion` : n >= 1e6 ? `${+(n / 1e6).toPrecision(3)} million` : Math.round(n).toLocaleString("en"));
const time = ms => (ms < 1 ? `${+ms.toPrecision(2)} ms` : ms < 1000 ? `${+ms.toPrecision(3)} ms` : ms < 6e4 ? `${+(ms / 1000).toPrecision(3)} s` : ms < 36e5 ? `${+(ms / 6e4).toPrecision(2)} min` : ms < 864e5 ? `${+(ms / 36e5).toPrecision(2)} hours` : `${+(ms / 864e5).toPrecision(3)} days`);
const pct = x => `${Math.round(x * 100)}%`;
/* knobs: [id, name, min, max, step, start, how to show it, what it means]. out: tiles [label, value, tone] and a sentence. */
const SETS = {
  index: {
    tip: "Make the table bigger. Watch how both ways of finding one row change.",
    knobs: [["n", "Rows in the table", 2, 9, .5, 5, big, x => Math.round(10 ** x)]],
    out: ({ n }) => { const steps = Math.max(1, Math.ceil(Math.log(n) / Math.log(300))), scan = n / 1e4, idx = steps * .1; return { tiles: [["Without an index", `${big(n)} rows read`, "bad", `about ${time(scan)}`], ["With an index", many(steps, "step"), "ok", `about ${time(idx)}`]], say: scan / idx < 5 ? "So small that it makes no difference. Databases often don't even use the index here." : `The index is about ${big(scan / idx)} times faster. Ten times more rows make the scan ten times slower, and the index hardly at all.` }; },
    note: "Reckoned with 10 million rows a second for the scan and 0.1 ms for each step.",
  },
  cache: {
    tip: "The database here can do 5,000 requests a second. Find the hit rate that saves it.",
    knobs: [["r", "Requests a second", 1000, 50000, 1000, 20000, big], ["h", "Hit rate", 0, 99, 1, 0, x => `${x}%`]],
    out: ({ r, h }) => { const db = r * (1 - h / 100), avg = 1 + (1 - h / 100) * 20, over = db > 5000; return { tiles: [["Reach the database", `${big(db)} a second`, over ? "bad" : "ok", over ? "too many" : `${pct(db / 5000)} of what it can do`], ["Average answer", time(avg), "", "1 ms cache, 20 ms database"]], say: over ? `The database breaks down. You need a hit rate of at least ${Math.ceil((1 - 5000 / r) * 100)}%.` : h === 0 ? "It works without any hits. Then you don't need a cache for the load, only for speed." : `It holds. But if the cache fails, all ${big(r)} go to the database at once${r > 5000 ? ", and that's too many. Say in the interview what you do then" : ", and it could take them"}.` }; },
  },
  poll: {
    tip: "Everybody asks “anything new?” at a fixed interval. How much is that?",
    knobs: [["u", "People with the app open", 3, 7, .5, 5, big, x => Math.round(10 ** x)], ["s", "Seconds between two questions", 1, 60, 1, 5, x => `${x} s`]],
    out: ({ u, s }) => { const r = u / s, srv = Math.ceil(r / 1000); return { tiles: [["Requests", `${big(r)} a second`, r > 1e5 ? "bad" : r > 1e4 ? "" : "ok", `${many(srv, "server")} with 1,000 each`], ["The news comes late by", `${s / 2} s`, s > 20 ? "bad" : "ok", `on average, ${s} s at worst`]], say: r > 1e5 ? "That's a lot of servers for the answer “no”. Open connections (SSE or WebSocket) are cheaper here." : r > 1e4 ? "Possible, but most of it is for nothing. Think about SSE." : "That's nothing. Polling is fine here, and much simpler." }; },
  },
  load: {
    tip: "One server does 500 requests a second, 20 ms each. Fill them up, then turn one off.",
    knobs: [["r", "Requests a second", 100, 5000, 100, 800, big], ["n", "Servers", 1, 12, 1, 3, x => `${x}`]], check: ["d", "One server is broken"],
    out: ({ r, n, d }) => { const m = n - (d ? 1 : 0), u = m ? r / (m * 500) : 9, full = u >= 1; return { tiles: [["Throughput", `${big(Math.min(r, m * 500))} a second`, full ? "bad" : "", r > m * 500 ? `${big(r - m * 500)} a second get no answer` : full ? "not one more fits in" : "all get an answer"], ["How full they are", full ? "100%" : pct(u), full ? "bad" : u > .8 ? "warn" : "ok", many(m, "server")], ["Latency", full ? "grows and grows" : time(20 / (1 - u)), full ? "bad" : u > .8 ? "warn" : "ok", "20 ms if nobody waits"]], say: full ? "More comes in than goes out. The line gets longer and longer. Add servers, or turn people away kindly (429)." : u > .8 ? "It works, but requests wait for each other. One more server makes everything faster." : d ? "One is broken, and nobody notices. That's what the spare room is for." : "There's room. Now tick “One server is broken”. Does it still hold?" }; },
    note: "Simplified: waiting time grows as 1 / (1 − how full it is). Real systems behave in a similar way.",
  },
  nines: {
    tip: "A request passes several parts, and all of them have to work. Then give each part a spare one.",
    knobs: [["a", "Each part is up", 0, 4, 1, 1, x => `${x}%`, x => [99, 99.9, 99.95, 99.99, 99.999][x]], ["n", "Parts one after another", 1, 10, 1, 3, x => `${x}`], ["c", "Copies of each part", 1, 3, 1, 1, x => `${x}`]],
    out: ({ a, n, c }) => { const down = 1 - (1 - (1 - a / 100) ** c) ** n, up = 100 * (1 - down), left = down * 365 * 864e5; return { tiles: [["All together", up > 99.99999 ? "over 99.99999%" : `${+up.toFixed(up > 99.99 ? 5 : up > 99 ? 3 : 2)}%`, up >= 99.99 ? "ok" : up >= 99.9 ? "" : "bad", many(n * c, "machine")], ["Down in a year", left < 1000 ? "under a second" : time(left), up >= 99.99 ? "ok" : up >= 99.9 ? "" : "bad", ""]], say: c > 1 ? "A part is only down if all its copies are down at the same moment. That helps more than better machines. In real life copies often fail together, for example after a bad update." : n > 1 ? `${n} parts that need each other are down ${n} times as often as one. Now give each of them a copy.` : "One part. Now put more of them in a row." }; },
  },
};

export function dial(el, { set }) {
  const D = SETS[set], v = Object.fromEntries(D.knobs.map(k => [k[0], k[5]]));
  el.innerHTML = `<p class="tip">${esc(D.tip)}</p><div class="row knobs">${D.knobs.map(([id, name, a, b, st, at]) => `<label>${esc(name)} <input type="range" data-k="${id}" min="${a}" max="${b}" step="${st}" value="${at}"><output></output></label>`).join("")}${D.check ? `<label class="tick"><input type="checkbox" data-k="${D.check[0]}"> ${esc(D.check[1])}</label>` : ""}</div><div class="d-tiles"></div><p class="d-say" aria-live="polite"></p>${D.note ? `<p class="fine">${esc(D.note)}</p>` : ""}`;
  const draw = () => {
    const real = { ...v }; D.knobs.forEach(([id, , , , , , show, to]) => { if (to) real[id] = to(v[id]); const i = $(`[data-k="${id}"]`, el); i.nextElementSibling.textContent = show(real[id]); i.setAttribute("aria-valuetext", show(real[id])); });
    const o = D.out(real); $(".d-tiles", el).innerHTML = o.tiles.map(([n, x, tone, sub]) => `<div class="d-tile ${tone}"><span>${esc(n)}</span><b>${esc(x)}</b><small>${esc(sub)}</small></div>`).join(""); $(".d-say", el).textContent = o.say;
  };
  el.addEventListener("input", e => { const k = e.target.dataset.k; if (k) { v[k] = e.target.type === "checkbox" ? e.target.checked : +e.target.value; draw(); } }); draw();
}
