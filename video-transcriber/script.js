// Speech recognition runs locally with Whisper via Transformers.js.
// The model is downloaded once from Hugging Face and cached by the browser.
// Loaded with a dynamic import() so the page also works when opened straight from disk.
const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3";

const SAMPLE_RATE = 16000; // Whisper expects 16 kHz mono audio

const $ = (id) => document.getElementById(id);
const dropzone = $("dropzone");
const fileInput = $("file-input");
const player = $("player");
const transcribeBtn = $("transcribe-btn");
const modelSelect = $("model");
const languageSelect = $("language");
const statusBox = $("status");
const statusText = $("status-text");
const progressBar = $("progress");
const output = $("output");
const segmentsList = $("segments");

let currentFile = null;
let segments = [];

// Whisper builds for each kind of hardware: WebGPU-tuned ones for the GPU, 8-bit ones for the CPU.
const MODELS = {
  tiny: { gpu: "onnx-community/whisper-tiny", cpu: "Xenova/whisper-tiny" },
  base: { gpu: "onnx-community/whisper-base", cpu: "Xenova/whisper-base" },
  small: { gpu: "onnx-community/whisper-small", cpu: "Xenova/whisper-small" },
};

// CPU threads: browsers only allow more than one when the page is cross-origin isolated
// (coi-sw.js sets that up when the page is served over http/https, e.g. GitHub Pages).
const CORES = navigator.hardwareConcurrency || 4;

// ---------- Turn on multi-core CPU (see coi-sw.js) ----------
if (
  !window.crossOriginIsolated &&
  window.isSecureContext &&
  "serviceWorker" in navigator &&
  !sessionStorage.getItem("coi-reloaded")
) {
  navigator.serviceWorker.register("coi-sw.js").then((reg) => {
    if (navigator.serviceWorker.controller) return;
    const sw = reg.installing || reg.waiting || reg.active;
    const reload = () => {
      sessionStorage.setItem("coi-reloaded", "1"); // reload once at most
      location.reload();
    };
    if (sw.state === "activated") reload();
    else sw.addEventListener("statechange", () => sw.state === "activated" && reload());
  }).catch((err) => console.warn("Multi-core CPU not available:", err));
}

// ---------- File input ----------
fileInput.addEventListener("change", () => {
  if (fileInput.files[0]) selectFile(fileInput.files[0]);
});

["dragenter", "dragover"].forEach((evt) =>
  dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropzone.classList.add("drag");
  })
);
["dragleave", "drop"].forEach((evt) =>
  dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropzone.classList.remove("drag");
  })
);
dropzone.addEventListener("drop", (e) => {
  const file = e.dataTransfer.files[0];
  if (file) selectFile(file);
});

function selectFile(file) {
  currentFile = file;
  if (player.src) URL.revokeObjectURL(player.src);
  player.src = URL.createObjectURL(file);
  player.hidden = false;
  dropzone.querySelector(".drop-title").textContent = file.name;
  transcribeBtn.disabled = false;
  output.hidden = true;
  statusBox.hidden = true;
}

// ---------- Transcription ----------
transcribeBtn.addEventListener("click", async () => {
  if (!currentFile) return;
  transcribeBtn.disabled = true;
  output.hidden = true;

  try {
    segments = [];
    setStatus("Extracting audio from the video…", null);
    const audio = await extractAudio(currentFile);
    const pieces = splitAudio(audio);
    const totalSec = audio.length / SAMPLE_RATE;

    const options = { return_timestamps: true, task: "transcribe" };
    if (languageSelect.value) options.language = languageSelect.value;

    setStatus("Loading the model (downloads only the first time)…", null);
    const results = await transcribeWithAllEngines(audio, pieces, options, modelSelect.value, (doneSec) => {
      const percent = Math.min(100, Math.round((doneSec / totalSec) * 100));
      setStatus(
        `Transcribing with ${engineSummary()}… ${percent}% (${formatTime(doneSec)} of ${formatTime(totalSec)})`,
        percent
      );
    });

    segments = buildSegments(pieces, results);
    renderSegments();
    statusBox.hidden = true;
  } catch (err) {
    console.error(err);
    setStatus("Something went wrong: " + (err.message || err), null, true);
  } finally {
    transcribeBtn.disabled = false;
  }
});

// Turn each piece's chunks (timed from the start of the piece) into lines timed from the start of the video.
function buildSegments(pieces, results) {
  const out = [];
  pieces.forEach((piece, i) => {
    if (!results[i]) return;
    const offset = piece.start / SAMPLE_RATE;
    const pieceEnd = piece.end / SAMPLE_RATE;
    for (const c of results[i]) {
      const text = c.text.trim();
      if (!text) continue;
      const start = offset + (c.timestamp[0] ?? 0);
      const end = c.timestamp[1] != null ? offset + c.timestamp[1] : pieceEnd;
      out.push({ start, end: Math.min(end, pieceEnd), text });
    }
  });
  return out;
}

