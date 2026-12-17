// Offline app shell: interviews often happen without a connection.
// Bump VERSION when app files change. Data lives in IndexedDB, never in this cache.
const VERSION = 'kp-v30';
const SHELL = ['./', './index.html', './css/app.css', './manifest.webmanifest', './icon.svg',
  './js/ui.js', './js/archive.js', './js/store.js', './js/schema.js', './js/util.js', './js/prompts.js', './js/cleanup.js', './js/transcript.js',
  './js/zip.js', './js/search.js', './js/interview.js', './js/recorder.js', './js/draft.js', './js/story.js', './js/asr.js', './vendor/whisper-wasm/index.es.js', './vendor/whisper-wasm/libmain-D9-QM3iM.mjs', './js/book.js', './js/crypto-box.js', './js/ai.js', './js/nextstep.js', './js/dedupe.js', './js/tips.js', './js/data/question-bank.js'];
// Both install and fetch bypass the browser's HTTP cache: a mix of new and old modules (a new ui.js importing something an old cached file lacks) leaves the page stuck on «Caricamento…».
const fresh = (u) => fetch(u, { cache: 'reload' }).then((r) => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r; });
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => Promise.all(SHELL.map((u) => fresh(u).then((r) => c.put(u, r))))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// Cross-origin isolation (needed by the local speech engine: SharedArrayBuffer) cannot be set by GitHub Pages: add the headers here.
function isolate(r) {
  if (!r || r.status === 0 || r.type === 'opaque') return r;
  const h = new Headers(r.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Network first (fresh code when online), cache fallback (offline).
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return isolate(r); }).catch(() => caches.match(e.request).then((r) => r && isolate(r))));
});
