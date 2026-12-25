/* Talks to the Python worker, one call at a time. When a call runs too long or
 * crashes Python, a fresh worker starts in place of the old one. */
const CRASHED = "Python ran out of stack and had to start again. Is there a function that calls itself without an end, or data nested thousands of levels deep?";

export class Python {
  constructor(onStatus) {
    this.onStatus = onStatus;
    this.queue = Promise.resolve();
    this.seq = 0;
    this.waiting = null;
    this.start();
  }

  start() {
    this.onStatus("loading");
    this.ready = new Promise((resolve) => {
      this.worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
      this.worker.onerror = (e) => { this.onStatus("failed", e.message || "the worker could not start"); resolve(false); };
      this.worker.onmessage = ({ data }) => {
        if (data.type === "ready") { this.version = data.python; this.onStatus("ready", data.python); resolve(true); }
        else if (data.type === "fatal") { this.onStatus("failed", data.message); resolve(false); }
        else if (this.waiting && data.id === this.waiting.id) {
          const { done } = this.waiting;
          this.waiting = null;
          if (data.dead) this.restart();
          done(data.dead ? { error: CRASHED } : data);
        }
      };
    });
  }

  restart() {
    this.worker.terminate();
    this.start();
  }

  /* Resolves to {value}, {error} or {timeout: true}. */
  call(name, args, limit = 15000) {
    const run = async () => {
      if (!(await this.ready)) return { error: "Python did not load. Check your connection and reload the page." };
      return new Promise((resolve) => {
        const id = ++this.seq;
        const timer = setTimeout(() => {
          this.waiting = null;
          this.restart();
          resolve({ timeout: true });
        }, limit);
        this.waiting = { id, done: (data) => { clearTimeout(timer); resolve(data); } };
        this.worker.postMessage({ id, name, args });
      });
    };
    this.queue = this.queue.then(run, run);
    return this.queue;
  }
}