// ---------- Engines: one Web Worker for the GPU, one for the CPU ----------
// Each worker runs its own copy of Whisper, so the GPU and CPU work on different pieces of the
// audio at the same time, and the page stays responsive. The worker code is created from this
// function (instead of a separate file) so the page still works when opened straight from disk.
function workerMain() {
  let transcriber = null;
  let queue = Promise.resolve(); // run one piece at a time

  self.onmessage = async ({ data }) => {
    if (data.type === "load") {
      try {
        const { pipeline, env } = await import(data.libUrl);
        env.backends.onnx.wasm.numThreads = data.threads;
        transcriber = await pipeline("automatic-speech-recognition", data.model, {
          device: data.device,
          dtype: data.dtype,
          progress_callback: (p) => {
            if (p.status === "progress" && p.total) {
              self.postMessage({ type: "progress", file: p.file, loaded: p.loaded, total: p.total });
            }
          },
        });
        self.postMessage({ type: "ready" });
      } catch (err) {
        self.postMessage({ type: "load-error", message: String((err && err.message) || err) });
      }
    } else if (data.type === "run") {
      queue = queue.then(async () => {
        try {
          const started = performance.now();
          const result = await transcriber(data.audio, data.options);
          const chunks = (result.chunks || [{ timestamp: [0, null], text: result.text }]).map((c) => ({
            timestamp: c.timestamp,
            text: c.text,
          }));
          self.postMessage({ type: "result", id: data.id, chunks, ms: performance.now() - started });
        } catch (err) {
          self.postMessage({ type: "run-error", id: data.id, message: String((err && err.message) || err) });
        }
      });
    }
  };
}

const WORKER_URL = URL.createObjectURL(
  new Blob([`(${workerMain.toString()})()`], { type: "text/javascript" })
);

class Engine {
  constructor(kind, model, threads) {
    this.kind = kind; // "gpu" or "cpu"
    this.model = model;
    this.threads = threads;
    this.alive = true;
    this.audioSec = 0; // audio transcribed so far…
    this.busySec = 0; // …and how long it took, to compare speeds
    this.pending = new Map();
    this.nextId = 0;
    this.worker = new Worker(WORKER_URL);
    this.worker.onmessage = ({ data }) => this.onMessage(data);
    this.worker.onerror = (e) => this.fail(new Error(e.message || "Worker crashed"));
  }

  get label() {
    return this.kind === "gpu" ? "GPU" : `CPU (${this.threads} thread${this.threads > 1 ? "s" : ""})`;
  }

  get speed() {
    return this.busySec ? this.audioSec / this.busySec : 0; // seconds of audio per second
  }

  load(onProgress) {
    this.onProgress = onProgress;
    this.ready = new Promise((resolve, reject) => (this.loading = { resolve, reject }));
    this.worker.postMessage({
      type: "load",
      libUrl: TRANSFORMERS_URL,
      model: this.kind === "gpu" ? MODELS[this.model].gpu : MODELS[this.model].cpu,
      device: this.kind === "gpu" ? "webgpu" : "wasm",
      dtype: this.kind === "gpu" ? { encoder_model: "fp32", decoder_model_merged: "q4" } : "q8",
      threads: this.threads,
    });
    return this.ready;
  }

  run(samples, options) {
    const id = this.nextId++;
    const copy = samples.slice(); // the copy is handed over to the worker
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, sec: samples.length / SAMPLE_RATE });
      this.worker.postMessage({ type: "run", id, audio: copy, options }, [copy.buffer]);
    });
  }

  onMessage(msg) {
    if (msg.type === "progress") this.onProgress?.(msg);
    else if (msg.type === "ready") this.loading.resolve(this);
    else if (msg.type === "load-error") this.fail(new Error(msg.message));
    else {
      const job = this.pending.get(msg.id);
      if (!job) return;
      this.pending.delete(msg.id);
      if (msg.type === "result") {
        this.audioSec += job.sec;
        this.busySec += msg.ms / 1000;
        job.resolve(msg.chunks);
      } else {
        job.reject(new Error(msg.message));
      }
    }
  }

  fail(err) {
    this.alive = false;
    this.loading?.reject(err);
    for (const job of this.pending.values()) job.reject(err);
    this.pending.clear();
    this.worker.terminate();
  }

  stop() {
    this.fail(new Error("stopped"));
  }
}

let engines = []; // kept between runs so the model only loads once
let cpuNotWorthIt = {}; // per model: the CPU was far slower than the GPU, so don't use it

