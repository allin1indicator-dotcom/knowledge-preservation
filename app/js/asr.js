// Local speech-to-text (Whisper via transformers.js, run in a Web Worker): nothing leaves the device and nothing is billed.
// Pure helpers are exported for tests; the browser-only parts (AudioContext, Worker) run only when called.
export const WHISPER_MODELS = {
  'Xenova/whisper-small': 'Migliore (small, ~250 MB al primo uso)',
  'Xenova/whisper-base': 'Veloce (base, ~80 MB al primo uso)',
  'Xenova/whisper-tiny': 'Leggerissimo (tiny, ~40 MB: per provare se l\'iPad regge)',
};
export const SAMPLE_RATE = 16000;

export const isAudible = (samples, sr = SAMPLE_RATE) => samples.length >= sr / 2 && samples.some((v) => v !== 0);

// Cut points near `windowSec` boundaries, moved to the quietest 100 ms within ±`searchSec` so words are not split.
export function splitWindows(samples, { sr = SAMPLE_RATE, windowSec = 180, searchSec = 3 } = {}) {
  const win = windowSec * sr; const out = []; let start = 0;
  while (samples.length - start > win * 1.25) {
    const target = start + win; const lo = target - searchSec * sr; const hi = Math.min(samples.length, target + searchSec * sr);
    const frame = Math.floor(sr / 10); let best = target; let bestE = Infinity;
    for (let i = lo; i + frame <= hi; i += frame) {
      let e = 0; for (let j = i; j < i + frame; j++) e += samples[j] * samples[j];
      if (e < bestE) { bestE = e; best = i + (frame >> 1); }
    }
    out.push({ start, end: best }); start = best;
  }
  out.push({ start, end: samples.length });
  return out;
}

// transformers.js chunks [{timestamp:[s,e], text}] → archive segments; empty text is dropped, times shifted by the window offset.
export function chunksToSegments(chunks, offsetSec = 0) {
  return (chunks || []).map((c) => {
    const [s, e] = c.timestamp || [];
    return { start: s == null ? null : +(offsetSec + s).toFixed(2), end: e == null ? null : +(offsetSec + e).toFixed(2), speaker: '', text: String(c.text || '').trim() };
  }).filter((x) => x.text);
}

async function decode16k(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx({ sampleRate: SAMPLE_RATE });
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const n = buf.numberOfChannels; const out = new Float32Array(buf.length);
    for (let c = 0; c < n; c++) { const d = buf.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += d[i] / n; }
    return out;
  } finally { ctx.close?.(); }
}

export class LocalAsr {
  constructor(onStatus = () => {}) { this.onStatus = onStatus; this.worker = null; this.model = null; this.device = ''; this.pending = new Map(); this.seq = 0; }
  _ensureWorker() {
    if (this.worker) return;
    this.worker = new Worker(new URL('./asr-worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }) => {
      if (data.type === 'status') return this.onStatus(data.text, data.stage);
      const p = this.pending.get(data.id); if (!p) return;
      this.pending.delete(data.id);
      data.type === 'error' ? p.reject(new Error(data.message)) : p.resolve(data);
    };
    this.worker.onerror = (e) => { for (const p of this.pending.values()) p.reject(new Error(e.message || 'errore del lavoratore')); this.pending.clear(); };
  }
  _call(msg, transfer = []) {
    this._ensureWorker();
    const id = ++this.seq;
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.worker.postMessage({ ...msg, id }, transfer); });
  }
  async load(model, { device = 'wasm', lib, wasmPaths } = {}) {
    if (this.model === model) return;
    const r = await this._call({ type: 'load', model, device, lib, wasmPaths });
    this.model = model; this.device = r.device;
  }
  // Returns segments for the whole recording; onProgress(fraction 0..1).
  // The WebAssembly heap only grows: on iPad the tab is killed when it gets too big, so the worker is restarted every few windows (model comes from the browser cache).
  async transcribe(blob, onProgress = () => {}, opts = {}) {
    this.onStatus('Decodifico l\'audio…', 'decodifica');
    const samples = await decode16k(blob);
    // An empty or near-empty buffer sent to the model can exhaust the tab's memory: refuse it before it gets there.
    if (!isAudible(samples)) throw Object.assign(new Error('registrazione vuota o più corta di mezzo secondo'), { skip: true });
    const windows = splitWindows(samples); const segments = [];
    for (let i = 0; i < windows.length; i++) {
      if (i > 0 && i % 4 === 0 && this.model) { const m = this.model; this.worker?.terminate(); this.worker = null; this.model = null; this.pending.clear(); await this.load(m, opts); }
      this.onStatus(`Trascrivo la parte ${i + 1}/${windows.length}`, `parte ${i + 1}/${windows.length}`);
      const part = samples.slice(windows[i].start, windows[i].end);
      const r = await this._call({ type: 'run', samples: part }, [part.buffer]);
      segments.push(...chunksToSegments(r.chunks, windows[i].start / SAMPLE_RATE));
      onProgress((i + 1) / windows.length);
    }
    return segments;
  }
  stop() { this.worker?.terminate(); this.worker = null; this.model = null; for (const p of this.pending.values()) p.reject(new Error('interrotto')); this.pending.clear(); }
}
