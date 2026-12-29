export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Notes use `backticks` for code. Everything else is plain text. */
export const rich = s => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");

export const icon = {
  prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  start: '<path d="M17 5l-7 7 7 7M7 5v14"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', out: '<path d="M8 16L17 7M9 7h8v8"/>', back: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  map: '<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="9" r="2.5"/><circle cx="10" cy="18" r="2.5"/><path d="M8.4 7.4l7.2 1.2M7 9.3l2.2 6.3M16.3 10.9l-4.7 5.3"/>',
  list: '<path d="M5 7h14M5 12h14M5 17h9"/>', box: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.2l2.5 2.5 4.5-5"/>', term: '<path d="M5 7l5 5-5 5M12.5 17.5H19"/>', eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/>', shut: '<path d="M4 4l16 16M10 6.2A9 9 0 0 1 12 6c5.5 0 9 6 9 6a16 16 0 0 1-2.7 3.3M6.4 8A15.5 15.5 0 0 0 3 12s3.5 6 9 6a9 9 0 0 0 4.2-1M10.3 10.3a2.5 2.5 0 0 0 3.4 3.4"/>',
  home: '<path d="M4 11l8-7 8 7M6.5 9.5V20h11V9.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', fit: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
  file: '<path d="M7 3.5h7l4 4V20.5H7zM14 3.5v4h4"/>', folder: '<path d="M3.5 6.5h6l2 2.5h9v10h-17z"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>', star: '<path d="M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z"/>',
  side: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M9.5 5v14"/>', fold: '<path d="M7 4l5 5 5-5M7 20l5-5 5 5"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'
};
export const svg = (n, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon[n]}</svg>`;

/** How a value looks in Python. With the nodes of the run, a node inside it shows its value. */
export function show(v, nodes) {
  const s = x => show(x, nodes);
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "string") return v === "∞" || v === "-∞" ? v : `'${v}'`;
  if (Array.isArray(v)) return "[" + v.map(s).join(", ") + "]";
  if (typeof v !== "object") return String(v);
  if (v.$m) return "{" + v.$m.map(([k, x]) => s(k) + ": " + s(x)).join(", ") + "}";
  if (v.$s) return v.$s.length ? "{" + v.$s.map(s).join(", ") + "}" : "set()";
  if ("$n" in v) return nodes?.[v.$n] ? "node " + bare(nodes[v.$n][0]) : "node";
  return String(v);
}
export const bare = v => (typeof v === "string" ? v : show(v));

/** Local calendar days as YYYY-MM-DD. */
export const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const plusDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return day(new Date(y, m - 1, d + n)); };
export const nice = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en", { day: "numeric", month: "short" }); };
export const daysBetween = (a, b) => { const f = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((f(b) - f(a)) / 864e5); };

export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
