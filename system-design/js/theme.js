/* Light or dark: what the system says, until you choose. */
const ears = new Set(), mq = matchMedia("(prefers-color-scheme: dark)"), root = document.documentElement;
export const mode = () => root.dataset.theme || (mq.matches ? "dark" : "light");
export const onTheme = f => { ears.add(f); return () => ears.delete(f); };
export function flip() { const t = mode() === "dark" ? "light" : "dark"; root.dataset.theme = t; try { localStorage.setItem("sd:theme", t); } catch { /* only for this visit */ } ears.forEach(f => f()); }
mq.addEventListener("change", () => ears.forEach(f => f()));
