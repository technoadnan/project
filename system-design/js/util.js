export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const many = (n, one, more = one + "s") => `${n} ${n === 1 ? one : more}`;
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** An element from HTML text. */
export function make(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }

const ICON = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  go: '<path d="M7 17 17 7M8 7h9v9"/>', next: '<path d="m9 5 7 7-7 7"/>', back: '<path d="m15 5-7 7 7 7"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', pause: '<path d="M9 5v14M15 5v14"/>', play: '<path d="M8 5v14l11-7Z"/>', ask: '<path d="M4 5h16v11H9l-5 4Z"/>', out: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  book: '<path d="M12 6.5C9.8 5.1 7 4.5 3.5 4.5V18c3.5 0 6.3.6 8.5 2 2.2-1.4 5-2 8.5-2V4.5c-3.5 0-6.3.6-8.5 2Z"/><path d="M12 6.5V20"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  panel: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M10 5v14"/>', reset: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5"/>', upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>', board: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21l4-4 4 4"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
export const icon = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

/* ---------- days, always in local time ---------- */
export const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return day(new Date(y, m - 1, d + n)); };
export const daysTo = s => { const [y, m, d] = s.split("-").map(Number), t = new Date(); return Math.round((new Date(y, m - 1, d) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); };
export const nice = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }); };
export const when = s => { const n = daysTo(s); return n < -1 ? `${-n} days ago` : n === -1 ? "yesterday" : n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`; };
export const clock = s => { const a = Math.floor(Math.abs(s)); return `${s < 0 ? "+" : ""}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`; };

let bar = 0;
export function toast(text) {
  const t = $("#toast"); t.textContent = text; t.hidden = false; clearTimeout(bar); bar = setTimeout(() => (t.hidden = true), 3600);
}
export async function copy(text, done = "Copied") { try { await navigator.clipboard.writeText(text); toast(done); } catch { toast("The browser didn't allow copying"); } }

/** A question before something is thrown away. */
export function sure(title, text, yes) {
  return new Promise(ok => {
    const d = make(`<dialog class="ask"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row end"><button class="btn" value="">Cancel</button><button class="btn main" value="y">${esc(yes)}</button></div></dialog>`);
    document.body.append(d); d.showModal(); d.onclick = e => { const b = e.target.closest("button"); if (b || e.target === d) d.close(b?.value || ""); };
    d.onclose = () => { ok(d.returnValue === "y"); d.remove(); };
  });
}
