/* Loads a lab when it's needed and puts it on the page. */
const FILES = {
  sort: ["drills", "sort"], estimate: ["drills", "estimate"], pages: ["db", "pages"], parent: ["db", "parent"], index: ["db", "index"], shards: ["db", "shards"],
  redis: ["console", "redis"], mongo: ["console", "mongo"], race: ["race", "race"], queue: ["time", "queue"], bucket: ["time", "bucket"], lease: ["time", "lease"], match: ["time", "match"],
  window: ["cases", "windowLab"], scans: ["cases", "scans"], order: ["cases", "order"], ot: ["cases", "ot"],
  stages: ["stages", "stages"], dial: ["dial", "dial"], http: ["first", "http"], sql: ["first", "sql"],
};
/** The answer stops the lab. */
export function lab(el, spec) {
  let off = null, gone = false; const [file, fn] = FILES[spec.k];
  import(`./${file}.js`).then(m => { if (!gone) off = m[fn](el, spec); }).catch(e => { console.error(e); el.innerHTML = "<p>This exercise couldn't be loaded. Reload the page to try again.</p>"; });
  return () => { gone = true; off?.(); };
}
