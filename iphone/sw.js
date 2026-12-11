const SHELL = 'mm-shell-v3', OFF = 'mm-offline';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== SHELL && k !== OFF) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.hostname.endsWith('workers.dev')) {
    if (/^\/a\/[a-z0-9]+$/.test(u.pathname)) e.respondWith(audio(r, u));
    else if (/^\/c\/[a-z0-9]+$/.test(u.pathname) && r.destination !== 'image') e.respondWith(asset(r, u));
    return;
  }
  if (u.origin === location.origin) e.respondWith(shell(r));
});
async function shell(r) {
  const c = await caches.open(SHELL);
  try { const res = await fetch(r.mode === 'navigate' ? r.url : r, { cache: 'no-cache' }); if (res.ok) c.put(r, res.clone()); return res; }
  catch (err) { const hit = await c.match(r, { ignoreSearch: true }); if (hit) return hit; throw err; }
}
async function asset(r, u) {
  const c = await caches.open(SHELL), key = u.origin + u.pathname;
  try { const res = await fetch(r); if (res.ok && res.type === 'cors') c.put(key, res.clone()); return res; }
  catch (err) { const hit = await c.match(key); if (hit) return hit; throw err; }
}
async function audio(r, u) {
  const c = await caches.open(OFF), hit = await c.match(u.origin + u.pathname);
  if (!hit) { try { const h = new Headers(), rg = r.headers.get('range'); if (rg) h.set('Range', rg); return await fetch(r.url, { headers: h, mode: 'cors', credentials: 'omit' }); } catch (err) { return fetch(r); } }
  const blob = await hit.blob(), type = hit.headers.get('content-type') || 'audio/mp4', range = r.headers.get('range');
  if (!range) return new Response(blob, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(blob.size), 'Accept-Ranges': 'bytes' } });
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [], s = m[1] ? +m[1] : 0, en = Math.min(m[2] ? +m[2] : blob.size - 1, blob.size - 1);
  return new Response(blob.slice(s, en + 1), { status: 206, headers: { 'Content-Type': type, 'Content-Range': `bytes ${s}-${en}/${blob.size}`, 'Content-Length': String(en - s + 1), 'Accept-Ranges': 'bytes' } });
}