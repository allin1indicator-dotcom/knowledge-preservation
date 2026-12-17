// In-browser audio recording (MediaRecorder). Safari/iPadOS produces audio/mp4, Chromium audio/webm.
// Chunks arrive every second and are handed to onChunk (the caller writes them to storage: see draft.js),
// so a crash loses seconds, not the answer; the caller saves the final Blob as the original recording.
export const canRecord = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

export function pickMime() {
  for (const m of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']) if (MediaRecorder.isTypeSupported?.(m)) return m;
  return '';
}

export class Recorder {
  constructor({ onTick, onChunk } = {}) { this.onTick = onTick; this.onChunk = onChunk; this.chunks = []; this.rec = null; this.stream = null; this.started = 0; this.paused = 0; }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
    const mimeType = pickMime();
    this.rec = new MediaRecorder(this.stream, mimeType ? { mimeType, audioBitsPerSecond: 128000 } : undefined);
    this.chunks = [];
    this.rec.ondataavailable = (e) => { if (e.data.size) { this.chunks.push(e.data); this.onChunk?.(e.data); } };
    this.rec.start(1000);
    this.started = Date.now();
    this.timer = setInterval(() => this.onTick?.(this.elapsed()), 500);
    // Keep the screen awake where supported (a sleeping iPad stops the recording).
    try { this.wake = await navigator.wakeLock?.request('screen'); } catch { this.wake = null; }
  }
  elapsed() { return this.started ? (Date.now() - this.started - this.paused) / 1000 : 0; }
  pause() { if (this.rec?.state === 'recording') { this.rec.pause(); this.pausedAt = Date.now(); } }
  resume() { if (this.rec?.state === 'paused') { this.rec.resume(); this.paused += Date.now() - this.pausedAt; } }
  get state() { return this.rec?.state || 'inactive'; }
  stop() {
    return new Promise((resolve) => {
      this.rec.onstop = () => {
        clearInterval(this.timer);
        this.stream.getTracks().forEach((t) => t.stop());
        this.wake?.release?.();
        const type = this.rec.mimeType || this.chunks[0]?.type || 'audio/webm';
        resolve({ blob: new Blob(this.chunks, { type }), duration: this.elapsed() });
      };
      this.rec.stop();
    });
  }
}