function engineSummary() {
  const working = engines.filter((e) => e.alive && e.isReady);
  return working.length ? working.map((e) => e.label).join(" + ") : "…";
}

async function prepareEngines(size) {
  engines.filter((e) => e.model !== size).forEach((e) => e.alive && e.stop()); // free other models
  engines = engines.filter((e) => e.alive && e.model === size);
  if (engines.length) return engines.map((e) => e.ready);

  const adapter = navigator.gpu ? await navigator.gpu.requestAdapter().catch(() => null) : null;
  const cpuThreads = window.crossOriginIsolated ? Math.max(1, CORES - (adapter ? 2 : 1)) : 1;

  if (adapter) engines.push(new Engine("gpu", size, 1));
  if (!adapter || !cpuNotWorthIt[size]) engines.push(new Engine("cpu", size, cpuThreads));

  // Show the combined download progress of every engine.
  const files = {};
  return engines.map((engine) =>
    engine.load((p) => {
      if (engines.some((e) => e.isReady)) return; // already transcribing: don't cover the progress
      files[engine.kind + p.file] = p;
      const all = Object.values(files);
      const loaded = all.reduce((a, f) => a + f.loaded, 0);
      const total = all.reduce((a, f) => a + f.total, 0);
      const percent = Math.round((loaded / total) * 100);
      setStatus(
        `Downloading the model… ${percent}% (${(loaded / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB)`,
        percent
      );
    })
  );
}

// Hands pieces of audio to whichever engine is free. Engines join as soon as they've loaded.
function transcribeWithAllEngines(audio, pieces, options, size, onProgress) {
  return new Promise(async (resolve, reject) => {
    const results = new Array(pieces.length).fill(null);
    const queue = [];
    const working = new Map(); // engine -> piece it's working on
    let doneSec = 0;
    let finished = false;

    const pieceSec = (i) => (pieces[i].end - pieces[i].start) / SAMPLE_RATE;
    const samplesOf = (i) => audio.subarray(pieces[i].start, pieces[i].end);

    // Silent pieces are skipped: saves time, and Whisper tends to invent words for silence.
    pieces.forEach((_, i) => {
      if (isSilent(samplesOf(i))) {
        results[i] = [];
        doneSec += pieceSec(i);
      } else queue.push(i);
    });

    const complete = (i, chunks) => {
      if (results[i]) return; // another engine got there first
      results[i] = chunks;
      doneSec += pieceSec(i);
      onProgress(doneSec);
      segments = buildSegments(pieces, results); // show lines as they're ready
      renderSegments();
      if (results.every(Boolean)) {
        finished = true;
        resolve(results);
      }
    };

    let rescued = false;
    const checkStuck = () => {
      if (finished || engines.some((e) => e.alive) || loadingCount) return;
      if (!rescued && engines.some((e) => e.kind === "gpu") && cpuNotWorthIt[size]) {
        // The GPU failed after the CPU had been switched off as too slow: bring the CPU back.
        rescued = true;
        delete cpuNotWorthIt[size];
        const threads = window.crossOriginIsolated ? Math.max(1, CORES - 1) : 1;
        const cpu = new Engine("cpu", size, threads);
        engines.push(cpu);
        startEngine(cpu.load());
        return;
      }
      finished = true;
      reject(lastError || new Error("Couldn't load the model."));
    };

    let lastError = null;

    const next = (engine) => {
      if (finished || !engine.alive) return;
      let i = queue.shift();
      if (i === undefined) {
        // Nothing left to start. A GPU that's free helps with a piece the slower CPU is still
        // working on, so we're never left waiting for the CPU at the end.
        if (engine.kind !== "gpu") return;
        i = [...working.entries()].find(([other, j]) => other !== engine && !results[j])?.[1];
        if (i === undefined) return;
      }
      working.set(engine, i);

      engine.run(samplesOf(i), options).then(
        (chunks) => {
          working.delete(engine);
          complete(i, chunks);
          retireSlowCpu(engine);
          next(engine);
        },
        (err) => {
          working.delete(engine);
          if (engine.alive) engine.fail(err);
          lastError = err;
          console.warn(`${engine.label} stopped:`, err);
          if (!results[i] && ![...working.values()].includes(i)) queue.unshift(i);
          engines.filter((e) => e.alive && e.isReady && !working.has(e)).forEach(next);
          checkStuck();
        }
      );
    };

    // If the CPU is under 15% of the GPU's speed it isn't worth the memory and heat: stop it.
    const retireSlowCpu = (engine) => {
      const gpu = engines.find((e) => e.kind === "gpu" && e.alive && e.speed);
      const cpu = engines.find((e) => e.kind === "cpu" && e.alive && e.speed);
      if (gpu && cpu && cpu.speed < gpu.speed * 0.15 && !working.has(cpu)) {
        console.info(`CPU ${cpu.speed.toFixed(1)}× vs GPU ${gpu.speed.toFixed(1)}× real time: using the GPU only.`);
        cpuNotWorthIt[size] = true;
        cpu.stop();
      }
    };

    if (results.every(Boolean)) return resolve(results); // all silent

    let loadingCount = 0;
    let announced = false;
    const startEngine = (ready) => {
      loadingCount++;
      ready.then(
        (engine) => {
          loadingCount--;
          engine.isReady = true;
          if (!announced) {
            announced = true;
            onProgress(doneSec);
          }
          next(engine);
        },
        (err) => {
          loadingCount--;
          lastError = err;
          console.warn("An engine couldn't load:", err);
          checkStuck();
        }
      );
    };
    (await prepareEngines(size)).forEach(startEngine);
  });
}

