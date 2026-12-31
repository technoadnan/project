/* Two consoles for beginners: a small web API and a small SQL database. Both live in this page and know only what the tasks need, and a bit more. */
import { terminal } from "./console.js";

/* ---------- HTTP ---------- */
const TEXT = { 200: "OK", 201: "Created", 204: "No Content", 400: "Bad Request", 404: "Not Found", 405: "Method Not Allowed" };
const answer = (code, body, extra = "") => ({ code, body, text: `${code} ${TEXT[code]}${extra ? `\n${extra}` : ""}${body === undefined ? "" : `\n\n${JSON.stringify(body, null, Array.isArray(body) ? 0 : 1).replace(/\},\{/g, "},\n {").replace(/\n\s*/g, m => (Array.isArray(body) ? "\n " : " "))}`}` });
function web(db, line) {
  if (/^help$/i.test(line)) return "GET /books · GET /books/1 · GET /books?author=Orwell\nPOST /books {\"title\":\"…\",\"author\":\"…\"}\nPUT /books/1 {…} · PATCH /books/1 {…} · DELETE /books/1";
  const m = line.match(/^([a-z]+)\s+(\/\S*)\s*(.*)$/i); if (!m) throw new Error("Write a method, a path, and maybe a body. For example: GET /books");
  const way = m[1].toUpperCase(), [path, query = ""] = m[2].split("?"), p = path.replace(/\/$/, "").split("/").slice(1); let body;
  if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(way)) return answer(405, { error: `${way} isn't a method that this server knows` });
  if (p[0] !== "books" || p.length > 2) return answer(404, { error: "There's nothing at this path. Try /books" });
  if (m[3]) { try { body = JSON.parse(m[3].replace(/[“”]/g, '"')); } catch { return answer(400, { error: "The body isn't valid JSON. Names and texts need double quotes" }); } if (!body || typeof body !== "object" || Array.isArray(body)) return answer(400, { error: "The body has to be an object: { … }" }); delete body.id; }
  const id = p[1] && +p[1], at = db.books.findIndex(b => b.id === id), needs = () => (!body ? "A body is missing" : typeof body.title !== "string" || !body.title.trim() ? "title is missing" : "");
  if (!p[1]) {
    if (way === "GET") { const q = new URLSearchParams(query); return answer(200, db.books.filter(b => [...q].every(([k, v]) => String(b[k] ?? "").toLowerCase().includes(v.toLowerCase())))); }
    if (way === "POST") { const e = needs(); if (e) return answer(400, { error: e }); const b = { id: ++db.last, ...body }; db.books.push(b); return answer(201, b, `Location: /books/${b.id}`); }
    return answer(405, { error: `${way} needs one book, such as /books/1` });
  }
  if (way === "POST") return answer(405, { error: "POST goes to /books. The server chooses the id" });
  if (at < 0) return answer(404, { error: `There's no book ${p[1]}` });
  if (way === "GET") return answer(200, db.books[at]);
  if (way === "DELETE") { db.books.splice(at, 1); return answer(204); }
  if (way === "PUT") { const e = needs(); if (e) return answer(400, { error: e }); return answer(200, (db.books[at] = { id, ...body })); }
  if (!body) return answer(400, { error: "A body is missing" }); return answer(200, Object.assign(db.books[at], body));
}
const is = (line, re) => re.test(line.trim());
export const http = el => terminal(el, {
  id: "http", prompt: "→", hello: "A small server for books. Write a method and a path, for example GET /books. HELP shows everything.", run: web,
  make: () => ({ last: 2, books: [{ id: 1, title: "Dune", author: "Frank Herbert" }, { id: 2, title: "1984", author: "George Orwell" }] }),
  tasks: [
    { q: "Ask for all books.", a: "GET /books", ok: (d, l, o) => o.code === 200 && is(l, /^get \/books\/?$/i), why: "GET only reads. 200 means that it worked, and the answer is JSON." },
    { q: "Now only book 2.", a: "GET /books/2", ok: (d, l, o) => o.code === 200 && is(l, /^get \/books\/2$/i), why: "The path says which one. One thing, one path." },
    { q: "Ask for book 99. Which number do you get?", a: "GET /books/99", ok: (d, l, o) => o.code === 404 && is(l, /^get \/books\/\d+$/i), why: "404: the server is fine, but this thing isn't there. 4xx means that the one who asks made the mistake." },
    { q: "Add a book of your own, with a <code>title</code>.", a: 'POST /books {"title":"Momo","author":"Michael Ende"}', ok: (d, l, o) => o.code === 201, why: "201: created. The server chose the id and tells you where the new book is." },
    { q: "Send exactly the same again. (The arrow key up brings it back.)", a: d => `POST /books ${JSON.stringify((({ id, ...b }) => b)(d.books.at(-1)))}`, ok: (d, l, o) => o.code === 201 && d.books.filter(b => b.title === o.body.title).length > 1, why: "Now you have it twice. That's why POST is dangerous when a request is repeated, for example by a phone with a bad connection." },
    { q: "Send a book without a title.", a: 'POST /books {"author":"Nobody"}', ok: (d, l, o) => o.code === 400, why: "400: what you sent is wrong. A good answer says what." },
    { q: "Give book 1 a price, and leave the rest as it is.", a: 'PATCH /books/1 {"price":12}', ok: (d, l, o) => o.code === 200 && is(l, /^patch/i) && "price" in o.body && "title" in o.body, why: "PATCH changes a part. PUT would replace the whole book, and the author would be gone." },
    { q: "Delete book 2. Then try it once more.", a: "DELETE /books/2", ok: (d, l, o) => is(l, /^delete \/books\/2$/i) && o.code === 404, why: "First 204: done, nothing to say. Then 404. Deleting twice does no harm, the book is just as gone." },
  ],
});

