// Web Worker: loads Whisper once (library and weights from the CDN, then cached by the browser) and transcribes 16 kHz mono windows.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.web.min.js';
let asr = null; let tf = null;
const say = (text) => postMessage({ type: 'status', text });

async function build(model, device) {
  const opts = { device, progress_callback: (p) => { if (p.status === 'progress' && p.total > 5e6) say(`Scarico il modello… ${Math.round(p.progress)}%`); } };
  if (device === 'webgpu') opts.dtype = { encoder_model: 'fp32', decoder_model_merged: 'q4' };
  return tf.pipeline('automatic-speech-recognition', model, opts);
}

onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    if (type === 'load') {
      say('Carico la libreria…');
      tf ||= await import(LIB);
      let device = 'wasm';
      if (self.navigator?.gpu) { try { asr = await build(data.model, 'webgpu'); device = 'webgpu'; } catch (e) { say('WebGPU non disponibile, uso il processore…'); } }
      if (!asr) asr = await build(data.model, 'wasm');
      postMessage({ type: 'loaded', id, device });
    } else if (type === 'run') {
      const out = await asr(data.samples, { language: 'italian', task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 });
      postMessage({ type: 'result', id, chunks: out.chunks || [{ timestamp: [0, null], text: out.text }] });
    }
  } catch (e) { postMessage({ type: 'error', id, message: String(e?.message || e) }); }
};
