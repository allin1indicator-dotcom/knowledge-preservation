// Local speech-to-text: whisper.cpp compiled to WebAssembly (vendored in app/vendor/whisper-wasm), quantized models.
// Nothing leaves the device and nothing is billed. Needs cross-origin isolation (SharedArrayBuffer): sw.js adds the headers.
export const WHISPER_MODELS = {
  'tiny-q5_1': 'Veloce (tiny, ~32 MB al primo uso)',
  'base-q5_1': 'Consigliato (base, ~60 MB al primo uso)',
  'small-q5_1': 'Migliore (small, ~190 MB al primo uso)',
};
export const SAMPLE_RATE = 16000;
export const isAudible = (samples, sr = SAMPLE_RATE) => samples.length >= sr / 2 && samples.some((v) => v !== 0);

// Quiet recordings (phone far from the speaker) hurt recognition: raise the level of the in-memory copy fed to the engine
// (peak to 0.9, at most +30 dB). The stored original is never touched.
export function normalize(samples, { target = 0.9, maxGain = 32 } = {}) {
  let peak = 0; for (let i = 0; i < samples.length; i++) { const v = Math.abs(samples[i]); if (v > peak) peak = v; }
  if (peak < 1e-4) return samples;
  const gain = Math.min(maxGain, target / peak);
  if (gain <= 1.05) return samples;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}

// Library segments {timeStart, timeEnd (ms), text} → archive segments (seconds); empty text dropped.
export function toSegments(segs) {
  return (segs || []).map((s) => ({ start: +(s.timeStart / 1000).toFixed(2), end: +(s.timeEnd / 1000).toFixed(2), speaker: '', text: String(s.text || '').trim() })).filter((x) => x.text);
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
  constructor(onStatus = () => {}) { this.onStatus = onStatus; this.svc = null; this.model = null; this.lib = null; }
  async load(model) {
    if (!self.crossOriginIsolated) throw Object.assign(new Error('l\'app non è ancora in modalità isolata: chiudila e riaprila dalla Home'), { code: 'NOISO' });
    if (this.model === model) return;
    this.onStatus('Carico il motore…', 'motore');
    this.lib ||= await import(new URL('../vendor/whisper-wasm/index.es.js', import.meta.url).href);
    this.svc = new this.lib.WhisperWasmService({ logLevel: 0 });
    const mm = new this.lib.ModelManager({ logLevel: 0 });
    this.onStatus('Preparo il modello…', 'modello');
    const data = await mm.loadModel(model, true, (p) => this.onStatus(`Scarico il modello… ${Math.round(p)}%`, 'modello'));
    await this.svc.initModel(data);
    this.model = model;
  }
  // Returns archive segments for the whole recording; onProgress(fraction 0..1).
  async transcribe(blob, onProgress = () => {}) {
    this.onStatus('Decodifico l\'audio…', 'decodifica');
    const samples = await decode16k(blob);
    // An empty or near-empty buffer must never reach the engine.
    if (!isAudible(samples)) throw Object.assign(new Error('registrazione vuota o più corta di mezzo secondo'), { skip: true });
    normalize(samples);
    const total = samples.length / SAMPLE_RATE; const got = [];
    this.onStatus('Trascrivo…', 'trascrizione');
    await this.svc.transcribe(samples, (s) => { got.push(s); onProgress(Math.min(1, s.timeEnd / 1000 / total)); }, { language: 'it', threads: Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2)) });
    return toSegments(got);
  }
  stop() { this.svc = null; this.model = null; }
}