/* ---------- SQL ---------- */
const split = s => { const T = [], re = /\s*(?:'((?:[^']|'')*)'|(<=|>=|<>|!=|[=<>(),;*])|(-?\d+(?:\.\d+)?)|([A-Za-z_][\w]*(?:\.(?:[A-Za-z_]\w*|\*))?))/y; let at = 0; s = s.trimEnd(); while (at < s.length) { re.lastIndex = at; const m = re.exec(s); if (!m) throw new Error(`ERROR: syntax error at or near "${s.slice(at).trim().split(/\s/)[0]}"`); at = re.lastIndex; T.push(m[1] !== undefined ? { s: m[1].replaceAll("''", "'") } : m[2] ? { o: m[2] } : m[3] ? { n: +m[3] } : { w: m[4] }); } return T; };
const KEY = /^(where|order|group|limit|join|left|inner|on|and|or|as|set|values|having|asc|desc|by|from|is|not|null|like|in)$/i;
function table(rows, cols) {
  const show = v => (v === null || v === undefined ? "" : String(v)), W = cols.map((c, i) => Math.max(c.length, ...rows.map(r => show(r[i]).length), 1)), line = r => r.map((v, i) => (typeof v === "number" ? show(v).padStart(W[i]) : show(v).padEnd(W[i]))).join(" | ").trimEnd();
  return `${line(cols)}\n${W.map(w => "-".repeat(w)).join("-+-")}\n${rows.map(line).join("\n")}${rows.length ? "\n" : ""}(${rows.length} row${rows.length === 1 ? "" : "s"})`;
}
export function query(db, text) {
  const T = split(text.replace(/;\s*$/, "")); let i = 0;
  const near = () => { const t = T[i]; return t ? t.w ?? t.o ?? t.n ?? `'${t.s}'` : "end of input"; }, fail = () => { throw new Error(`ERROR: syntax error at or near "${near()}"`); };
  const kw = (...k) => { if (k.every((x, n) => T[i + n]?.w?.toLowerCase() === x)) { i += k.length; return true; } return false; }, need = (...k) => kw(...k) || fail(), op = o => (T[i]?.o === o ? (i++, true) : false), must = o => op(o) || fail();
  const name = () => { const t = T[i]; if (!t?.w || KEY.test(t.w)) fail(); i++; return t.w.toLowerCase(); }, tab = n => db.t[n] || (() => { throw new Error(`ERROR: relation "${n}" does not exist`); })();
  const lit = () => { const t = T[i]; if (!t) fail(); if ("s" in t) { i++; return t.s; } if ("n" in t) { i++; return t.n; } if (kw("null")) return null; if (kw("true")) return true; if (kw("false")) return false; fail(); };
  let from = [];                                                        // [short name, table name], in the order they were joined
  const col = c => { const [a, b] = c.split("."), F = from.filter(([s, t]) => (b ? s === a : true) && tab(t).cols.includes(b || a)); if (b && !from.some(f => f[0] === a)) throw new Error(`ERROR: missing FROM-clause entry for table "${a}"`); if (!F.length) throw new Error(`ERROR: column "${c}" does not exist`); if (F.length > 1) throw new Error(`ERROR: column reference "${c}" is ambiguous`); return r => r[F[0][0]]?.[b || a] ?? null; };
  const val = () => (T[i]?.w && !/^(null|true|false)$/i.test(T[i].w) ? col(name()) : (v => () => v)(lit()));
  const cmp = () => {
    if (op("(")) { const x = or(); must(")"); return x; } const a = val();
    if (kw("is")) { const no = kw("not"); need("null"); return r => (a(r) === null) !== no; }
    const no = kw("not"); if (kw("like")) { const p = new RegExp(`^${String(lit()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("%", ".*").replaceAll("_", ".")}$`, "s"); return r => a(r) !== null && p.test(a(r)) !== no; }
    if (kw("in")) { must("("); const L = [lit()]; while (op(",")) L.push(lit()); must(")"); return r => a(r) !== null && L.includes(a(r)) !== no; } if (no) fail();
    const o = T[i]?.o; if (!["=", "<>", "!=", "<", ">", "<=", ">="].includes(o)) fail(); i++; const b = val();
    return r => { const x = a(r), y = b(r); if (x === null || y === null) return false; return o === "=" ? x === y : o === "<>" || o === "!=" ? x !== y : o === "<" ? x < y : o === ">" ? x > y : o === "<=" ? x <= y : x >= y; };
  };
  const and = () => { let a = cmp(); while (kw("and")) { const x = a, b = cmp(); a = r => x(r) && b(r); } return a; }, or = () => { let a = and(); while (kw("or")) { const x = a, b = and(); a = r => x(r) || b(r); } return a; }, end = () => { if (i < T.length) fail(); };
  const as = () => (kw("as") ? name() : T[i]?.w && !KEY.test(T[i].w) ? name() : "");
  const wrap = n => tab(n).rows.map(r => ({ [n]: r })), done = (say, kind, extra) => ({ text: say, kind, ...extra });
  const check = (n, row, self) => { const t = tab(n); if (row[t.key] === null || row[t.key] === undefined) throw new Error(`ERROR: null value in column "${t.key}" violates not-null constraint`); if (t.rows.some(r => r !== self && r[t.key] === row[t.key])) throw new Error(`ERROR: duplicate key value violates unique constraint "${n}_pkey"\nDETAIL: Key (${t.key})=(${row[t.key]}) already exists.`); for (const [c, to] of Object.entries(t.ref || {})) if (row[c] !== null && !tab(to).rows.some(r => r.id === row[c])) throw new Error(`ERROR: insert or update on table "${n}" violates foreign key constraint\nDETAIL: Key (${c})=(${row[c]}) is not present in table "${to}".`); };

  if (kw("begin")) { end(); if (db.old) return done("WARNING: there is already a transaction in progress", "begin"); db.old = JSON.stringify(db.t); db.n = 0; return done("BEGIN", "begin"); }
  if (kw("commit")) { end(); if (!db.old) return done("WARNING: there is no transaction in progress", "none"); db.old = null; return done("COMMIT", "commit"); }
  if (kw("rollback")) { end(); if (!db.old) return done("WARNING: there is no transaction in progress", "none"); const n = db.n; db.t = JSON.parse(db.old); db.old = null; return done("ROLLBACK", "rollback", { n }); }
  if (kw("insert")) {
    need("into"); const n = name(), t = tab(n); let C = t.cols; if (op("(")) { C = [name()]; while (op(",")) C.push(name()); must(")"); C.forEach(c => { if (!t.cols.includes(c)) throw new Error(`ERROR: column "${c}" of relation "${n}" does not exist`); }); } need("values"); const add = [];
    do { must("("); const L = [lit()]; while (op(",")) L.push(lit()); must(")"); if (L.length !== C.length) throw new Error(`ERROR: INSERT has ${L.length > C.length ? "more expressions than target columns" : "more target columns than expressions"}`); const r = Object.fromEntries(t.cols.map(c => [c, null])); C.forEach((c, k) => (r[c] = L[k])); add.push(r); } while (op(",")); end();
    const was = [...t.rows]; try { add.forEach(r => { r[t.key] ??= Math.max(0, ...t.rows.map(x => x[t.key])) + 1; check(n, r); t.rows.push(r); }); } catch (e) { t.rows = was; throw e; } db.n += add.length; return done(`INSERT 0 ${add.length}`, "insert", { n: add.length, table: n });
  }
  if (kw("update")) { const n = name(), t = tab(n); from = [[n, n]]; need("set"); const S = []; do { const c = name(); if (!t.cols.includes(c)) throw new Error(`ERROR: column "${c}" of relation "${n}" does not exist`); must("="); S.push([c, val()]); } while (op(",")); const w = kw("where") ? or() : null; end(); const L = wrap(n).filter(w || (() => true)); L.forEach(x => { const r = { ...x[n], ...Object.fromEntries(S.map(([c, f]) => [c, f(x)])) }; check(n, r, x[n]); Object.assign(x[n], r); }); db.n += L.length; return done(`UPDATE ${L.length}`, "update", { n: L.length, all: !w }); }
  if (kw("delete")) { need("from"); const n = name(), t = tab(n); from = [[n, n]]; const w = kw("where") ? or() : null; end(); const L = wrap(n).filter(w || (() => true)).map(x => x[n]); for (const [m, o] of Object.entries(db.t)) for (const [c, to] of Object.entries(o.ref || {})) if (to === n) { const bad = L.find(r => o.rows.some(x => x[c] === r.id)); if (bad) throw new Error(`ERROR: update or delete on table "${n}" violates foreign key constraint on table "${m}"\nDETAIL: Key (id)=(${bad.id}) is still referenced from table "${m}".`); } t.rows = t.rows.filter(r => !L.includes(r)); db.n += L.length; return done(`DELETE ${L.length}`, "delete", { n: L.length }); }
  if (!kw("select")) throw new Error(`ERROR: syntax error at or near "${near()}"\nTry SELECT, INSERT, UPDATE, DELETE, BEGIN, COMMIT or ROLLBACK.`);

  const start = i; let depth = 0; while (i < T.length && !(depth === 0 && T[i].w?.toLowerCase() === "from")) { if (T[i].o === "(") depth++; if (T[i].o === ")") depth--; i++; } if (i === T.length) throw new Error("ERROR: FROM is missing. Which table do you mean?"); i++;
  const add = () => { const n = name(); tab(n); const s = as() || n; if (from.some(f => f[0] === s)) throw new Error(`ERROR: table name "${s}" specified more than once`); from.push([s, n]); return [s, n]; };
  const [s0, n0] = add(); let R = tab(n0).rows.map(r => ({ [s0]: r })), joins = 0;
  for (;;) { const left = kw("left", "join") || (kw("left") && fail()); if (!left && !kw("join") && !kw("inner", "join")) break; const [s, n] = add(); need("on"); const f = or(); joins++; R = R.flatMap(r => { const L = tab(n).rows.map(x => ({ ...r, [s]: x })).filter(f); return L.length || !left ? L : [{ ...r, [s]: null }]; }); }
  if (kw("where")) R = R.filter(or()); let group = null; if (kw("group", "by")) { group = [name()]; while (op(",")) group.push(name()); }
  const rest = i; i = start; const out = [], agg = /^(count|sum|avg|min|max)$/i;
  const item = () => { const w = T[i]?.w; if (w && agg.test(w) && T[i + 1]?.o === "(") { i += 2; const k = w.toLowerCase(), f = op("*") ? null : col(name()); must(")"); return { name: k, agg: L => { const V = f ? L.map(f).filter(v => v !== null) : L; if (k === "count") return V.length; if (!V.length) return null; const S = () => V.reduce((a, b) => a + b, 0); return k === "sum" ? S() : k === "avg" ? +(S() / V.length).toFixed(2) : V.reduce((a, b) => (k === "min" ? a < b : a > b) ? a : b); } }; } const n = name(); return { name: n.split(".").pop(), key: n, f: col(n) }; };
  do { if (op("*")) from.forEach(([s, n]) => tab(n).cols.forEach(c => out.push({ name: c, key: `${s}.${c}`, f: r => r[s]?.[c] ?? null }))); else if (/\.\*$/.test(T[i]?.w || "")) { const s = T[i++].w.slice(0, -2).toLowerCase(), F = from.find(f => f[0] === s) || fail(); tab(F[1]).cols.forEach(c => out.push({ name: c, key: `${s}.${c}`, f: r => r[s]?.[c] ?? null })); } else { const x = item(), n = as(); if (n) x.name = n; out.push(x); } } while (op(",")); if (T[i]?.w?.toLowerCase() !== "from") fail(); i = rest;
  const has = out.some(x => x.agg); if (has || group) { const bad = out.find(x => !x.agg && !(group || []).some(g => g.split(".").pop() === x.name || g === x.key || g.split(".").pop() === x.key.split(".").pop())); if (bad) throw new Error(`ERROR: column "${bad.key}" must appear in the GROUP BY clause or be used in an aggregate function`); }
  let G; if (has || group) { const f = (group || []).map(col), M = new Map(); if (!group) M.set("", R); else R.forEach(r => { const k = JSON.stringify(f.map(x => x(r))); M.set(k, [...(M.get(k) || []), r]); }); G = [...M.values()].map(L => ({ row: L[0] || {}, v: out.map(x => (x.agg ? x.agg(L) : x.f(L[0]))) })); } else G = R.map(r => ({ row: r, v: out.map(x => x.f(r)) }));
  if (kw("order", "by")) { const O = []; do { const w = T[i]?.w?.toLowerCase(), k = out.findIndex(x => x.name === w || x.key === w); let f; if (w && agg.test(w) && T[i + 1]?.o === "(") { const x = item(), n = out.findIndex(o => o.agg && o.name === x.name); f = g => (n >= 0 ? g.v[n] : null); } else if (k >= 0) { i++; f = g => g.v[k]; } else { const c = col(name()); f = g => c(g.row); } O.push([f, kw("desc") ? -1 : (kw("asc"), 1)]); } while (op(",")); G.sort((a, b) => { for (const [f, d] of O) { const x = f(a), y = f(b); if (x !== y) return x === null ? d : y === null ? -d : x < y ? -d : d; } return 0; }); }
  if (kw("limit")) { const n = lit(); G = G.slice(0, n); } end(); return done(table(G.map(g => g.v), out.map(x => x.name)), "select", { rows: G.map(g => g.v), cols: out.map(x => x.name), joins, group: !!group });
}
const same = (a, b) => JSON.stringify([...a].map(r => JSON.stringify(r)).sort()) === JSON.stringify([...b].map(r => JSON.stringify(r)).sort());
export const makeShop = () => ({ old: null, n: 0, t: {
  customers: { cols: ["id", "name", "city"], key: "id", rows: [{ id: 1, name: "Ana", city: "Berlin" }, { id: 2, name: "Ben", city: "Madrid" }, { id: 3, name: "Cleo", city: "Berlin" }] },
  orders: { cols: ["id", "customer_id", "item", "price"], key: "id", ref: { customer_id: "customers" }, rows: [{ id: 1, customer_id: 1, item: "Lamp", price: 40 }, { id: 2, customer_id: 1, item: "Desk", price: 220 }, { id: 3, customer_id: 2, item: "Chair", price: 90 }] },
} });
const picked = (o, rows) => o.kind === "select" && same(o.rows, rows);
export const sql = el => terminal(el, {
  id: "sql", prompt: "sql>", hello: "Two tables: customers (id, name, city) and orders (id, customer_id, item, price). Capital letters are only a habit.", run: (db, l) => query(db, l), make: makeShop,
  tasks: [
    { q: "Show the whole table <code>customers</code>.", a: "SELECT * FROM customers", ok: (d, l, o) => o.kind === "select" && o.cols.length === 3 && o.rows.length === d.t.customers.rows.length && !/orders/i.test(l), why: "The star means all columns." },
    { q: "Only the names of the customers in Berlin.", a: "SELECT name FROM customers WHERE city = 'Berlin'", ok: (d, l, o) => picked(o, d.t.customers.rows.filter(c => c.city === "Berlin").map(c => [c.name])), why: "WHERE picks rows, the list after SELECT picks columns. Texts stand in single quotes." },
    { q: "Item and price of the two most expensive orders.", a: "SELECT item, price FROM orders ORDER BY price DESC LIMIT 2", ok: (d, l, o) => o.kind === "select" && JSON.stringify(o.rows) === JSON.stringify([...d.t.orders.rows].sort((a, b) => b.price - a.price).slice(0, 2).map(r => [r.item, r.price])), why: "Sort, turn around, cut off. Every “top 10” starts like this." },
    { q: "Each order with the name of its customer: <code>name</code> and <code>item</code>.", a: "SELECT name, item FROM orders JOIN customers ON orders.customer_id = customers.id", ok: (d, l, o) => o.joins === 1 && picked(o, d.t.orders.rows.map(r => [d.t.customers.rows.find(c => c.id === r.customer_id).name, r.item])), why: "The JOIN puts rows together that belong together. ON says how you know." },
    { q: "How much did each customer spend? Show <code>customer_id</code> and the sum.", a: "SELECT customer_id, SUM(price) FROM orders GROUP BY customer_id", ok: (d, l, o) => o.group && picked(o, [...new Set(d.t.orders.rows.map(r => r.customer_id))].map(c => [c, d.t.orders.rows.filter(r => r.customer_id === c).reduce((n, r) => n + r.price, 0)])), why: "GROUP BY makes one row out of each group. Besides SUM there are COUNT, AVG, MIN and MAX." },
    { q: "Add an order for Cleo (customer 3).", a: "INSERT INTO orders (customer_id, item, price) VALUES (3, 'Shelf', 75)", ok: (d, l, o) => o.kind === "insert" && o.table === "orders" && d.t.orders.rows.at(-1).customer_id === 3, why: "The database chose the id by itself." },
    { q: "Try to add an order for customer 99.", a: "INSERT INTO orders (customer_id, item, price) VALUES (99, 'Ghost', 1)", ok: (d, l, o, bad) => bad && /foreign key/.test(o), why: "There is no customer 99. The foreign key keeps nonsense out, even if your program has a bug." },
    { q: "Write <code>BEGIN</code>, then <code>UPDATE orders SET price = 0</code>, look at the table, and take it all back with <code>ROLLBACK</code>.", a: d => (!d.old ? "BEGIN" : d.n ? "ROLLBACK" : "UPDATE orders SET price = 0"), ok: (d, l, o) => o.kind === "rollback" && o.n > 0, why: "That's a transaction. Until COMMIT nothing is final. And you've seen what an UPDATE without WHERE does: it changes every row." },
  ],
});
