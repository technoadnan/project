/* Two drills: put a sentence where it belongs, and estimate a number. */
import { $, $$, esc, icon } from "../util.js";
import { STEPS } from "../data/steps.js";
import { put } from "../store.js";

const SETS = {
  delivery: {
    options: STEPS.map(s => s.name),
    items: [
      ["Users can cancel an order.", 0, "Something a user can do: a functional requirement."],
      ["99.9% of requests answer in under 200 ms.", 0, "A quality with a number: a non-functional requirement."],
      ["Order, User, Restaurant, Courier", 1, "The nouns of the system, without columns."],
      ["POST /orders gives back the order id.", 2, "How the client asks for something."],
      ["The app server puts the image in S3, and its address in Postgres.", 3, "Which boxes a request passes. It makes an endpoint work."],
      ["A Lua script keeps two gateways from taking the same token.", 4, "It makes a design that already works correct under load."],
      ["We leave out payments today.", 0, "Setting the borders belongs at the start."],
      ["The list has a cursor, because it can get long.", 2, "Part of the contract between client and server."],
      ["A celebrity's posts are read from a cache, and not written to 50 million feeds.", 4, "A bottleneck that you found, and a tradeoff."],
      ["An arrow from the client to the load balancer to the order service.", 3, "Boxes and arrows."],
      ["If Redis is down, we let requests through.", 4, "What happens when a part fails, and which side you choose."],
      ["At peak there are 10,000 orders a second.", 0, "The size of the problem. It decides about everything after it."],
      ["The user id comes from the login token, not from the request body.", 2, "Who is asking is part of the API."],
      ["The status column goes here, next to the orders table.", 3, "You write down the important columns while you draw."],
    ],
  },
  blocks: {
    options: ["Load balancer", "Cache", "Queue and workers", "Object storage", "CDN", "Search index", "Read replicas", "Shards"],
    items: [
      ["One server can't take all requests any more.", 0, "Several servers, and somebody who shares the requests out."],
      ["A server crashes at night, and nobody should notice.", 0, "It sees that the server doesn't answer, and sends people to the others."],
      ["The same ten products are read a thousand times a second.", 1, "Keep the answer in memory, and the database can rest."],
      ["The front page takes a second to work out and is the same for everybody.", 1, "Work it out once, keep it for a minute."],
      ["Making a PDF takes 20 seconds, and the user is waiting.", 2, "Say “we're on it” at once, and let a worker do it."],
      ["After an order three mails go out. The mail service is slow today.", 2, "The jobs wait in line, and the order is done."],
      ["Users upload videos of 2 GB.", 3, "Big files don't belong in a database."],
      ["Ten years of invoices as PDF files, hardly ever opened.", 3, "Cheap, and it doesn't lose anything."],
      ["Pictures load slowly in Australia. Your servers are in Ireland.", 4, "Copies of the files near the people."],
      ["People type “blue running shoes” into a box.", 5, "Finding words in text, best match first."],
      ["Reading makes the database slow. Hardly anything is written, and every question is different.", 6, "Copies of the database answer questions. A cache wouldn't help if no question comes twice."],
      ["100,000 writes a second, far too many for one database.", 7, "Copies don't help with writing. Split the data."],
      ["The data is 50 TB and doesn't fit on one machine.", 7, "Each machine keeps a part of it."],
    ],
  },
  tech: {
    options: ["Postgres", "Cassandra or DynamoDB", "Redis", "Kafka", "Job queue (SQS, BullMQ)", "S3 and a CDN", "Elasticsearch", "SSE or WebSocket"],
    items: [
      ["Move money from one account to another. Both or none.", 0, "Two rows, one transaction."],
      ["Profile pictures, seen all over the world.", 5, "Big files that never change: object storage, with copies close to the user."],
      ["Count the requests of each client, shared by 20 servers.", 2, "Fast counters that everyone sees, and that may get lost."],
      ["Find “wireless headphones” even if someone types “headfones”.", 6, "Search by words, with typos. An index next to the main database."],
      ["500,000 sensor readings a second, always read by sensor and time.", 1, "Many writes and one known query: partition key sensor, sort key time."],
      ["Send a receipt by mail after an order, and try again if it fails.", 4, "One worker does it, confirms it, or it comes back."],
      ["Orders go to billing, statistics and search. Next month another team wants them from the start.", 3, "Many readers, each at their own pace, and replay."],
      ["Show a price on the screen the moment it changes.", 7, "The server has to speak first."],
      ["The 100 best players of the week, always up to date.", 2, "A sorted set."],
      ["A user can only have one account per email address.", 0, "A unique constraint, and related data next to it."],
      ["Make small versions of an uploaded video. It takes four minutes.", 4, "Slow work that nobody should wait for in the request."],
      ["Chat messages, billions of them, always the newest 50 of one chat.", 1, "Partition key chat, sort key time. It grows by adding machines."],
    ],
  },
};
const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function sort(el, { set }) {
  const D = SETS[set]; let L = mix(D.items), at = 0, missed = [], locked = false;
  const draw = () => {
    locked = false;
    if (at >= L.length) {
      const n = L.length - missed.length; put(s => { s.best = { ...s.best, [set]: Math.max(n / L.length, s.best?.[set] || 0) }; });
      el.innerHTML = `<div class="drill end"><p class="big">${n} of ${L.length}</p><p>${missed.length ? "Say why, for the ones you missed. Then try those again." : "All of them. That's the goal."}</p><div class="row">${missed.length ? `<button class="btn main" data-again="m">Try the ${missed.length} again</button>` : ""}<button class="btn" data-again="a">Start over</button></div></div>`; return;
    }
    el.innerHTML = `<div class="drill"><div class="bar"><i style="width:${(at / L.length) * 100}%"></i></div><p class="card-text">${esc(L[at][0])}</p><div class="picks">${D.options.map((o, i) => `<button class="pick" data-i="${i}">${esc(o)}</button>`).join("")}</div><div class="why" aria-live="polite"><p class="soft">${at + 1} of ${L.length}</p></div></div>`;
  };
  el.onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.again) { L = mix(b.dataset.again === "m" ? missed : D.items); at = 0; missed = []; return draw(); }
    if ("next" in b.dataset) { at++; return draw(); }
    if (locked) return; locked = true; const it = L[at], ok = +b.dataset.i === it[1]; if (!ok) missed.push(it);
    $$(".pick", el).forEach((p, i) => { p.disabled = true; if (i === it[1]) p.classList.add("yes"); else if (p === b) p.classList.add("wrong"); });
    $(".why", el).innerHTML = `<p><b>${ok ? "Right." : `It's ${esc(D.options[it[1]])}.`}</b> ${esc(it[2])}</p><button class="btn main" data-next>Next ${icon("next", 16)}</button>`; $("[data-next]", el).focus({ preventScroll: true });
  };
  draw();
}

