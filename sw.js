/* Оффлайн ажиллуулах энгийн service worker: байршил илгээх хуудас сүлжээгүй үед нээгдэнэ. */
const CACHE = 'sos-v1';
const FILES = ['sos.html', 'src/sos.js', 'src/sos-core.js', 'src/sos.css', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // сүлжээ эхэлж (шинэчлэл авахын тулд), байхгүй бол кэш
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match('sos.html'))));
});
