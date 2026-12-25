/* A small Markdown renderer for the spec files and the agent's replies:
 * headings, lists, tables, fenced code, quotes and inline styles. */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function inline(text) {
  const codes = [];
  let html = esc(text).replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, _t, code) => `\u0000${codes.push(code.trim()) - 1}\u0000`);
  html = html
    .replace(/\*\*((?:[^*]|\*(?!\*))+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+|#[^)\s]*)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}

export function markdown(text, highlight = esc) {
  const src = text.replace(/\r/g, "").split("\n");
  let i = 0;
  const isItem = (l) => /^\s*([-*]|\d+\.)\s+/.test(l);
  const isRow = (l) => /^\s*\|.*\|\s*$/.test(l);
  const starts = (l) => /^(#{1,6}\s|```|>|\s*\|.*\|\s*$)/.test(l) || isItem(l) || !l.trim();

  function list(indent) {
    const ordered = /^\s*\d+\./.test(src[i]);
    let html = "";
    while (i < src.length && isItem(src[i]) && src[i].search(/\S/) >= indent && /^\s*\d+\./.test(src[i]) === ordered) {
      const at = src[i].search(/\S/);
      let item = src[i].replace(/^\s*([-*]|\d+\.)\s+/, "");
      i++;
      let inner = "";
      while (i < src.length) {
        if (isItem(src[i])) {
          if (src[i].search(/\S/) <= at) break;
          inner += list(src[i].search(/\S/));
        } else if (src[i].trim() && src[i].search(/\S/) > at && !inner) item += " " + src[i++].trim();
        else if (!src[i].trim() && src[i + 1] && isItem(src[i + 1]) && src[i + 1].search(/\S/) >= indent) i++;
        else break;
      }
      html += `<li>${inline(item)}${inner}</li>`;
    }
    return ordered ? `<ol>${html}</ol>` : `<ul>${html}</ul>`;
  }

  let out = "";
  while (i < src.length) {
    const line = src[i];
    let m;
    if (!line.trim()) i++;
    else if ((m = line.match(/^```(\w*)/))) {
      const body = [];
      for (i++; i < src.length && !src[i].startsWith("```"); i++) body.push(src[i]);
      i++;
      const code = body.join("\n");
      out += `<pre class="md-code"><code>${/^(py|python)$/.test(m[1]) ? highlight(code) : esc(code)}</code></pre>`;
    } else if ((m = line.match(/^(#{1,6})\s+(.*)/))) {
      out += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`;
      i++;
    } else if (isRow(line)) {
      const rows = [];
      while (i < src.length && isRow(src[i])) {
        rows.push(src[i++].trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|")));
      }
      const hasHead = rows[1] && rows[1].every((c) => /^:?-+:?$/.test(c));
      const head = hasHead ? `<thead><tr>${rows[0].map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead>` : "";
      out += `<div class="md-table"><table>${head}<tbody>${rows.slice(hasHead ? 2 : 0)
        .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    } else if (/^>/.test(line)) {
      const body = [];
      while (i < src.length && /^>/.test(src[i])) body.push(src[i++].replace(/^>\s?/, ""));
      out += `<blockquote>${markdown(body.join("\n"), highlight)}</blockquote>`;
    } else if (isItem(line)) out += list(line.search(/\S/));
    else {
      const body = [line];
      for (i++; i < src.length && !starts(src[i]); i++) body.push(src[i]);
      out += `<p>${inline(body.join(" "))}</p>`;
    }
  }
  return out;
}
