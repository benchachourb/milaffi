// Shared service worker. Each app's sw.js sets APP and FILES, then loads this file.
/* global APP, FILES */
const CACHE = `${APP.name}-${APP.version}`;
const SHARED = ['base.css', 'base.js', 'motion.js', 'moves.js', 'image.js', 'icon.svg', ...['arabic-400', 'arabic-700', 'latin-400', 'latin-700'].map((f) => `fonts/ibm-plex-sans-arabic-${f}-normal.woff2`)].map((f) => `assets/${f}`);
addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', ...FILES, ...SHARED])).then(() => skipWaiting())); });
addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(`${APP.name}-`) && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())); });
addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(location.origin)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((r) => { if (r.ok) void cache.put(e.request, r.clone()); return r; });
    if (!saved) return fresh;
    fresh.catch(() => {});
    // A weak signal must not freeze the app: after 2 seconds use the saved copy.
    return Promise.race([fresh.catch(() => saved), new Promise((done) => setTimeout(() => done(saved), 2000))]);
  })());
});
