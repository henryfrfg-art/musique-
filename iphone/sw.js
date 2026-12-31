const SHELL = 'mm-shell-v10', OFF = 'mm-offline', PLAY = 'mm-play', PLAY_MAX = 100;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== SHELL && k !== OFF && k !== PLAY) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.hostname.endsWith('workers.dev')) {
    if (/^\/a\/[a-z0-9]+$/.test(u.pathname)) e.respondWith(audio(r, u));
    else if (/^\/c\/mm[a-z0-9]*$/.test(u.pathname)) e.respondWith(fresh(r));
    else if (/^\/c\/[a-z0-9]+$/.test(u.pathname)) e.respondWith(r.destination === 'image' ? image(r, u) : asset(r, u));
    return;
  }
  if (u.origin === location.origin) e.respondWith(shell(r));
});
async function shell(r) {
  const c = await caches.open(SHELL);
  try { const res = await fetch(r.mode === 'navigate' ? r.url : r, { cache: 'no-cache' }); if (res.ok) c.put(r, res.clone()); return res; }
  catch (err) { const hit = await c.match(r, { ignoreSearch: true }); if (hit) return hit; throw err; }
}
/* paroles, photos d'artistes : gardées une fois pour toutes */
async function asset(r, u) {
  /* réglages, synchro et paroles : toujours frais (réseau d'abord) */
  const c = await caches.open(SHELL), key = u.origin + u.pathname;
  try { const res = await fetch(r); if (res.ok && res.type === 'cors') c.put(key, res.clone()); return res; }
  catch (err) { const hit = await c.match(key); if (hit) return hit; throw err; }
}
/* pochettes (balises img) : gardées une fois pour toutes */
async function image(r, u) {
  const c = await caches.open(SHELL), key = u.origin + u.pathname;
  const hit = await c.match(key); if (hit) return hit;
  try {
    const res = await fetch(r.url, { mode: 'cors', credentials: 'omit' });
    if (res.ok) c.put(key, res.clone());
    return res;
  } catch (err) { return fetch(r); }
}
/* sons : téléchargés ou déjà écoutés = servis depuis le téléphone ; sinon une seule lecture du cloud */
async function audio(r, u) {
  const key = u.origin + u.pathname;
  let hit = await (await caches.open(OFF)).match(key);
  if (!hit) hit = await (await caches.open(PLAY)).match(key);
  if (!hit) {
    const g = await grab(r, key);
    if (g.status) return new Response(null, { status: g.status });
    if (!g.ok) return fetch(r);
    hit = await (await caches.open(PLAY)).match(key);
    if (!hit) return fetch(r);
  }
  return part(r, hit);
}
const flying = new Map();
function grab(r, key) {
  if (!flying.has(key)) flying.set(key, load(r, key).finally(() => flying.delete(key)));
  return flying.get(key);
}
async function load(r, key) {
  try {
    const res = await fetch(r.url, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) return { status: res.status };
    if (+(res.headers.get('content-length') || 0) > 25e6) { try { await res.body.cancel(); } catch { } return {}; }
    const p = await caches.open(PLAY);
    await p.put(key, res);
    trim(p);
    return { ok: true };
  } catch (err) { return {}; }
}
async function trim(p) {
  const ks = await p.keys();
  for (let i = 0; i < ks.length - PLAY_MAX; i++) await p.delete(ks[i]);
}
async function part(r, hit) {
  const blob = await hit.blob(), type = hit.headers.get('content-type') || 'audio/mp4', range = r.headers.get('range');
  if (!range) return new Response(blob, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(blob.size), 'Accept-Ranges': 'bytes' } });
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [], s = m[1] ? +m[1] : 0, en = Math.min(m[2] ? +m[2] : blob.size - 1, blob.size - 1);
  return new Response(blob.slice(s, en + 1), { status: 206, headers: { 'Content-Type': type, 'Content-Range': `bytes ${s}-${en}/${blob.size}`, 'Content-Length': String(en - s + 1), 'Accept-Ranges': 'bytes' } });
}
/* documents de synchro (/c/mm...) : jamais depuis un cache, toujours le cloud */
async function fresh(r) {
  try { return await fetch(new Request(r, { cache: 'no-store' })); }
  catch (err) { return fetch(r); }
}