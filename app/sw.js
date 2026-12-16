// Offline app shell: interviews often happen without a connection.
// Bump VERSION when app files change. Data lives in IndexedDB, never in this cache.
const VERSION = 'kp-v10';
const SHELL = ['./', './index.html', './css/app.css', './manifest.webmanifest', './icon.svg',
  './js/ui.js', './js/archive.js', './js/store.js', './js/schema.js', './js/util.js', './js/prompts.js', './js/transcript.js',
  './js/zip.js', './js/search.js', './js/interview.js', './js/recorder.js', './js/asr.js', './js/asr-worker.js', './js/book.js', './js/crypto-box.js', './js/ai.js', './js/data/question-bank.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Network first (fresh code when online), cache fallback (offline).
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
