// Service worker : l'appli s'ouvre même sans connexion.
const CACHE = 'ma-musique-v8';
const SHELL = ['./', 'index.html', 'themes.css', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  const mine = u.origin === location.origin;
  const lib = u.hostname === 'cdnjs.cloudflare.com';
  if (e.request.method !== 'GET' || !(mine || lib)) return; // LRCLIB / iTunes : réseau direct
  // on sert le cache tout de suite et on le met à jour en arrière-plan
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
