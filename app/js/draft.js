// Crash-safe recording: every audio chunk is written to storage while recording, so a closed tab or a
// killed Safari loses seconds, not the whole answer. Drafts live in the blob store under "draft/<id>/…"
// (no schema change); they are never exported and are removed only after the final recording is saved
// or the person discards them.
const P = 'draft/';
const pad = (n) => String(n).padStart(6, '0');

export class DraftWriter {
  constructor(store, meta) {
    this.store = store; this.seq = 0; this.failed = false;
    this.id = `d_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    this.meta = { ...meta, id: this.id, started_at: new Date().toISOString() };
    this.q = this.#run(() => store.putBlob(`${P}${this.id}/meta`, this.meta));
  }
  #run(fn) { return Promise.resolve().then(fn).catch(() => { this.failed = true; }); }
  add(blob) { const n = this.seq++; this.q = this.q.then(() => this.#run(() => this.store.putBlob(`${P}${this.id}/${pad(n)}`, blob))); return this.q; }
  flush() { return this.q; }
  async drop() { await this.q; await dropDraft(this.store, this.id); }
}

const keysOf = async (store, id) => (await store.blobKeys()).filter((k) => typeof k === 'string' && k.startsWith(`${P}${id}/`));

export async function dropDraft(store, id) { for (const k of await keysOf(store, id)) await store.delBlob(k); }

// Drafts with at least one chunk; empty ones are leftovers of a start that never recorded and are removed.
export async function listDrafts(store, exceptId = null) {
  const ids = [...new Set((await store.blobKeys()).map((k) => (typeof k === 'string' ? k.match(/^draft\/([^/]+)\//)?.[1] : null)).filter(Boolean))];
  const out = [];
  for (const id of ids) {
    if (id === exceptId) continue;
    const chunks = (await keysOf(store, id)).filter((k) => !k.endsWith('/meta')).sort();
    if (!chunks.length) { await dropDraft(store, id); continue; }
    out.push({ id, meta: (await store.getBlob(`${P}${id}/meta`)) || {}, count: chunks.length });
  }
  return out.sort((a, b) => (a.meta.started_at || '').localeCompare(b.meta.started_at || ''));
}

export async function assembleDraft(store, id) {
  const chunks = (await keysOf(store, id)).filter((k) => !k.endsWith('/meta')).sort();
  if (!chunks.length) throw new Error('bozza vuota');
  const meta = (await store.getBlob(`${P}${id}/meta`)) || {};
  const parts = [];
  for (const k of chunks) parts.push(await store.getBlob(k));
  return { blob: new Blob(parts, { type: meta.mime || 'audio/webm' }), meta, count: chunks.length };
}
