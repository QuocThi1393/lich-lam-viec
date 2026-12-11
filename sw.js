// Offline support: network first, fall back to cache.
const CACHE = 'lichlam-v3';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'util.js', 'config.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const same = u.origin === location.origin, lib = u.host === 'www.gstatic.com';
  if (!same && !lib) return; // Firestore/Auth traffic goes straight to the network
  e.respondWith(fetch(e.request, same ? { cache: 'no-cache' } : undefined).then(r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
