/* Renders the template trees made by tools/projectkit.py. The same rules
 * apply here and there; tools/check_studio.mjs compares the two. */
const OFF = "off";

const dedent4 = (text) => text.split("\n").map((l) => (l.startsWith("    ") ? l.slice(4) : l)).join("\n");

function walk(nodes, units, flags, out) {
  for (const node of nodes) {
    if (typeof node === "string") { out.push(node); continue; }
    if (node.k === "if") {
      const state = flags[node.f] || OFF;
      const part = state === "on" ? node.on : state === "bait" && node.bait ? node.bait : node.off || [];
      walk(part, units, flags, out);
    } else if (node.k === "wrap") {
      const body = walk(node.body, units, flags, []);
      if (flags[node.f] === "on") out.push(node.head, ...body);
      else out.push(...body.map(dedent4));
    } else if (node.k === "todo") {
      if (units.has(node.u)) walk(node.body, units, flags, out);
      else out.push(node.i + "raise NotImplementedError");
    } else if (node.k === "hide") {
      if (node.u.some((u) => units.has(u))) walk(node.body, units, flags, out);
    }
  }
  return out;
}

export function render(nodes, units, flags) {
  return walk(nodes, new Set(units), flags, []).join("\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .replace(/\n{3,}(?=[ \t])/g, "\n\n")
    .replace(/(:\n)\n+(?=[ \t])/g, "$1")
    .replace(/^\n+|\n+$/g, "") + "\n";
}

/* Which units and flags appear in a template tree. */
export function mentions(nodes) {
  const units = new Set(), flags = new Set();
  const visit = (items) => {
    for (const n of items || []) {
      if (typeof n === "string") continue;
      if (n.k === "todo") units.add(n.u);
      else if (n.k === "hide") n.u.forEach((u) => units.add(u));
      else flags.add(n.f);
      ["on", "bait", "off", "body"].forEach((key) => visit(n[key]));
    }
  };
  visit(nodes);
  return { units, flags };
}
