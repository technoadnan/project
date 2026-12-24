/* Light and dark. Follows claude.ai (data-theme on the root) or the system, unless the header button chose one. */
const root = document.documentElement, sys = matchMedia("(prefers-color-scheme: dark)"), KEY = "pattern-map:mode", subs = new Set(), seen = new Map();
const host = () => root.dataset.theme || (sys.matches ? "dark" : "light");
export const mode = () => root.dataset.mode || host();
export const onTheme = f => (subs.add(f), () => subs.delete(f));

export function flip() {
  const next = mode() === "dark" ? "light" : "dark";
  if (next === host()) delete root.dataset.mode; else root.dataset.mode = next;          // same as claude.ai again: follow it again
  try { root.dataset.mode ? localStorage.setItem(KEY, next) : localStorage.removeItem(KEY); } catch { /* private mode */ }
}

/** The colour a CSS variable has right now, for the canvas. */
const probe = document.createElement("i"); probe.hidden = true; document.body.append(probe);
export function ink(name) {
  if (!seen.has(name)) { probe.style.color = `var(${name})`; seen.set(name, getComputedStyle(probe).color); }
  return seen.get(name);
}
const changed = () => { seen.clear(); subs.forEach(f => f()); };
new MutationObserver(changed).observe(root, { attributes: true, attributeFilter: ["data-theme", "data-mode"] });
sys.addEventListener("change", changed);