/* ---------- estimates ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
const say = n => { for (const [k, u] of [[1e15, " quadrillion"], [1e12, " trillion"], [1e9, " billion"], [1e6, " million"], [1e3, ",000"]]) if (n >= k) { const v = n / k; return u === ",000" && v % 1 ? Math.round(n).toLocaleString("en") : `${+v.toFixed(v < 10 ? 1 : 0)}${u}`; } return `${+n.toFixed(n < 10 ? 1 : 0)}`; };
const size = b => { for (const [k, u] of [[1e15, "PB"], [1e12, "TB"], [1e9, "GB"], [1e6, "MB"], [1e3, "KB"]]) if (b >= k) return `${+(b / k).toFixed(b / k < 10 ? 1 : 0)} ${u}`; return `${b} B`; };
const ASK = [
  () => { const u = pick([1e6, 5e6, 2e7, 1e8]), r = pick([2, 5, 10, 20]); return { q: `${say(u)} users make ${r} requests a day each. How many requests a second, on average?`, a: (u * r) / 86400, unit: "requests a second", how: `${say(u)} × ${r} = ${say(u * r)} a day. Divide by 100,000 seconds: about ${say((u * r) / 1e5)}. At peak, say three times that.` }; },
  () => { const w = pick([1e6, 1e7, 1e8, 5e8]), b = pick([200, 500, 1000, 2000]); return { q: `${say(w)} new messages a day, ${b} bytes each. How much storage in a year?`, a: w * b * 365, bytes: true, how: `${say(w)} × ${b} bytes = ${size(w * b)} a day. Times 400 days, to keep it easy: about ${size(w * b * 400)}. Three copies make it three times as much.` }; },
  () => { const n = pick([1e6, 1e7, 1e8]), b = pick([100, 500, 1000]); return { q: `You want ${say(n)} sessions in Redis, ${b} bytes each. How much memory?`, a: n * b, bytes: true, how: `${say(n)} × ${b} bytes = ${size(n * b)}. ${n * b > 5e10 ? "Too much for one ordinary node, so split it." : "One node is enough. Leave some room for Redis itself."}` }; },
  () => { const s = pick([1e5, 1e6, 5e6]), m = pick([3, 5]); return { q: `${say(s)} people watch a stream at the same time, ${m} megabits a second each. How many gigabits a second is that?`, a: (s * m) / 1000, unit: "Gbit/s", how: `${say(s)} × ${m} Mbit = ${say(s * m)} Mbit, so ${say((s * m) / 1000)} Gbit/s. One server sends about 10 to 100. That's why there are CDNs.` }; },
  () => { const w = pick([2e4, 5e4, 1e5, 2e5]); return { q: `You have ${say(w)} writes a second, and one database machine can do 5,000. How many machines do you need?`, a: w / 5000, unit: "machines", how: `${say(w)} / 5,000 = ${say(w / 5000)}. Take about half as many again, so that one may fail and traffic may grow.` }; },
  () => { const v = pick([1e8, 1e9, 1e10]), t = pick([10, 100]); return { q: `A page is read ${t} times for each write, and there are ${say(v)} reads a day. How many writes a second?`, a: v / t / 86400, unit: "writes a second", how: `${say(v)} / ${t} = ${say(v / t)} writes a day. Divide by 100,000: about ${say(v / t / 1e5)} a second.` }; },
];
function read(t, bytes) {
  const m = t.trim().toLowerCase().replace(/,(?=\d{3})/g, "").match(/^([\d.]+)\s*([a-z]*)/); if (!m || isNaN(+m[1])) return null;
  const U = bytes ? { b: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, pb: 1e15 } : { "": 1, k: 1e3, thousand: 1e3, m: 1e6, mio: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, t: 1e12, g: 1, gbit: 1, tbit: 1e3 };
  return m[2] in U ? m[1] * U[m[2]] : bytes ? null : +m[1];
}
export function estimate(el) {
  let q, last = -1, n = 0, ok = 0;
  const draw = () => {
    let i; do i = Math.floor(Math.random() * ASK.length); while (i === last); last = i; q = ASK[i]();
    el.innerHTML = `<form class="drill"><p class="card-text">${esc(q.q)}</p><div class="row"><input id="est" autocomplete="off" aria-label="Your estimate" placeholder="${q.bytes ? "For example 40 TB" : "For example 1200 or 5k"}"><button class="btn main">Check</button><button class="btn" type="button" data-skip>Another one</button></div><div class="why" aria-live="polite"><p class="soft">No calculator. Within three times of the exact number counts as right.${n ? ` So far ${ok} of ${n}.` : ""}</p></div></form>`;
  };
  el.onsubmit = e => {
    e.preventDefault(); const v = read($("#est", el).value, q.bytes), why = $(".why", el);
    if (v == null) { why.innerHTML = `<p>${q.bytes ? "Write a number with KB, MB, GB, TB or PB." : "Write a number. 5k and 2m work, too."}</p>`; return; }
    const f = v / q.a, right = f >= 1 / 3 && f <= 3; if (!why.dataset.done) { n++; ok += right; } why.dataset.done = 1;
    why.innerHTML = `<p><b>${right ? "Close enough." : f > 3 ? "Too high." : "Too low."}</b> Exactly it's ${q.bytes ? size(q.a) : `${say(q.a)} ${q.unit}`}.</p><p>${esc(q.how)}</p>`;
  };
  el.onclick = e => { if (e.target.closest("[data-skip]")) { draw(); $("#est", el).focus(); } };
  draw();
}
