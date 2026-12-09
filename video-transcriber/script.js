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
let transcriber = null;
let loadedModel = null;
let device = null; // "gpu" or "cpu"
let gpuFailed = false;

// GPU (WebGPU) is much faster. These model builds are tuned for it; the CPU ones for the fallback.
const MODELS = {
  tiny: { gpu: "onnx-community/whisper-tiny", cpu: "Xenova/whisper-tiny" },
  base: { gpu: "onnx-community/whisper-base", cpu: "Xenova/whisper-base" },
  small: { gpu: "onnx-community/whisper-small", cpu: "Xenova/whisper-small" },
};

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

    await loadModel(modelSelect.value);

    const options = { return_timestamps: true, task: "transcribe" };
    if (languageSelect.value) options.language = languageSelect.value;

    // Transcribe piece by piece so we can show real progress and lines as they're ready.
    const pieces = splitAudio(audio);
    const total = audio.length;
    setStatus(`Transcribing ${engineLabel()}… 0% (0:00 of ${formatTime(total / SAMPLE_RATE)})`, 0);
    await nextPaint();

    for (const piece of pieces) {
      const samples = audio.subarray(piece.start, piece.end);
      // Skip silent pieces: saves time, and Whisper tends to invent words for silence.
      const result = isSilent(samples) ? { chunks: [] } : await runModel(samples, options);
      const offset = piece.start / SAMPLE_RATE;
      const pieceEnd = piece.end / SAMPLE_RATE;
      const chunks = result.chunks || [{ timestamp: [0, null], text: result.text }];

      for (const c of chunks) {
        const text = c.text.trim();
        if (!text) continue;
        const start = offset + (c.timestamp[0] ?? 0);
        const end = c.timestamp[1] != null ? offset + c.timestamp[1] : pieceEnd;
        segments.push({ start, end: Math.min(end, pieceEnd), text });
      }

      renderSegments();
      const percent = Math.round((piece.end / total) * 100);
      setStatus(
        `Transcribing ${engineLabel()}… ${percent}% (${formatTime(piece.end / SAMPLE_RATE)} of ${formatTime(total / SAMPLE_RATE)})`,
        percent
      );
      await nextPaint(); // let the browser draw the update before the next piece
    }

    renderSegments();
    statusBox.hidden = true;
  } catch (err) {
    console.error(err);
    setStatus("Something went wrong: " + (err.message || err), null, true);
  } finally {
    transcribeBtn.disabled = false;
  }
});

async function loadModel(size) {
  if (transcriber && loadedModel === size) return;
  const { pipeline } = await import(TRANSFORMERS_URL);

  const files = {};
  const progress_callback = (p) => {
    if (p.status === "progress" && p.total) {
      files[p.file] = { loaded: p.loaded, total: p.total };
      const all = Object.values(files);
      const loaded = all.reduce((a, f) => a + f.loaded, 0);
      const total = all.reduce((a, f) => a + f.total, 0);
      const percent = Math.round((loaded / total) * 100);
      setStatus(
        `Downloading the model… ${percent}% (${(loaded / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB)`,
        percent
      );
    }
  };

  setStatus("Loading the model (downloads only the first time)…", null);
  transcriber = null;

  if (navigator.gpu && !gpuFailed) {
    try {
      transcriber = await pipeline("automatic-speech-recognition", MODELS[size].gpu, {
        device: "webgpu",
        dtype: { encoder_model: "fp32", decoder_model_merged: "q4" },
        progress_callback,
      });
      device = "gpu";
    } catch (err) {
      console.warn("WebGPU not available, falling back to CPU:", err);
      gpuFailed = true;
    }
  }

  if (!transcriber) {
    transcriber = await pipeline("automatic-speech-recognition", MODELS[size].cpu, {
      dtype: "q8",
      progress_callback,
    });
    device = "cpu";
  }
  loadedModel = size;
}

// Run the model; if the GPU fails mid-way, switch to the CPU and try again.
async function runModel(samples, options) {
  try {
    return await transcriber(samples, options);
  } catch (err) {
    if (device !== "gpu") throw err;
    console.warn("GPU transcription failed, switching to CPU:", err);
    gpuFailed = true;
    transcriber = null;
    await loadModel(modelSelect.value);
    return await transcriber(samples, options);
  }
}

const engineLabel = () => (device === "gpu" ? "using your GPU" : "using your CPU");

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

const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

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