function isSilent(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length) < 0.003; // very quiet throughout
}

// Decode the video's audio track and resample it to 16 kHz mono, which Whisper expects.
async function extractAudio(file) {
  const buffer = await file.arrayBuffer();
  const ctx = new AudioContext();
  let decoded;
  try {
    decoded = await ctx.decodeAudioData(buffer);
  } catch {
    throw new Error("Couldn't read the audio in this file. Does the video have sound, and is the format supported by your browser?");
  } finally {
    ctx.close();
  }

  const length = Math.ceil(decoded.duration * SAMPLE_RATE);
  const offline = new OfflineAudioContext(1, length, SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded; // multiple channels are mixed down to mono automatically
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}

// Split audio into pieces of up to ~28 s (Whisper's window is 30 s). Each cut is moved to
// the quietest moment near the target so words are less likely to be chopped in half.
function splitAudio(audio) {
  const target = 28 * SAMPLE_RATE;
  const search = 3 * SAMPLE_RATE; // look up to 3 s back for a quiet spot
  const win = 0.1 * SAMPLE_RATE;
  const pieces = [];
  let start = 0;

  while (audio.length - start > target) {
    let bestCut = start + target;
    let bestEnergy = Infinity;
    for (let pos = start + target - search; pos + win <= start + target; pos += win / 2) {
      let energy = 0;
      for (let i = pos; i < pos + win; i++) energy += audio[i] * audio[i];
      if (energy < bestEnergy) {
        bestEnergy = energy;
        bestCut = pos + win / 2;
      }
    }
    pieces.push({ start, end: bestCut });
    start = bestCut;
  }
  pieces.push({ start, end: audio.length });
  return pieces;
}

// ---------- Output ----------
function renderSegments() {
  segmentsList.innerHTML = "";
  segments.forEach((seg, i) => {
    const li = document.createElement("li");
    li.dataset.index = i;

    const time = document.createElement("button");
    time.className = "time";
    time.textContent = formatTime(seg.start);
    time.title = "Jump to this point in the video";
    time.addEventListener("click", () => {
      player.currentTime = seg.start;
      player.play();
    });

    const text = document.createElement("span");
    text.textContent = seg.text;

    li.append(time, text);
    segmentsList.append(li);
  });
  output.hidden = false;
}

// Highlight the line that is currently playing.
player.addEventListener("timeupdate", () => {
  const t = player.currentTime;
  segmentsList.querySelectorAll("li").forEach((li) => {
    const s = segments[li.dataset.index];
    li.classList.toggle("active", t >= s.start && t < s.end);
  });
});

const plainText = () => segments.map((s) => s.text).join(" ");

const toSrt = () =>
  segments
    .map((s, i) => `${i + 1}\n${formatTime(s.start, true)} --> ${formatTime(s.end, true)}\n${s.text}\n`)
    .join("\n");

$("copy-btn").addEventListener("click", async (e) => {
  await navigator.clipboard.writeText(plainText());
  e.target.textContent = "Copied!";
  setTimeout(() => (e.target.textContent = "Copy"), 1500);
});
$("txt-btn").addEventListener("click", () => download(plainText(), "txt"));
$("srt-btn").addEventListener("click", () => download(toSrt(), "srt"));

function download(content, ext) {
  const blob = new Blob([content], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = currentFile.name.replace(/\.[^.]+$/, "") + "." + ext;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------- Helpers ----------
function setStatus(message, percent, isError = false) {
  statusBox.hidden = false;
  statusBox.classList.toggle("error", isError);
  statusText.textContent = message;
  progressBar.hidden = isError;
  if (percent == null) progressBar.removeAttribute("value"); // indeterminate
  else progressBar.value = percent;
}

function formatTime(seconds, srt = false) {
  const ms = Math.floor((seconds % 1) * 1000);
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n, w = 2) => String(n).padStart(w, "0");
  if (srt) return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
