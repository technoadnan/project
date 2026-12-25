/* The terminal: a handful of commands that people reach for when they check
 * code by hand. Python and curl run in the worker. */
import { unified } from "./diff.js";

export function tokenize(line) {
  const out = [];
  let cur = null, quote = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === '"' && '"\\$`'.includes(line[i + 1] || "")) cur += line[++i];
      else cur += c;
    } else if (c === "'" || c === '"') { quote = c; cur = cur || ""; }
    else if (c === "\\" && i + 1 < line.length) cur = (cur || "") + line[++i];
    else if (/\s/.test(c)) { if (cur !== null) out.push(cur); cur = null; }
    else cur = (cur || "") + c;
  }
  if (quote) return null;
  if (cur !== null) out.push(cur);
  return out;
}

/* Resolves to {out, code, clear?, tests?, event?, waiting?}. A script that is
 * `waiting` wants to read a line: call again with that line added to `typed`,
 * and with the same seed and files, so that it takes the same way again. */
export async function run(line, { session, python, files = session.files(), typed = [], seed = null }) {
  const args = tokenize(line.trim());
  if (!args) return { out: "bash: unexpected end of line while looking for a matching quote\n", code: 2 };
  if (!args.length) return { out: "", code: 0 };
  const { slug } = session.project, { kind } = session;
  const job = { files, slug, python, typed, seed };
  const missing = (cmd, path) => ({ out: `${cmd}: ${path}: No such file or directory\n`, code: 1 });
  const find = (path) => path.replace(/^\.\//, "").replace(/^\/workspace\/[^/]+\//, "");
  const [cmd, ...rest] = args;
  switch (cmd) {
    case "help": return { out: `${kind.help}\nls, cat FILE, grep TEXT [FILE], git status, git diff [FILE], clear\n`, code: 0 };
    case "clear": return { out: "", code: 0, clear: true };
    case "pwd": return { out: `/workspace/${slug}\n`, code: 0 };
    case "echo": return { out: rest.join(" ") + "\n", code: 0 };
    case "ls": {
      const dir = rest.filter((a) => !a.startsWith("-")).map(find)[0];
      const names = new Set();
      for (const p of Object.keys(files)) {
        if (dir && dir !== ".") { if (p.startsWith(dir.replace(/\/$/, "") + "/")) names.add(p.slice(dir.replace(/\/$/, "").length + 1).split("/")[0]); }
        else names.add(p.includes("/") ? p.split("/")[0] + "/" : p);
      }
      if (!names.size) return dir && files[dir] !== undefined ? { out: dir + "\n", code: 0 } : missing("ls", dir);
      return { out: [...names].sort((a, b) => a.localeCompare(b)).join("  ") + "\n", code: 0 };
    }
    case "cat": case "head": case "tail": case "less": {
      const paths = rest.filter((a) => !a.startsWith("-")).map(find);
      if (!paths.length) return { out: `${cmd}: missing file name\n`, code: 1 };
      const bad = paths.find((p) => files[p] === undefined);
      if (bad) return missing(cmd, bad);
      let text = paths.map((p) => files[p]).join("");
      if (cmd === "head") text = text.split("\n").slice(0, 10).join("\n") + "\n";
      if (cmd === "tail") text = text.trimEnd().split("\n").slice(-10).join("\n") + "\n";
      return { out: text, code: 0 };
    }
    case "grep": {
      const [text, ...where] = rest.filter((a) => !a.startsWith("-"));
      if (!text) return { out: "usage: grep TEXT [FILE]\n", code: 2 };
      let re;
      try { re = new RegExp(text, rest.includes("-i") ? "i" : ""); } catch (_) { return { out: `grep: invalid pattern: ${text}\n`, code: 2 }; }
      const paths = where.length ? where.map(find).filter((p) => files[p] !== undefined) : Object.keys(files);
      const hits = paths.flatMap((p) => files[p].split("\n").map((l, i) => (re.test(l) ? `${p}:${i + 1}:${l}` : null)).filter(Boolean));
      return { out: hits.length ? hits.join("\n") + "\n" : "", code: hits.length ? 0 : 1 };
    }
    case "git": {
      if (rest[0] === "status") {
        const changed = session.changed();
        return { out: changed.length ? changed.map((p) => ` ${session.isNew(p) ? "?" : "M"} ${p}`).join("\n") + "\n" : "nothing to commit, working tree clean\n", code: 0 };
      }
      if (rest[0] === "diff") {
        const only = rest[1] && find(rest[1]);
        return { out: session.changed().filter((p) => !only || p === only).map((p) => unified(p, session.starter[p] || "", files[p])).join(""), code: 0 };
      }
      return { out: "git: only `git status` and `git diff` work here\n", code: 1 };
    }
    case "pytest": case "unittest": return pythonRun(["-m", cmd, ...rest], job, line);
    case "python": case "python3": case "py": return pythonRun(rest, job, line);
    case "curl": return curl(rest, job);
    case "pip": case "pip3": return { out: "Nothing to install: this code only needs the standard library.\n", code: 0 };
    case "bash": case "sh":
      return /run_tests/.test(rest.join(" ")) ? pythonRun(["-m", kind.style], job, line) : { out: `${cmd}: scripts aren't available here\n`, code: 1 };
    default: return { out: `bash: ${cmd}: command not found. Type help for what works here.\n`, code: 127 };
  }
}

async function pythonRun(argv, { files, slug, python, typed, seed }, line) {
  const res = await python.call("run_script", { slug, files, argv, typed, seed });
  if (res.timeout) return { out: "Stopped after 15 seconds. Is there a loop that never ends?\n", code: 124, event: { k: "script", cmd: line, code: 124 } };
  if (res.error) return { out: res.error + "\n", code: 1 };
  const { output, code, tests, waiting } = res.value;
  if (waiting) return { out: output, code, waiting };
  return { out: output, code, tests, event: tests ? null : { k: "script", cmd: line, code } };
}

async function curl(rest, { files, slug, python }) {
  let method = null, url = null, body = "", show = false;
  const headers = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === "-X" || a === "--request") method = rest[++i];
    else if (a === "-H" || a === "--header") {
      const [k, ...v] = (rest[++i] || "").split(":");
      headers[k.trim()] = v.join(":").trim();
    } else if (a === "-d" || a === "--data" || a === "--data-raw" || a === "--json") {
      body = rest[++i] || "";
      method = method || "POST";
    } else if (a === "-i" || a === "--include") show = true;
    else if (/^-X\w+/.test(a)) method = a.slice(2);
    else if (!a.startsWith("-")) url = a;
  }
  if (!url) return { out: "curl: no URL given. Example: curl localhost:8000/\n", code: 2 };
  if (files["server.py"] === undefined) return { out: "curl: there is no server here\n", code: 7 };
  const path = url.replace(/^https?:\/\//, "").replace(/^(localhost|127\.0\.0\.1)(:\d+)?/, "") || "/";
  if (!path.startsWith("/")) return { out: `curl: (6) Could not resolve host: ${path.split("/")[0]}. Only localhost is reachable here.\n`, code: 6 };
  const res = await python.call("http", { slug, files, method: method || "GET", url: path, headers, body });
  if (res.timeout) return { out: "curl: (28) Operation timed out\n", code: 28 };
  if (res.error) return { out: res.error + "\n", code: 1 };
  const v = res.value;
  if (v.code) return { out: v.output, code: v.code };
  const head = show ? `HTTP/1.1 ${v.status}\n${Object.entries(v.headers).map(([k, x]) => `${k}: ${x}`).join("\n")}\n\n` : `HTTP ${v.status}\n`;
  return { out: v.output + head + (v.body ? v.body + "\n" : ""), code: 0, event: { k: "curl", cmd: `${method || "GET"} ${path}`, status: v.status } };
}
