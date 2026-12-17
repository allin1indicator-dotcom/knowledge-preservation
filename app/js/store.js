// Storage adapters. Same async interface:
//   get(table, id) · all(table) · put(table, obj) · del(table, id) · putBlob(id, blob) · getBlob(id) · delBlob(id) · blobKeys()
// MemoryStore: tests and ephemeral use. IDBStore: browser persistence (IndexedDB).
export const TABLES = ['persons', 'consents', 'sessions', 'recordings', 'transcripts', 'knowledge', 'stories', 'questions', 'audit', 'meta'];

const clone = (x) => (x == null ? x : structuredClone(x));

export class MemoryStore {
  constructor() { this.t = Object.fromEntries(TABLES.map((n) => [n, new Map()])); this.blobs = new Map(); }
  async get(table, id) { return clone(this.t[table].get(id)); }
  async all(table) { return [...this.t[table].values()].map(clone); }
  async put(table, obj) { if (!obj?.id) throw new Error('id mancante'); this.t[table].set(obj.id, clone(obj)); return obj; }
  async del(table, id) { this.t[table].delete(id); }
  async putBlob(id, blob) { this.blobs.set(id, blob); }
  async getBlob(id) { return this.blobs.get(id) || null; }
  async delBlob(id) { this.blobs.delete(id); }
  async blobKeys() { return [...this.blobs.keys()]; }
}

export class IDBStore {
  constructor(name = 'knowledge-archive') { this.name = name; this.db = null; }
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.name, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const n of TABLES) if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'id' });
        if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
      };
      req.onsuccess = () => { this.db = req.result; resolve(this.db); };
      req.onerror = () => reject(req.error);
    });
  }
  async tx(store, mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const r = fn(t.objectStore(store));
      t.oncomplete = () => resolve(r?.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('transazione annullata'));
    });
  }
  get(table, id) { return this.tx(table, 'readonly', (s) => s.get(id)); }
  all(table) { return this.tx(table, 'readonly', (s) => s.getAll()); }
  async put(table, obj) { if (!obj?.id) throw new Error('id mancante'); await this.tx(table, 'readwrite', (s) => s.put(obj)); return obj; }
  del(table, id) { return this.tx(table, 'readwrite', (s) => s.delete(id)); }
  putBlob(id, blob) { return this.tx('blobs', 'readwrite', (s) => s.put(blob, id)); }
  async getBlob(id) { return (await this.tx('blobs', 'readonly', (s) => s.get(id))) || null; }
  delBlob(id) { return this.tx('blobs', 'readwrite', (s) => s.delete(id)); }
  async blobKeys() { return (await this.tx('blobs', 'readonly', (s) => s.getAllKeys())) || []; }
  // Ask the browser not to evict data under storage pressure (Safari honours it for Home Screen apps).
  static async persist() { try { return await navigator.storage?.persist?.(); } catch { return false; } }
}
