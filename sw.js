// Offline cache so the app works without internet.
// On every update: bump VERSION here AND the ?v= number in index.html,
// so phones and browsers never mix old and new files.
const VERSION = 'budget-ko-v6';
const FILES = ['./', 'index.html', 'style.css?v=6', 'app.js?v=6', 'manifest.json', 'icons/icon-192.png?v=6', 'icons/icon-512.png?v=6', 'icons/logo.jpg', 'icons/tab-home.jpg', 'icons/tab-cutoff.jpg', 'icons/tab-debts.jpg', 'icons/tab-13th.jpg', 'icons/tab-settings.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first (skipping the browser's HTTP cache so files are always fresh),
// falling back to the offline cache.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const sameOrigin = new URL(req.url).origin === self.location.origin;
  const network = sameOrigin ? fetch(req.url, { cache: 'no-cache' }) : fetch(req);
  e.respondWith(
    network
      .then(res => {
        if (res.ok || res.type === 'opaque') {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match('index.html')))
  );
});
