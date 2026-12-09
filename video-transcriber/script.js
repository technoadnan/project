// Speech recognition runs locally with Whisper via Transformers.js.
// The model is downloaded once from Hugging Face and cached by the browser.
// Loaded with a dynamic import() so the page also works when opened straight from disk.
const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3";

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
    setStatus("Extracting audio from the video…", null);
    const audio = await extractAudio(currentFile);

    await loadModel(modelSelect.value);

    const duration = formatTime(audio.length / 16000);
    setStatus(`Transcribing ${duration} of audio. Longer videos can take a while…`, null);

    const options = {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
      task: "transcribe",
    };
    if (languageSelect.value) options.language = languageSelect.value;

    const result = await transcriber(audio, options);

    segments = (result.chunks || [{ timestamp: [0, null], text: result.text }])
      .map((c) => ({
        start: c.timestamp[0] ?? 0,
        end: c.timestamp[1] ?? c.timestamp[0] ?? 0,
        text: c.text.trim(),
      }))
      .filter((s) => s.text);

    renderSegments();
    statusBox.hidden = true;
  } catch (err) {
    console.error(err);
    setStatus("Something went wrong: " + (err.message || err), null, true);
  } finally {
    transcribeBtn.disabled = false;
  }
});

async function loadModel(name) {
  if (transcriber && loadedModel === name) return;
  setStatus("Downloading the model (only the first time)…", 0);

  const { pipeline } = await import(TRANSFORMERS_URL);
  const files = {};
  transcriber = await pipeline("automatic-speech-recognition", name, {
    dtype: "q8",
    progress_callback: (p) => {
      if (p.status === "progress" && p.total) {
        files[p.file] = { loaded: p.loaded, total: p.total };
        const all = Object.values(files);
        const loaded = all.reduce((a, f) => a + f.loaded, 0);
        const total = all.reduce((a, f) => a + f.total, 0);
        setStatus(
          `Downloading the model… ${(loaded / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB`,
          (loaded / total) * 100
        );
      }
    },
  });
  loadedModel = name;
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

  const targetRate = 16000;
  const length = Math.ceil(decoded.duration * targetRate);
  const offline = new OfflineAudioContext(1, length, targetRate);
  const source = offline.createBufferSource();
  source.buffer = decoded; // multiple channels are mixed down to mono automatically
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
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
