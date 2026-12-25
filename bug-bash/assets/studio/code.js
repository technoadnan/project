/* Finds and edits pieces of Python source by looking at its indentation. */

const indentOf = (line) => line.match(/^\s*/)[0].length;

/* {start, end, indent, text} of "func" or "Class.method" (0-based lines, end
 * exclusive). Decorators are included. */
export function findFunction(text, name) {
  const src = text.split("\n");
  const [cls, method] = name.includes(".") ? name.split(".") : [null, name];
  let from = 0, to = src.length, need = null;
  if (cls) {
    const at = src.findIndex((l) => new RegExp(`^class ${cls}\\b`).test(l));
    if (at < 0) return null;
    from = at + 1;
    to = blockEnd(src, at);
    need = "inside";
  }
  for (let i = from; i < to; i++) {
    if (new RegExp(`^\\s*(async )?def ${method}\\s*\\(`).test(src[i])) {
      if (!need && indentOf(src[i]) > 0 && !cls && !anyIndent(src, method, i)) continue;
      let start = i;
      while (start > from && src[start - 1].trim().startsWith("@")) start--;
      const end = blockEnd(src, i);
      return { start, end, def: i, indent: indentOf(src[i]), text: src.slice(start, end).join("\n") };
    }
  }
  return null;
}

/* A bare name may live in a class: accept it if it isn't defined at top level. */
function anyIndent(src, method, at) {
  return !src.some((l, i) => i !== at && new RegExp(`^def ${method}\\s*\\(`).test(l));
}

function blockEnd(src, at) {
  const depth = indentOf(src[at]);
  let end = at + 1, open = 0;
  // A signature can span lines; skip to the colon that ends it.
  for (let i = at; i < src.length; i++) {
    for (const c of src[i].replace(/#.*$/, "")) { if ("([{".includes(c)) open++; else if (")]}".includes(c)) open--; }
    end = i + 1;
    if (open <= 0) break;
  }
  let last = end;
  for (let i = end; i < src.length; i++) {
    if (!src[i].trim()) continue;
    if (indentOf(src[i]) <= depth) break;
    last = i + 1;
  }
  return last;
}

/* Every function and method: [{name, line, params}] with 1-based lines. */
export function outline(text) {
  const out = [];
  let cls = null;
  text.split("\n").forEach((line, i) => {
    let m;
    if ((m = line.match(/^class (\w+)/))) { cls = m[1]; out.push({ name: m[1], kind: "class", line: i + 1 }); }
    else if ((m = line.match(/^(\s*)(?:async )?def (\w+)\s*\(([^)]*)/))) {
      if (!m[1]) cls = null;
      if (m[1].length > 4) return;
      out.push({ name: m[1] && cls ? `${cls}.${m[2]}` : m[2], kind: "def", line: i + 1, params: m[3].trim() });
    } else if (/^\S/.test(line) && !/^[#@)]/.test(line)) cls = null;
  });
  return out;
}

export function replaceLines(text, start, end, body) {
  const src = text.split("\n");
  src.splice(start, end - start, ...body.split("\n"));
  return src.join("\n");
}

export function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

/* Inserts an import after the last top-level import (or the docstring). */
export function addImport(text, statement) {
  const src = text.split("\n");
  if (src.some((l) => l.trim() === statement.trim())) return null;
  let at = -1;
  src.forEach((l, i) => { if (/^(import|from)\s/.test(l)) at = i; });
  if (at < 0) {
    at = 0;
    if (/^("""|''')/.test(src[0])) {
      const quote = src[0].slice(0, 3);
      at = src[0].slice(3).includes(quote) ? 1 : src.findIndex((l, i) => i > 0 && l.includes(quote)) + 1;
    }
    src.splice(at, 0, ...(at ? ["", statement] : [statement, ""]));
  } else src.splice(at + 1, 0, statement);
  return src.join("\n");
}
