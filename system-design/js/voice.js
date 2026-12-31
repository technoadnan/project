/* Records what you say, in small pieces, so that a closed tab loses a few seconds at most. It also notices when you go quiet. */
import { file } from "./store.js";

export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
/** id: the try, part: how often recording was started in it. */
export async function record(id, part, { level, quiet }) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(t => MediaRecorder.isTypeSupported(t)) || "";
  const rec = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 32000 }); let n = 0, saves = Promise.resolve();
  rec.ondataavailable = e => { if (e.data.size) { const k = `voice:${id}:${part}:${String(n++).padStart(5, "0")}`; saves = saves.then(() => file.set(k, e.data)).catch(() => {}); } };
  rec.start(4000);
  const ctx = new AudioContext(), an = ctx.createAnalyser(), buf = new Float32Array(1024); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
  let last = Date.now(), floor = .01;
  const watch = setInterval(() => {
    if (rec.state !== "recording") { last = Date.now(); return; }
    an.getFloatTimeDomainData(buf); const v = Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length);
    floor = Math.min(.03, floor * .995 + v * .005); if (v > Math.max(.012, floor * 2)) last = Date.now();
    level(Math.min(1, v * 9)); quiet(Math.floor((Date.now() - last) / 1000));
  }, 150);
  return {
    pause: () => rec.state === "recording" && rec.pause(), resume: () => rec.state === "paused" && rec.resume(),
    stop: () => new Promise(ok => { clearInterval(watch); const end = async () => { stream.getTracks().forEach(t => t.stop()); ctx.close(); await saves; ok(); }; if (rec.state === "inactive") end(); else { rec.onstop = end; rec.stop(); } }),
  };
}
/** The pieces of one part as something that can be played. */
export async function sound(id, part) { const L = await file.all(`voice:${id}:${part}:`); return L.length ? new Blob(L, { type: L[0].type || "audio/webm" }) : null; }
