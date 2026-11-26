'use strict';
/* ============ Ma Musique — V1 ============ */
const $ = (s, e = document) => e.querySelector(s);
const $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coll = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fmt = s => { if (!isFinite(s) || s < 0) s = 0; s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const IC = {
  play: '<path d="M8 5v14l11-7z"/>', pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',
  prev: '<path d="M6 6h2v12H6zM9.5 12L18 6v12z"/>', next: '<path d="M16 6h2v12h-2zM6 18V6l8.5 6z"/>',
  shuffle: '<path d="M3 7h3c4 0 5 10 9 10h4M3 17h3c1.5 0 2.6-1.3 3.5-3M13 8.5c.8-.9 1.2-1.5 2-1.5h4M17 4l3 3-3 3M17 14l3 3-3 3"/>',
  repeat: '<path d="M17 2l3 3-3 3M4 11V9a4 4 0 014-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 01-4 4H4"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.4-9.2C1.4 7.6 3.4 4.8 6.4 4.8c2 0 3.4 1 5.6 3.2 2.2-2.200 3.600-3.200 5.600-3.200 3 0 5 2.800 3.800 6C19.500 15.400 12 20 12 20z"/>',
  down: '<path d="M6 9l6 6 6-6"/>', back: '<path d="M15 5l-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5" cy="12" r="1.600"/><circle cx="12" cy="12" r="1.600"/><circle cx="19" cy="12" r="1.600"/>',
  note: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
  disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.500"/>',
  spark: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'
};
const ic = (n, cls = 'sv') => `<svg class="${cls}" viewBox="0 0 24 24">${IC[n] || ''}</svg>`;

let toastT;
function toast(m, ms = 2200, kind = '') {
  const t = $('#toast'); t.textContent = m; t.className = 'on ' + kind;
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}

/* ---------- confirmation (remplace confirm() natif) ---------- */
function askConfirm(title, text, okLabel = 'Supprimer', kind = 'danger') {
  return new Promise(res => {
    const p = $('#sheetPanel');
    p.innerHTML = `<div class="hd"><div class="t">${esc(title)}</div><p>${esc(text)}</p></div>
      <button class="${kind}" data-c="1">${esc(okLabel)}</button><button class="cancel" data-c="0">Annuler</button>`;
    p.dataset.mode = 'confirm'; $('#sheet').hidden = false;
    const done = v => { p.dataset.mode = ''; $('#sheet').hidden = true; p.removeEventListener('click', h); $('#sheet').removeEventListener('click', bg); res(v); };
    const h = e => { const b = e.target.closest('[data-c]'); if (b) done(b.dataset.c === '1'); };
    const bg = e => { if (e.target.id === 'sheet') done(false); };
    p.addEventListener('click', h); $('#sheet').addEventListener('click', bg);
  });
}

/* ---------- thèmes (les 21 sont définis dans themes.css) ---------- */
const THEMES = [
  { k: 'light', n: 'Light', c: 'classic' }, { k: 'dark', n: 'Dark', c: 'classic' },
  { k: 'aurora', n: 'Aurora', c: 'color' }, { k: 'zenith', n: 'Zenith', c: 'color' }, { k: 'nexora', n: 'Nexora', c: 'color' },
  { k: 'velora', n: 'Velora', c: 'color' }, { k: 'pulse', n: 'Pulse', c: 'color' }, { k: 'lunara', n: 'Lunara', c: 'color' },
  { k: 'warm', n: 'Warm Minimal', c: 'color' }, { k: 'blue', n: 'Clean Blue', c: 'color' }, { k: 'nature', n: 'Nature Minimal', c: 'color' },
  { k: 'forest', n: 'Forest', c: 'color' }, { k: 'darkpremium', n: 'Dark Premium', c: 'color' },
  { k: 'glass-light', n: 'Glass Light', c: 'glass' }, { k: 'glass-lavender', n: 'Glass Lavender', c: 'glass' },
  { k: 'glass-pink', n: 'Glass Pink', c: 'glass' }, { k: 'glass-ocean', n: 'Glass Ocean', c: 'glass' },
  { k: 'glass-aurora', n: 'Glass Aurora', c: 'glass' }, { k: 'glass-dark', n: 'Glass Dark', c: 'glass' },
  { k: 'glass-purple', n: 'Glass Purple', c: 'glass' }, { k: 'liquid-crystal', n: 'Liquid Crystal', c: 'glass' }
];
const THEME_CATS = [{ c: 'classic', n: 'Classiques' }, { c: 'color', n: 'Colorés' }, { c: 'glass', n: 'Glass' }];
const curTheme = () => document.documentElement.dataset.theme;
function setTheme(k, animate = true) {
  if (!THEMES.some(t => t.k === k)) k = 'dark';
  const root = document.documentElement;
  if (animate) { root.classList.add('swap'); setTimeout(() => root.classList.remove('swap'), 500); }
  root.dataset.theme = k;
  try { localStorage.setItem('theme', k); } catch { }
  const bgs = getComputedStyle(root).getPropertyValue('--bgs').trim();
  if (bgs) $('#tcolor').content = bgs;
  $$('.tcard').forEach(c => c.setAttribute('aria-pressed', c.dataset.k === k));
}

/* ---------- IndexedDB ---------- */
let db;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('ma-musique', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('tracks', { keyPath: 'id' }); d.createObjectStore('blobs'); d.createObjectStore('lyrics', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode); const r = fn(t.objectStore(store));
    t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
const idbGet = (st, k) => tx(st, 'readonly', s => s.get(k));
const idbPut = (st, v, k) => tx(st, 'readwrite', s => k === undefined ? s.put(v) : s.put(v, k));
const idbDel = (st, k) => tx(st, 'readwrite', s => s.delete(k));
const idbAll = st => tx(st, 'readonly', s => s.getAll());
function idbPutMany(st, arr) {
  return new Promise((res, rej) => { const t = db.transaction(st, 'readwrite'), s = t.objectStore(st); arr.forEach(v => s.put(v)); t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
}

/* ---------- état ---------- */
const S = {
  tracks: new Map(), view: { t: 'songs' }, history: [], query: '', listIds: [],
  queue: [], orig: [], qi: -1, shuffle: false, repeat: 'off', lyrics: null, lyIdx: -1,
  seeking: false, counted: false, userScroll: 0, showLyrics: localStorage.getItem('lyr') === '1'
};
const all = () => [...S.tracks.values()];
const cur = () => S.tracks.get(S.queue[S.qi]);
const audio = $('#audio');
let curURL = null;

/* ---------- pochettes ---------- */
const coverURLs = new Map();
async function coverURL(t) {
  if (!t || !t.cover) return null;
  if (coverURLs.has(t.id)) return coverURLs.get(t.id);
  const b = await idbGet('blobs', 'c:' + t.id);
  if (!b) return t.remote && t.cu && cloudBase() ? cloudURL('c', t.id) : null;
  const u = URL.createObjectURL(b); coverURLs.set(t.id, u); return u;
}
const setBg = (el, u) => { el.style.backgroundImage = u ? `url("${u}")` : ''; el.classList.toggle('has', !!u); };
const io = new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) {
    io.unobserve(e.target);
    coverURL(S.tracks.get(e.target.dataset.cid)).then(u => { if (u) setBg(e.target, u); });
  }
}, { rootMargin: '300px' });
const hydrate = () => $$('#main [data-cid]').forEach(el => io.observe(el));

/* ---------- import ---------- */
const AUDIO_RE = /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus|mp4)$/i;
function hash(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}
const MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg' };
function readTags(file) {
  return new Promise(res => {
    if (!window.jsmediatags) return res({});
    const to = setTimeout(() => res({}), 4000);
    try { window.jsmediatags.read(file, { onSuccess: d => { clearTimeout(to); res(d.tags || {}); }, onError: () => { clearTimeout(to); res({}); } }); }
    catch { clearTimeout(to); res({}); }
  });
}
function getDur(file) {
  return new Promise(res => {
    const a = new Audio(); a.preload = 'metadata'; const u = URL.createObjectURL(file);
    const done = v => { URL.revokeObjectURL(u); res(v); };
    a.onloadedmetadata = () => done(a.duration || 0); a.onerror = () => done(0); setTimeout(() => done(0), 5000); a.src = u;
  });
}
async function importFiles(files) {
  files = [...files].filter(f => AUDIO_RE.test(f.name) || (f.type || '').startsWith('audio/'));
  if (!files.length) return toast('Aucun fichier audio trouvé');
  let added = 0, n = 0, lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { }   // évite la mise en veille pendant un long import
  for (const f of files) {
    n++; toast(`Import ${n}/${files.length}…`, 60000);
    const id = hash(f.name + '|' + f.size);
    if (S.tracks.has(id)) continue;
    try {
      const tags = await readTags(f);
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      const base = f.name.replace(/\.[^.]+$/, '').replace(/^\d+[\s.\-_]+/, '');
      let [fa, ft] = base.includes(' - ') ? base.split(/ - (.+)/) : [null, base];
      const g = k => { try { return tags[k]?.data; } catch { return null; } };
      const t = {
        id, title: (tags.title || ft || base).trim(), artist: (tags.artist || fa || 'Artiste inconnu').trim(),
        album: (tags.album || 'Album inconnu').trim(), no: parseInt(tags.track) || 0, disc: parseInt(g('TPOS')) || 0,
        year: tags.year || '', dur: await getDur(f), size: f.size, added: Date.now(), plays: 0, last: 0, fav: false, cover: false, noCover: false
      };
      t.aa = (typeof g('TPE2') === 'string' && g('TPE2').trim()) || t.artist;
      const blob = f.type ? f : new Blob([f], { type: MIME[ext] || 'audio/mpeg' });
      await idbPut('blobs', blob, 'a:' + id);
      if (tags.picture) {
        const cb = new Blob([new Uint8Array(tags.picture.data)], { type: tags.picture.format || 'image/jpeg' });
        await idbPut('blobs', cb, 'c:' + id); t.cover = true;
      }
      await idbPut('tracks', t); S.tracks.set(id, t); added++;
      if (added % 100 === 0) rerender();
    } catch (e) { console.error(e); }
  }
  try { await lock?.release(); } catch { }
  const dg = added ? dupeCandidates().length : 0;
  toast((added ? `${added} morceau${added > 1 ? 'x' : ''} ajouté${added > 1 ? 's' : ''}` : 'Déjà dans la bibliothèque') +
    (dg ? ` · ${dg} doublon${dg > 1 ? 's' : ''} possible${dg > 1 ? 's' : ''} (voir Réglages)` : ''), dg ? 4500 : 2200);
  render(); fetchCovers();
}

/* pochettes manquantes via iTunes (gratuit, sans clé) */
async function itunesCover(t) {
  try {
    const term = encodeURIComponent(t.aa + ' ' + t.album);
    const r = await fetch(`https://itunes.apple.com/search?term=${term}&entity=album&limit=1`);
    if (!r.ok) return undefined;   // limite de débit ou erreur serveur : on réessaiera plus tard
    const res = (await r.json()).results?.[0]; if (!res?.artworkUrl100) return null;
    const a = norm(res.artistName), b = norm(t.aa); if (!(a.includes(b) || b.includes(a))) return null;
    const ir = await fetch(res.artworkUrl100.replace('100x100bb', '600x600bb')); if (!ir.ok) return undefined;
    return await ir.blob();
  } catch { return undefined; }
}
let fetchingCovers = false, COVER_GAP = 3200;   // iTunes bloque au-delà d'environ 20 requêtes par minute
async function fetchCovers() {
  if (fetchingCovers || !navigator.onLine) return; fetchingCovers = true;
  try {
    const groups = new Map();
    for (const t of all()) if (!t.cover && !t.noCover) { const k = t.aa + '\u0001' + t.album; (groups.get(k) || groups.set(k, []).get(k)).push(t); }
    let done = 0;
    for (const list of groups.values()) {
      const t0 = list[0], known = t0.aa !== 'Artiste inconnu' && t0.album !== 'Album inconnu';
      let blob = null;
      if (known) { blob = await itunesCover(t0); if (blob === undefined) break; }   // erreur temporaire : on s'arrête, on réessaiera plus tard
      for (const t of list) { if (blob) { await idbPut('blobs', blob, 'c:' + t.id); t.cover = true; } else t.noCover = true; await idbPut('tracks', t); }
      if (known) await new Promise(r => setTimeout(r, COVER_GAP));
      if (++done % 10 === 0) rerender();
    }
  } finally { fetchingCovers = false; rerender(); }
}

/* ---------- paroles (LRCLIB) ---------- */
function parseLRC(s) {
  if (!s) return []; const out = [];
  for (const line of s.split('\n')) {
    const m = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]; if (!m.length) continue;
    const txt = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const x of m) out.push({ s: +x[1] * 60 + parseFloat(x[2]), t: txt });
  }
  return out.sort((a, b) => a.s - b.s);
}
async function getLyrics(t) {
  const c = await idbGet('lyrics', t.id); if (c) return c.none ? null : c;
  if (!navigator.onLine) return null;
  const known = t.artist !== 'Artiste inconnu'; let j = null;
  if (known) {
    const p = new URLSearchParams({ track_name: t.title, artist_name: t.artist });
    if (t.album !== 'Album inconnu') p.set('album_name', t.album);
    if (t.dur) p.set('duration', Math.round(t.dur));
    try { const r = await fetch('https://lrclib.net/api/get?' + p); if (r.ok) j = await r.json(); else if (r.status !== 404) return null; } catch { return null; }
  }
  if (!j) {
    const p = new URLSearchParams({ track_name: t.title }); if (known) p.set('artist_name', t.artist);
    try { const r = await fetch('https://lrclib.net/api/search?' + p); if (!r.ok) return null; const a = await r.json(); j = a.find(x => x.syncedLyrics) || a.find(x => x.plainLyrics) || null; } catch { return null; }
  }
  if (!j || (!j.syncedLyrics && !j.plainLyrics)) { await idbPut('lyrics', { id: t.id, none: true }); return null; }
  const rec = { id: t.id, synced: parseLRC(j.syncedLyrics), plain: j.plainLyrics || '' };
  if (!rec.plain && rec.synced.length) rec.plain = rec.synced.map(x => x.t).join('\n');
  await idbPut('lyrics', rec); return rec;
}
async function loadLyrics(t) {
  S.lyrics = 'loading'; renderLyrics();
  const L = await getLyrics(t).catch(() => null);
  if (cur()?.id !== t.id) return; S.lyrics = L; renderLyrics(); syncLyrics();
}
function renderLyrics() {
  const box = $('#lyrics'), L = S.lyrics; S.lyIdx = -1; box.scrollTop = 0;
  if (L === 'loading') box.innerHTML = '<p class="dim">Chargement des paroles…</p>';
  else if (!L) box.innerHTML = '<p class="dim">Pas de paroles trouvées pour ce morceau.</p>';
  else if (L.synced?.length) box.innerHTML = L.synced.map((l, i) => `<p class="ln" data-i="${i}">${esc(l.t) || '♪'}</p>`).join('');
  else box.innerHTML = L.plain.split('\n').map(x => `<p class="pl">${esc(x) || '&nbsp;'}</p>`).join('');
}
function syncLyrics() {
  const L = S.lyrics; if (!L || L === 'loading' || !L.synced?.length || !$('#lyrics').offsetParent) return;
  const ct = audio.currentTime + 0.25; let lo = 0, hi = L.synced.length - 1, i = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (L.synced[m].s <= ct) { i = m; lo = m + 1; } else hi = m - 1; }
  if (i === S.lyIdx) return; S.lyIdx = i;
  const ps = $$('#lyrics .ln'); ps.forEach((p, k) => { p.classList.toggle('on', k === i); p.classList.toggle('past', k < i); });
  if (i >= 0 && Date.now() - S.userScroll > 3000) {
    const p = ps[i], box = $('#lyrics');
    box.scrollTo({ top: p.offsetTop - box.clientHeight / 2 + p.clientHeight / 2, behavior: 'smooth' });
  }
}
function applyLyricsMode() {
  $('#full').classList.toggle('lyr', S.showLyrics); $('#lyrics').hidden = !S.showLyrics;
  $('#lyrBtn').classList.toggle('alt', !S.showLyrics); localStorage.setItem('lyr', S.showLyrics ? '1' : '0');
  S.lyIdx = -1; syncLyrics();
}

/* ---------- lecteur ---------- */
function playList(ids, start = 0, sh = false) {
  if (!ids.length) return;
  S.orig = [...ids]; S.shuffle = sh;
  if (sh) { S.queue = shuffle([...ids]); S.qi = 0; } else { S.queue = [...ids]; S.qi = start; }
  playIndex(S.qi);
}
async function playIndex(i) {
  const t = S.tracks.get(S.queue[i]); if (!t) return;
  S.qi = i; S.counted = false;
  const blob = await idbGet('blobs', 'a:' + t.id);
  if (curURL) { URL.revokeObjectURL(curURL); curURL = null; }
  if (blob) { curURL = URL.createObjectURL(blob); audio.src = curURL; }
  else if (t.up || t.remote) { if (!cloudBase()) return toast('Cloud non configuré (Réglages)', 3000, 'err'); audio.src = cloudURL('a', t.id); }
  else return toast('Fichier introuvable', 2500, 'err');
  audio.play().catch(e => console.warn(e));
  S.lyrics = null; updateNow(); loadLyrics(t);
}
function next(auto) {
  if (!S.queue.length) return;
  if (auto && S.repeat === 'one') { audio.currentTime = 0; audio.play(); return; }
  let i = S.qi + 1;
  for (let n = 0; n <= S.queue.length; n++) {
    if (i >= S.queue.length) { if (S.repeat === 'all' || !auto) i = 0; else { audio.pause(); return; } }
    if (!S.tracks.get(S.queue[i])?.skip) return playIndex(i);
    i++;
  }
}
function prev() {
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  let i = S.qi - 1;
  for (let n = 0; n <= S.queue.length; n++) {
    if (i < 0) { if (S.repeat === 'all') i = S.queue.length - 1; else { audio.currentTime = 0; return; } }
    if (!S.tracks.get(S.queue[i])?.skip) return playIndex(i);
    i--;
  }
  audio.currentTime = 0;
}
const playable = id => !S.tracks.get(id)?.skip;
function playAll(sh) {
  const ids = S.listIds.filter(playable);
  if (!ids.length) return toast('Tous les morceaux de cette liste sont désactivés', 2800, 'err');
  playList(ids, 0, sh);
}
function toggleShuffle() {
  const c = S.queue[S.qi]; S.shuffle = !S.shuffle;
  if (S.shuffle) { const rest = shuffle(S.queue.filter(x => x !== c)); S.queue = c ? [c, ...rest] : rest; S.qi = 0; }
  else { S.queue = S.orig.filter(x => S.tracks.has(x)); S.qi = Math.max(0, S.queue.indexOf(c)); }
  updateCtrl();
}
function updateCtrl() {
  $('#shuf').classList.toggle('on', S.shuffle);
  $('#rep').classList.toggle('on', S.repeat !== 'off'); $('#rep').classList.toggle('one', S.repeat === 'one');
  const playing = !audio.paused;
  $('#pp').innerHTML = ic(playing ? 'pause' : 'play', 'f'); $('#mpp').innerHTML = ic(playing ? 'pause' : 'play', 'f');
  const t = cur(); $('#favBtn').classList.toggle('on', !!t?.fav);
}
async function updateNow() {
  const t = cur(); if (!t) return;
  $('#mini').hidden = false;
  $('#mt').textContent = $('#ft').textContent = t.title; $('#ma').textContent = $('#fa').textContent = t.artist;
  const u = await coverURL(t); if (cur()?.id !== t.id) return;
  setBg($('#mcover'), u); setBg($('#fcover'), u); $('#full').style.setProperty('--bg-img', u ? `url("${u}")` : 'none');
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title, artist: t.artist, album: t.album, artwork: u ? [{ src: u, sizes: '512x512', type: 'image/jpeg' }] : []
  });
  updateCtrl(); markPlaying();
}
function markPlaying() { const id = S.queue[S.qi]; $$('#main .row').forEach(r => r.classList.toggle('now', r.dataset.id === id)); }

audio.addEventListener('play', updateCtrl); audio.addEventListener('pause', updateCtrl);
audio.addEventListener('error', () => { const t = cur(); if (t && !curURL && audio.getAttribute('src')) toast(navigator.onLine ? 'Impossible de lire ce morceau depuis le cloud' : 'Pas de connexion internet', 3500, 'err'); });
audio.addEventListener('ended', () => next(true));
audio.addEventListener('timeupdate', () => {
  const d = audio.duration || 0, c = audio.currentTime;
  $('#mprog i').style.width = d ? (c / d * 100) + '%' : '0';
  if (!S.seeking) { $('#cur').textContent = fmt(c); $('#rem').textContent = '-' + fmt(d - c); $('#seek').value = d ? c / d * 1000 : 0; }
  syncLyrics();
  const t = cur();
  if (t && !S.counted && d && (c > 30 || c > d / 2)) { S.counted = true; t.plays++; t.last = Date.now(); idbPut('tracks', t); }
});
audio.addEventListener('loadedmetadata', () => {
  const t = cur(); if (t && (!t.dur || Math.abs(t.dur - audio.duration) > 2) && isFinite(audio.duration)) { t.dur = audio.duration; idbPut('tracks', t); }
});

/* ---------- vues ---------- */
const MIXES = [
  { k: 'recent', n: 'Ajoutés récemment', e: '🆕', f: l => l.sort((a, b) => b.added - a.added).slice(0, 50) },
  { k: 'top', n: 'Les plus écoutés', e: '🔥', f: l => l.filter(t => t.plays > 0).sort((a, b) => b.plays - a.plays).slice(0, 50) },
  { k: 'new', n: 'Jamais écoutés', e: '✨', f: l => l.filter(t => !t.plays) },
  { k: 'old', n: 'À redécouvrir', e: '⏳', f: l => l.filter(t => t.plays > 0 && Date.now() - t.last > 14 * 864e5) },
  { k: 'fav', n: 'Favoris', e: '❤️', f: l => l.filter(t => t.fav) },
  { k: 'rand', n: 'Mix aléatoire', e: '🎲', f: l => shuffle([...l]).slice(0, 100) }
];
const tabOf = v => ({ songs: 'songs', artists: 'artists', artist: 'artists', albums: 'albums', album: 'albums', mixes: 'mixes', mix: 'mixes', settings: 'settings', dupes: 'settings', skips: 'settings' }[v.t]);
const emptyHTML = (ico, h, p, btn) => `<div class="empty"><div class="ico">${ic(ico)}</div><h2>${h}</h2><p>${p}</p>${btn || ''}</div>`;
const themeCard = t => `<button class="tcard" data-theme="${t.k}" data-act="theme" data-k="${t.k}" aria-pressed="${t.k === curTheme()}" aria-label="Thème ${esc(t.n)}">
  <span class="tc-mock"><span class="tc-panel"><b></b><b></b></span><span class="tc-pill"></span></span>
  <span class="tc-name">${esc(t.n)}</span><span class="tc-check">${ic('check')}</span></button>`;
function settingsHTML() {
  const lib = all(), tot = lib.reduce((a, t) => a + (t.dur || 0), 0), h = Math.floor(tot / 3600), m = Math.round(tot % 3600 / 60);
  const cfg = cloudCfg(), nCloud = lib.filter(t => t.up || t.remote).length, nToSend = lib.filter(t => !t.remote && !t.up).length;
  const sink = sinkCfg(), canSink = typeof audio.setSinkId === 'function' && !!navigator.mediaDevices?.selectAudioOutput;
  const nArt = new Set(lib.map(t => t.aa)).size, nAlb = new Set(lib.map(albumKey)).size, nCov = lib.filter(t => t.cover).length;
  const themes = THEME_CATS.map(c => `<h4>${c.n}</h4><div class="tgrid">${THEMES.filter(t => t.c === c.c).map(themeCard).join('')}</div>`).join('');
  return `<section class="set"><h3>Apparence</h3><p class="hint">Choisis un thème : il s'applique tout de suite à toute l'appli et reste enregistré.</p>${themes}</section>
  <section class="set"><h3>Bibliothèque</h3><div class="set-card">
    <div class="kv"><span>Morceaux</span><span>${lib.length}</span></div>
    <div class="kv"><span>Artistes · Albums</span><span>${nArt} · ${nAlb}</span></div>
    <div class="kv"><span>Durée totale</span><span>${h ? h + ' h ' : ''}${m} min</span></div>
    <div class="kv"><span>Stockage utilisé</span><span id="storage">…</span></div>
    <div class="set-actions"><button class="pill" data-act="add">${ic('plus')}Ajouter des fichiers</button>${IS_IOS ? '' : '<button class="pill alt" data-act="addfolder">Ajouter un dossier</button>'}${cfg.url ? '<button class="pill alt" data-act="free-local">Libérer l\'espace sur cet appareil</button>' : ''}</div></div></section>
  <section class="set"><h3>Rangement</h3><div class="set-card">
    <div class="kv"><span>Albums « inconnus »</span><span>${lib.filter(t => t.album === 'Album inconnu').length}</span></div>
    <div class="kv"><span>Morceaux sans n° de piste</span><span>${lib.filter(t => !t.no).length}</span></div>
    <div class="set-actions"><button class="pill" data-act="fix-online">${S.fixing ? 'Arrêter la recherche' : 'Retrouver les albums en ligne'}</button><button class="pill alt" data-act="regroup">Regrouper les artistes</button></div></div>
    <p class="hint" style="margin-top:10px">« Retrouver les albums » complète album, n° de piste, année et pochette à partir du titre et de l'artiste. Pour corriger un seul morceau : ⋯ → Modifier les infos.</p></section>
  <section class="set"><h3>Pochettes et paroles</h3><div class="set-card">
    <div class="kv"><span>Morceaux avec pochette</span><span>${nCov} / ${lib.length}</span></div>
    <div class="set-actions"><button class="pill alt" data-act="recovers">Chercher les pochettes manquantes</button><button class="pill alt" data-act="relyrics">Rechercher les paroles introuvables</button></div></div></section>
  <section class="set desk-only"><h3>Raccourcis clavier</h3><div class="set-card">
    <div class="kv"><span>Lecture / pause</span><span><span class="kbd">Espace</span></span></div>
    <div class="kv"><span>Morceau suivant / précédent</span><span><span class="kbd">Maj</span> + <span class="kbd">→</span> / <span class="kbd">←</span></span></div>
    <div class="kv"><span>Rechercher</span><span><span class="kbd">/</span></span></div>
    <div class="kv"><span>Afficher le lecteur</span><span><span class="kbd">Entrée</span></span></div></div></section>
  <section class="set"><h3>Cloud</h3><p class="hint">Mets ta musique en ligne pour l'écouter sur tous tes appareils, sans garder ton PC allumé. Entre ici l'adresse et le mot de passe de ton espace de stockage (voir le guide).</p><div class="set-card">
    <div class="field"><label for="cloudUrl">Adresse du cloud</label><input id="cloudUrl" type="url" inputmode="url" placeholder="https://ma-musique.ton-nom.workers.dev" value="${esc(cfg.url || '')}" autocapitalize="off" autocorrect="off" spellcheck="false"></div>
    <div class="field"><label for="cloudTok">Mot de passe</label><input id="cloudTok" type="password" placeholder="Le même que sur Cloudflare" value="${esc(cfg.token || '')}" autocapitalize="off" autocorrect="off" spellcheck="false"></div>
    <div class="set-actions"><button class="pill" data-act="cloud-connect">${cfg.url ? 'Enregistrer et tester' : 'Se connecter'}</button><button class="pill alt" data-act="cloud-gen">Générer un mot de passe</button></div>
    ${cfg.url ? `<div class="kv"><span>État</span><span id="cloudStatus">${esc(S.cloudMsg || 'Connecté')}</span></div>
    <div class="kv"><span>Morceaux dans le cloud</span><span>${nCloud}</span></div>
    <div class="kv"><span>À envoyer depuis cet appareil</span><span>${nToSend}</span></div>
    <div class="bar"><i id="cloudBar"></i></div>
    <div class="set-actions"><button class="pill alt" data-act="cloud-sync">Synchroniser</button>${nToSend ? '<button class="pill" data-act="cloud-upload">Envoyer vers le cloud</button>' : ''}<button class="pill alt" data-act="cloud-off">Se déconnecter</button></div>` : ''}
  </div></section>
  <section class="set"><h3>Mode streamer (Twitch)</h3><p class="hint">Pour que ta musique s'entende en direct mais pas dans les rediffusions (VOD) : envoie-la vers une sortie audio à part, puis, dans OBS, mets cette source seulement sur la piste du direct.</p><div class="set-card">
    <div class="kv"><span>Sortie audio de la musique</span><span>${esc(sink?.label || 'Par défaut')}</span></div>
    ${canSink ? `<div class="set-actions"><button class="pill alt" data-act="sink-pick">Choisir la sortie audio</button>${sink ? '<button class="pill alt" data-act="sink-reset">Sortie par défaut</button>' : ''}</div>` : '<p class="hint" style="padding:10px 0">Disponible sur PC, avec Chrome ou Edge à jour.</p>'}
    <div class="guide"><h4>Réglages dans OBS</h4><ol>
      <li><b>Settings → Stream</b> : connecte ton compte Twitch.</li>
      <li><b>Settings → Output</b> : coche « Enable Custom Encoder Settings », puis « Twitch VOD Track ».</li>
      <li>Ajoute une source <b>Audio Output Capture</b> sur la sortie choisie ci-dessus (une sortie virtuelle comme VB-Audio Cable, ou une 2<sup>e</sup> sortie de ton PC).</li>
      <li>Dans le <b>Mélangeur audio → engrenage → Advanced Audio Properties</b> : pour cette source, garde la <b>piste 1</b> (le direct) et décoche la <b>piste 2</b> (la VOD).</li>
      <li>Pour l'entendre toi-même : « Audio Monitoring » de cette source sur « Monitor and Output ».</li></ol>
      <p class="hint">Les noms des menus peuvent varier selon la langue d'OBS. Cela évite les passages muets dans les rediffusions ; le direct reste soumis aux règles de Twitch sur la musique.</p></div>
  </div></section>
  <section class="set"><h3>Nettoyage</h3><div class="set-card">
    <div class="kv"><span>Morceaux désactivés</span><span>${lib.filter(t => t.skip).length}</span></div>
    <div class="set-actions"><button class="pill alt" data-act="scan-dupes">Chercher les doublons</button><button class="pill alt" data-act="scan-skips">Gérer les interludes</button></div></div>
    <p class="hint" style="margin-top:10px">Un morceau désactivé reste dans ta bibliothèque mais est sauté en lecture, en aléatoire et dans les mixes. Tu peux toujours le lancer en le touchant.</p></section>
  <section class="set"><h3>Zone sensible</h3><div class="set-card"><div class="set-actions"><button class="pill danger" data-act="wipe">Tout supprimer</button></div></div>
    <p class="hint" style="margin-top:10px">Efface tous les morceaux, pochettes et paroles de cet appareil. Tes fichiers d'origine ne sont pas touchés.</p></section>`;
}
const byTitle = (a, b) => coll.compare(a.title, b.title);
const byAlbum = (a, b) => coll.compare(a.album, b.album) || (a.disc - b.disc) || (a.no - b.no) || byTitle(a, b);
function group(list, key) { const m = new Map(); for (const t of list) { const k = key(t); (m.get(k) || m.set(k, []).get(k)).push(t); } return m; }
const covT = list => (list.find(t => t.cover) || list[0]).id;
const albumKey = t => t.aa + '\u0001' + t.album;

function rowHTML(t, i) {
  return `<div class="row${t.skip ? ' off' : ''}" data-act="play" data-i="${i}" data-id="${t.id}"><div class="cv" data-cid="${t.id}"></div>
  <div class="meta"><div class="t">${esc(t.title)}</div><div class="s">${esc(t.artist)}<span class="sepalb"> · ${esc(t.album)}</span>${t.skip ? ' · désactivé' : ''}</div></div>
  <div class="al">${esc(t.album)}</div><div class="d">${t.dur ? fmt(t.dur) : ''}</div><button class="more" data-act="more" data-id="${t.id}" aria-label="Options">${ic('more', 'f')}</button></div>`;
}
const listHTML = l => l.map((t, i) => rowHTML(t, i)).join('');
const btnsHTML = '<div class="btns"><button class="pill" data-act="playall">▶ Lire</button><button class="pill alt" data-act="shuffleall">Aléatoire</button></div>';
const hero = (title, sub, tid) => `<div class="hero"><div class="cv big" data-cid="${tid}"></div><div><h2>${esc(title)}</h2><p>${esc(sub)}</p>${btnsHTML}</div></div>`;
const PLURALS = { morceau: 'morceaux', 'échec': 'échecs' };
const plural = (n, w) => `${n} ${n > 1 ? (PLURALS[w] || w + 's') : w}`;

function render() {
  const v = S.view, q = norm(S.query), main = $('#main'); let html = '', ids = [];
  const lib = all(), match = t => !q || norm(t.title + ' ' + t.artist + ' ' + t.album).includes(q);
  const titles = { songs: 'Morceaux', artists: 'Artistes', albums: 'Albums', mixes: 'Mixes', settings: 'Réglages', dupes: 'Doublons', skips: 'Interludes' };
  $('#title').textContent = titles[v.t] || v.title || '';
  $('#back').hidden = !['artist', 'album', 'mix', 'dupes', 'skips'].includes(v.t);
  $('#searchbar').hidden = !['songs', 'artists', 'albums'].includes(v.t);
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tabOf(v)));

  if (v.t === 'settings') {
    html = settingsHTML();
  } else if (!lib.length) {
    html = emptyHTML('note', 'Ta bibliothèque est vide', 'Ajoute des fichiers audio (MP3, FLAC, M4A…) que tu possèdes : pochettes, paroles et classements se font tout seuls.',
      `<button class="pill" data-act="add">${ic('plus')}Ajouter de la musique</button>`);
  } else if (v.t === 'songs') {
    const l = lib.filter(match).sort(byTitle); ids = l.map(t => t.id);
    if (!l.length) html = emptyHTML('mic', 'Aucun résultat', `Rien ne correspond à « ${esc(S.query)} ».`);
    else html = (q ? '' : `<div class="hero" style="padding-bottom:6px"><div>${btnsHTML}</div></div>`) + listHTML(l) + `<div class="foot">${plural(lib.length, 'morceau')}</div>`;
  } else if (v.t === 'artists') {
    const g = group(lib.filter(match), t => t.aa); const names = [...g.keys()].sort(coll.compare);
    html = names.map(n => { const l = g.get(n); return `<div class="row" data-act="artist" data-key="${esc(n)}"><div class="cv" data-cid="${covT(l)}" style="border-radius:50%"></div>
      <div class="meta"><div class="t">${esc(n)}</div><div class="s">${plural(l.length, 'morceau')}</div></div></div>`; }).join('');
  } else if (v.t === 'albums') {
    const g = group(lib.filter(match), albumKey); const keys = [...g.keys()].sort((a, b) => coll.compare(g.get(a)[0].album, g.get(b)[0].album));
    html = '<div class="grid">' + keys.map(k => { const l = g.get(k); return `<div class="card" data-act="album" data-key="${esc(k)}"><div class="cv" data-cid="${covT(l)}"></div>
      <div class="t">${esc(l[0].album)}</div><div class="s">${esc(l[0].aa)}</div></div>`; }).join('') + '</div>';
  } else if (v.t === 'artist') {
    const l = lib.filter(t => t.aa === v.key).sort(byAlbum); ids = l.map(t => t.id);
    const albums = group(l, t => t.album);
    html = hero(v.key, plural(l.length, 'morceau') + ' · ' + plural(albums.size, 'album'), covT(l));
    for (const [alb, tl] of albums) html += `<div class="sect">${esc(alb)}</div>` + tl.map(t => rowHTML(t, l.indexOf(t))).join('');
  } else if (v.t === 'album') {
    const l = lib.filter(t => albumKey(t) === v.key).sort(byAlbum); ids = l.map(t => t.id);
    if (l.length) html = hero(l[0].album, l[0].aa + (l[0].year ? ' · ' + l[0].year : ''), covT(l)) + listHTML(l);
  } else if (v.t === 'mixes') {
    html = '<div class="grid">' + MIXES.map(m => `<div class="card mix" data-act="mix" data-key="${m.k}"><div class="cv">${m.e}</div><div class="t">${m.n}</div></div>`).join('') + '</div><div class="foot" id="storage"></div>';
  } else if (v.t === 'mix') {
    const l = (v.ids || []).map(id => S.tracks.get(id)).filter(Boolean); ids = l.map(t => t.id);
    html = l.length ? `<div class="hero" style="padding-bottom:6px"><div>${btnsHTML}</div></div>` + listHTML(l) : '<div class="empty"><p>Rien ici pour l\'instant.</p></div>';
  } else if (v.t === 'dupes') { html = dupesHTML(v);
  } else if (v.t === 'skips') { html = skipsHTML(v, lib);
  }
  const keepU = $('#cloudUrl')?.value, keepT = $('#cloudTok')?.value, keepTy = $('#cloudTok')?.type;
  main.innerHTML = html; S.listIds = ids; hydrate(); markPlaying();
  if (v.t === 'settings' && keepU != null) { $('#cloudUrl').value = keepU; $('#cloudTok').value = keepT; if (keepTy) $('#cloudTok').type = keepTy; }
  if (v.t === 'mixes' || v.t === 'settings') storageInfo();
}
async function storageInfo() {
  try { const e = await navigator.storage.estimate(); const el = $('#storage'); if (!el) return; const txt = `${(e.usage / 1048576).toFixed(0)} Mo sur ${(e.quota / 1048576).toFixed(0)} Mo disponibles`; el.textContent = el.classList.contains('foot') ? 'Stockage utilisé : ' + txt : txt; } catch { const el = $('#storage'); if (el) el.textContent = 'Indisponible'; }
}
function go(view) { S.history.push(S.view); S.view = view; S.query = ''; $('#search').value = ''; render(); $('#main').scrollTop = 0; }
function tab(t) { S.history = []; S.view = { t }; S.query = ''; $('#search').value = ''; render(); $('#main').scrollTop = 0; }

/* ---------- actions ---------- */
function openSheet(t) {
  const p = $('#sheetPanel');
  p.innerHTML = `<div class="hd"><div class="t">${esc(t.title)}</div><div class="s">${esc(t.artist)}</div></div>
  <button data-s="next">Lire ensuite</button><button data-s="queue">Ajouter à la file d'attente</button>
  <button data-s="fav">${t.fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}</button>
  <button data-s="skip">${t.skip ? 'Réactiver ce morceau' : 'Désactiver (sauter à la lecture)'}</button>
  <button data-s="edit">Modifier les infos (titre, artiste, album…)</button>
  <button data-s="artist">Voir l'artiste</button><button data-s="album">Voir l'album</button>
  <button class="danger" data-s="del">Supprimer de la bibliothèque</button>`;
  p.dataset.id = t.id; $('#sheet').hidden = false;
}
async function sheetAction(a) {
  const t = S.tracks.get($('#sheetPanel').dataset.id);
  if (a === 'edit') { if (t) openEdit(t); return; }
  if (a === 'edit-save') return saveEdit();
  $('#sheet').hidden = true; if (!t) return;
  if (a === 'next' || a === 'queue') {
    if (!S.queue.length) return playList([t.id]);
    S.queue = S.queue.filter((x, i) => x !== t.id || i === S.qi); const at = a === 'next' ? S.qi + 1 : S.queue.length;
    S.queue.splice(at, 0, t.id); toast(a === 'next' ? 'Lecture ensuite' : 'Ajouté à la file');
  } else if (a === 'fav') { t.fav = !t.fav; t.u = Date.now(); await idbPut('tracks', t); cloudDirty(); updateCtrl(); toast(t.fav ? 'Ajouté aux favoris' : 'Retiré des favoris'); }
  else if (a === 'skip') { t.skip = !t.skip; t.u = Date.now(); await idbPut('tracks', t); cloudDirty(); rerender(); toast(t.skip ? 'Morceau désactivé' : 'Morceau réactivé'); }
  else if (a === 'artist') { closeFull(); go({ t: 'artist', key: t.aa }); }
  else if (a === 'album') { closeFull(); go({ t: 'album', key: albumKey(t) }); }
  else if (a === 'del') {
    if (!await askConfirm('Supprimer ce morceau ?', `« ${t.title} » sera retiré de la bibliothèque de cet appareil${(t.up || t.remote) && cloudBase() ? ' et du cloud' : ''}.`)) return;
    await deleteTracks([t.id]); render(); toast('Supprimé');
  }
}
const rerender = () => { if (document.activeElement?.matches?.('#main input')) return; const sc = $('#main').scrollTop; render(); $('#main').scrollTop = sc; };
async function deleteTracks(ids, cloudToo = true) {
  const set = new Set(ids), playing = cur()?.id;
  const inCloud = cloudToo && cloudBase() ? ids.filter(id => { const t = S.tracks.get(id); return t && (t.up || t.remote); }) : [];
  if (inCloud.length) { const tomb = cloudTomb(); inCloud.forEach(id => tomb.add(id)); cloudTomb(tomb); }
  for (const id of ids) {
    await idbDel('tracks', id); await idbDel('blobs', 'a:' + id); await idbDel('blobs', 'c:' + id); await idbDel('lyrics', id);
    S.tracks.delete(id); const u = coverURLs.get(id); if (u) { URL.revokeObjectURL(u); coverURLs.delete(id); }
  }
  if (set.has(playing)) { audio.pause(); audio.removeAttribute('src'); S.queue = []; S.orig = []; S.qi = -1; $('#mini').hidden = true; closeFull(); updateCtrl(); }
  else { S.queue = S.queue.filter(x => !set.has(x)); S.orig = S.orig.filter(x => !set.has(x)); S.qi = playing ? S.queue.indexOf(playing) : -1; }
  if (inCloud.length) { inCloud.forEach(id => { cloudFetch('/a/' + id, { method: 'DELETE' }).catch(() => { }); cloudFetch('/c/' + id, { method: 'DELETE' }).catch(() => { }); }); cloudDirty(); }
}


/* ---------- édition des infos + rangement de la bibliothèque ---------- */
function openEdit(t) {
  const p = $('#sheetPanel'), n = all().filter(x => albumKey(x) === albumKey(t)).length;
  const F = [['title', 'Titre', t.title], ['artist', 'Artiste', t.artist], ['aa', "Artiste de l'album", t.aa], ['album', 'Album', t.album], ['no', 'N° de piste', t.no || ''], ['disc', 'Disque', t.disc || ''], ['year', 'Année', t.year || '']];
  p.innerHTML = `<div class="hd"><div class="t">Modifier les infos</div></div><div class="editf">
    ${F.map(([k, l, v]) => `<div class="field"><label>${l}</label><input data-k="${k}" value="${esc(String(v))}" autocomplete="off" ${['no', 'disc', 'year'].includes(k) ? 'inputmode="numeric"' : ''}></div>`).join('')}
    ${n > 1 ? `<label class="editall"><input type="checkbox" id="editAll"> Appliquer l'artiste de l'album et l'album aux ${n} morceaux de cet album</label>` : ''}
  </div><button class="ok" data-s="edit-save">Enregistrer</button><button data-s="edit-cancel">Annuler</button>`;
  p.dataset.id = t.id; $('#sheet').hidden = false;
}
async function saveEdit() {
  const p = $('#sheetPanel'), t = S.tracks.get(p.dataset.id); if (!t) return;
  const v = {}; $$('#sheetPanel input[data-k]').forEach(i => v[i.dataset.k] = i.value.trim());
  const oldAlb = albumKey(t), oldAa = t.aa, group = $('#editAll')?.checked;
  const targets = group ? all().filter(x => albumKey(x) === oldAlb) : [t], now = Date.now();
  for (const x of targets) { x.aa = v.aa || x.aa; x.album = v.album || x.album; x.u = now; }
  Object.assign(t, { title: v.title || t.title, artist: v.artist || t.artist, no: parseInt(v.no) || 0, disc: parseInt(v.disc) || 0, year: v.year });
  await idbPutMany('tracks', targets);
  $('#sheet').hidden = true; cloudDirty();
  const vw = S.view;
  if (vw.t === 'album' && vw.key === oldAlb) vw.key = albumKey(t);
  else if (vw.t === 'artist' && vw.key === oldAa && t.aa !== oldAa) S.view = { t: 'songs' };
  render(); toast('Enregistré');
}

const mainArtist = s => String(s || '').split(/\s*(?:,|;|\/|&|\bfeat\.?\b|\bft\.?\b|\bavec\b|\bwith\b|\bx\b)\s*/i)[0].trim();
function regroupPlan() {
  const lib = all(), freq = new Map(), pick = new Map();
  for (const t of lib) { const m = mainArtist(t.aa) || t.aa, k = norm(m); if (!freq.has(k)) freq.set(k, new Map()); const f = freq.get(k); f.set(m, (f.get(m) || 0) + 1); }
  for (const [k, f] of freq) pick.set(k, [...f.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  const changes = []; for (const t of lib) { const m = pick.get(norm(mainArtist(t.aa) || t.aa)); if (m && m !== t.aa && t.aa !== 'Artiste inconnu') changes.push([t, m]); }
  const map = new Map(changes.map(c => [c[0], c[1]]));
  return { changes, before: new Set(lib.map(t => t.aa)).size, after: new Set(lib.map(t => map.get(t) || t.aa)).size };
}
async function regroupArtists() {
  const pl = regroupPlan();
  if (!pl.changes.length) return toast('Rien à regrouper');
  if (!await askConfirm('Regrouper les artistes ?', `${pl.before} artistes deviendront ${pl.after} : « Laylow feat. X » et « laylow » rejoignent « Laylow ». Le nom complet reste affiché sur chaque morceau.`, 'Regrouper', 'ok')) return;
  const now = Date.now(); for (const [t, m] of pl.changes) { t.aa = m; t.u = now; }
  await idbPutMany('tracks', pl.changes.map(c => c[0])); cloudDirty(); render(); toast(`${pl.changes.length} morceaux rangés · ${pl.after} artistes`);
}

async function itunesTrack(t) {
  try {
    const known = t.aa !== 'Artiste inconnu', term = encodeURIComponent((known ? mainArtist(t.aa) + ' ' : '') + t.title);
    const r = await fetch(`https://itunes.apple.com/search?term=${term}&entity=song&limit=6&country=fr`);
    if (!r.ok) return undefined;
    const clean = s => norm(s).replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), ti = clean(t.title);
    for (const x of (await r.json()).results || []) {
      const tn = clean(x.trackName); if (!tn || !(tn === ti || tn.includes(ti) || ti.includes(tn))) continue;
      const a = norm(x.artistName), b = norm(mainArtist(t.aa));
      const okArtist = known && (a.includes(b) || b.includes(a)), okDur = t.dur && x.trackTimeMillis && Math.abs(x.trackTimeMillis / 1000 - t.dur) < 6;
      if (okArtist || okDur) return { album: x.collectionName, no: x.trackNumber || 0, disc: x.discNumber || 0, year: String(x.releaseDate || '').slice(0, 4), artist: x.artistName, art: x.artworkUrl100 };
    }
    return null;
  } catch { return undefined; }
}
async function fixOnline() {
  if (S.fixing) { S.fixing = false; return toast('Arrêt demandé…'); }
  if (!navigator.onLine) return toast('Pas de connexion internet', 3000, 'err');
  const todo = all().filter(t => !t.mt && (t.album === 'Album inconnu' || !t.no));
  if (!todo.length) return toast('Tout a déjà été vérifié');
  if (!await askConfirm('Retrouver les albums en ligne ?', `${todo.length} morceaux à vérifier, environ 1 toutes les 3 secondes (≈ ${Math.ceil(todo.length * 3.2 / 60)} min). Garde la page ouverte ; tu peux arrêter et reprendre quand tu veux.`, 'Lancer', 'ok')) return;
  S.fixing = true; let ok = 0, n = 0, lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch { }
  rerender();
  try {
    for (const t of todo) {
      if (!S.fixing) break;
      const r = await itunesTrack(t); if (r === undefined) { toast('Le service de recherche est occupé : reprends dans quelques minutes', 4500, 'err'); break; }
      t.mt = 1;
      if (r) {
        Object.assign(t, { album: r.album || t.album, no: r.no || t.no, disc: r.disc || t.disc, year: r.year || t.year, u: Date.now() });
        if (t.aa === 'Artiste inconnu') { t.aa = r.artist; if (t.artist === 'Artiste inconnu') t.artist = r.artist; }
        if (!t.cover && r.art) { try { const ir = await fetch(r.art.replace('100x100bb', '600x600bb')); if (ir.ok) { await idbPut('blobs', await ir.blob(), 'c:' + t.id); t.cover = true; t.cu = false; } } catch { } }
        ok++;
      }
      await idbPut('tracks', t);
      if (++n % 10 === 0) { toast(`Albums : ${n}/${todo.length} vérifiés, ${ok} retrouvés`, 6000); rerender(); }
      if (n % 50 === 0) cloudDirty();
      await new Promise(r => setTimeout(r, COVER_GAP));
    }
  } finally { S.fixing = false; try { await lock?.release(); } catch { } cloudDirty(); render(); toast(`${ok} morceaux complétés sur ${n} vérifiés`, 4500); }
}

async function freeLocal() {
  if (!cloudBase()) return toast("Connecte d'abord le cloud", 3000, 'err');
  toast('Vérification du cloud…', 60000);
  let ids; try { ids = await cloudList('a/'); } catch (e) { return toast(cloudErrMsg(e), 5000, 'err'); }
  const list = []; for (const t of all()) if (!t.remote && ids.has(t.id) && await idbGet('blobs', 'a:' + t.id)) list.push(t);
  if (!list.length) return toast('Rien à libérer : aucune copie locale en double');
  const mo = Math.round(list.reduce((a, t) => a + (t.size || 0), 0) / 1048576);
  if (!await askConfirm('Libérer la place ?', `${list.length} morceaux (≈ ${mo} Mo) sont déjà dans ton cloud. Leur copie sur cet appareil sera supprimée ; ils se liront en streaming. Tes fichiers d'origine ne sont pas touchés.`, 'Libérer', 'ok')) return;
  for (const t of list) { await idbDel('blobs', 'a:' + t.id); t.up = true; t.free = 1; await idbPut('tracks', t); }
  render(); toast(`${list.length} copies locales supprimées`);
}

/* ---------- mode streamer : sortie audio dédiée (pour garder la musique hors des VOD Twitch) ---------- */
const sinkCfg = () => { try { return JSON.parse(localStorage.getItem('sink') || 'null'); } catch { return null; } };
async function audioOutPick() {
  try {
    const d = await navigator.mediaDevices.selectAudioOutput();
    await audio.setSinkId(d.deviceId);
    try { localStorage.setItem('sink', JSON.stringify({ id: d.deviceId, label: d.label })); } catch { }
    toast('Sortie audio : ' + (d.label || 'choisie'), 3000);
  } catch (e) { if (e?.name !== 'NotAllowedError' && e?.name !== 'AbortError') toast('Impossible de changer la sortie audio', 3500, 'err'); }
  render();
}
async function audioOutReset() {
  try { await audio.setSinkId(''); localStorage.removeItem('sink'); } catch { }
  render(); toast('Sortie audio par défaut', 2500);
}

/* ---------- cloud (Cloudflare Worker + R2) ---------- */
const cloudCfg = () => { try { return JSON.parse(localStorage.getItem('cloud') || '{}'); } catch { return {}; } };
const cloudSave = c => { try { c && c.url ? localStorage.setItem('cloud', JSON.stringify(c)) : localStorage.removeItem('cloud'); } catch { } };
const cloudBase = () => (cloudCfg().url || '').replace(/\/+$/, '');
const cloudURL = (k, id) => `${cloudBase()}/${k}/${id}?k=${encodeURIComponent(cloudCfg().token || '')}`;
function cloudTomb(set) {   // morceaux supprimés ici et pas encore retirés de la liste du cloud
  if (set) { try { set.size ? localStorage.setItem('cloudTomb', JSON.stringify([...set])) : localStorage.removeItem('cloudTomb'); } catch { } return set; }
  try { return new Set(JSON.parse(localStorage.getItem('cloudTomb') || '[]')); } catch { return new Set(); }
}
async function cloudFetch(path, opts = {}) {
  const c = cloudCfg(); if (!c.url) throw new Error('Cloud non configuré');
  return fetch(cloudBase() + path, { ...opts, headers: { Authorization: 'Bearer ' + (c.token || ''), ...(opts.headers || {}) } });
}
async function cloudError(r) { let m = ''; try { m = (await r.json()).error || ''; } catch { } return Object.assign(new Error(m || ('Erreur ' + r.status)), { status: r.status }); }
const cloudErrMsg = e => e?.status === 401 ? 'Mot de passe incorrect.' : e instanceof TypeError ? 'Impossible de joindre le cloud : vérifie l\'adresse et ta connexion.' : (e?.message || 'Erreur inconnue');
function cloudStatus(msg, pct) {
  S.cloudMsg = msg; const el = $('#cloudStatus'); if (el) el.textContent = msg;
  if (pct != null) { const b = $('#cloudBar'); if (b) b.style.width = Math.max(0, Math.min(100, pct)) + '%'; }
}
async function cloudList(prefix) { const r = await cloudFetch('/list?prefix=' + encodeURIComponent(prefix)); if (!r.ok) throw await cloudError(r); return new Set((await r.json()).ids); }
async function cloudPut(path, body, type) {
  let last;
  for (let n = 0; n < 3; n++) {
    try {
      const hdr = { 'Content-Type': type };
      if (typeof body !== 'string') hdr['X-Amz-Content-Sha256'] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await body.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
      const r = await cloudFetch(path, { method: 'PUT', body, headers: hdr });
      if (r.ok) return;
      last = await cloudError(r); if ([401, 403, 413].includes(r.status)) throw last;
    } catch (e) { last = e; if (e.status) throw e; }
    await new Promise(r => setTimeout(r, 2000 * (n + 1)));
  }
  throw last;
}
async function cloudPool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length && !S.cloudStop) await fn(items[i++]); })); }

async function cloudPull() {
  const r = await cloudFetch('/library.json', { cache: 'no-store' });
  if (r.status !== 404 && !r.ok) throw await cloudError(r);
  const lib = r.status === 404 ? { tracks: [] } : await r.json(), tomb = cloudTomb(), inLib = new Set(), batch = [];
  let added = 0, removed = 0, dirty = false;
  for (const e of lib.tracks || []) {
    if (tomb.has(e.id)) { dirty = true; continue; }
    inLib.add(e.id); const t = S.tracks.get(e.id);
    if (!t) {
      const n = { id: e.id, title: e.title || 'Sans titre', artist: e.artist || 'Artiste inconnu', aa: e.aa || e.artist || 'Artiste inconnu', album: e.album || 'Album inconnu',
        no: e.no || 0, disc: e.disc || 0, year: e.year || '', dur: e.dur || 0, size: e.size || 0, added: e.added || Date.now(), plays: 0, last: 0,
        fav: !!e.fav, skip: !!e.skip, u: e.u || 0, cover: !!e.cover, cu: !!e.cover, noCover: false, remote: true, up: true };
      S.tracks.set(n.id, n); batch.push(n); added++;
    } else {
      let ch = false;
      if (!t.up) { t.up = true; ch = true; }
      if ((e.u || 0) > (t.u || 0)) { t.fav = !!e.fav; t.skip = !!e.skip; t.u = e.u; ch = true;
        Object.assign(t, { title: e.title || t.title, artist: e.artist || t.artist, aa: e.aa || t.aa, album: e.album || t.album, no: e.no || 0, disc: e.disc || 0, year: e.year || '' }); }
      else if ((t.u || 0) > (e.u || 0)) dirty = true;
      if (ch) batch.push(t);
    }
  }
  const gone = [];
  for (const t of all()) {
    if (inLib.has(t.id)) continue;
    if (t.remote) gone.push(t.id);                          // supprimé depuis un autre appareil
    else if (t.up) { t.up = false; t.cu = false; batch.push(t); }   // le cloud ne l'a plus : à renvoyer si besoin
  }
  if (batch.length) await idbPutMany('tracks', batch);
  if (gone.length) { await deleteTracks(gone, false); removed = gone.length; }
  return { added, removed, total: inLib.size, dirty };
}
async function cloudPush() {
  const tomb = cloudTomb();
  const tracks = all().filter(t => (t.up || t.remote) && !tomb.has(t.id)).map(t => ({ id: t.id, title: t.title, artist: t.artist, aa: t.aa, album: t.album, no: t.no, disc: t.disc, year: t.year,
    dur: t.dur, size: t.size || 0, added: t.added, cover: !!t.cu, fav: !!t.fav, skip: !!t.skip, u: t.u || 0 }));
  const r = await cloudFetch('/library.json', { method: 'PUT', body: JSON.stringify({ v: 1, updated: Date.now(), tracks }), headers: { 'Content-Type': 'application/json' } });
  if (!r.ok) throw await cloudError(r);
  cloudTomb(new Set());
}
async function cloudSync(forcePush) {
  if (S.cloudBusy || !cloudBase() || !navigator.onLine) return null;
  S.cloudBusy = true;
  try { const r = await cloudPull(); if (forcePush || r.dirty) await cloudPush(); S.cloudLast = Date.now(); return r; }
  finally { S.cloudBusy = false; }
}
function cloudDirty() {
  if (!cloudBase()) return;
  clearTimeout(S.cloudT); S.cloudT = setTimeout(() => cloudSync(true).catch(() => { }), 4000);
}
async function cloudConnect() {
  let url = ($('#cloudUrl')?.value || '').trim(), token = ($('#cloudTok')?.value || '').trim();
  if (!url || !token) return toast('Renseigne l\'adresse et le mot de passe', 2800, 'err');
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  url = url.replace(/\/+$/, ''); const prev = cloudCfg();
  cloudSave({ url, token }); cloudStatus('Test de la connexion…');
  try {
    const r = await cloudFetch('/ping'); if (!r.ok) throw await cloudError(r);
    cloudStatus('Connecté ✓ — synchronisation…');
    S.cloudBusy = false; const res = await cloudSync(false);
    cloudStatus('Connecté ✓'); toast(res && res.total ? `Connecté : ${plural(res.total, 'morceau')} dans le cloud` : 'Connecté ✓ — le cloud est vide pour l\'instant', 3500);
  } catch (e) { cloudSave(prev.url ? prev : null); cloudStatus(cloudErrMsg(e)); toast(cloudErrMsg(e), 5000, 'err'); }
  render();
}
function cloudGen() {
  const ch = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', pw = Array.from(crypto.getRandomValues(new Uint8Array(28)), b => ch[b % ch.length]).join('');
  const el = $('#cloudTok'); el.type = 'text'; el.value = pw; toast('Copie ce mot de passe : tu le colleras aussi sur Cloudflare', 6000);
}
async function cloudManualSync() {
  if (S.cloudBusy) return toast('Une opération est déjà en cours', 2200);
  cloudStatus('Synchronisation…');
  try { const r = await cloudSync(true); cloudStatus('Synchronisé ✓'); toast(r ? `Synchronisé : +${r.added} · −${r.removed}` : 'Hors connexion', 2500); }
  catch (e) { cloudStatus(cloudErrMsg(e)); toast(cloudErrMsg(e), 5000, 'err'); }
  render();
}
async function cloudOff() {
  const remote = all().filter(t => t.remote).map(t => t.id);
  if (!await askConfirm('Se déconnecter du cloud ?', remote.length ? `Les ${plural(remote.length, 'morceau')} qui ne sont que dans le cloud disparaîtront de cet appareil (ils restent dans le cloud). Tes fichiers locaux ne sont pas touchés.` : 'Cet appareil ne se synchronisera plus avec le cloud. Rien n\'est supprimé.', 'Se déconnecter')) return;
  if (remote.length) await deleteTracks(remote, false);
  cloudSave(null); cloudTomb(new Set()); S.cloudMsg = ''; render(); toast('Déconnecté du cloud');
}
async function cloudUpload() {
  if (S.cloudBusy) return toast('Une opération est déjà en cours', 2200);
  S.cloudBusy = true; S.cloudStop = false; let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { }
  const upd = (m, p) => { cloudStatus(m, p); toast(m, 60000); };
  try {
    upd('Préparation de l\'envoi…', 0);
    const have = await cloudList('a/'), haveC = await cloudList('c/'), todo = [], coverTodo = [], fix = [];
    let total = 0;
    for (const t of all()) {
      if (t.remote) continue;
      const up = have.has(t.id), cu = haveC.has(t.id);
      if (t.up !== up || !!t.cu !== cu) { t.up = up; t.cu = cu; fix.push(t); }
      if (!up) { const b = await idbGet('blobs', 'a:' + t.id); if (!b) continue; t.size = b.size; total += b.size; todo.push(t); }
      if (t.cover && !cu) coverTodo.push(t);
    }
    if (fix.length) await idbPutMany('tracks', fix);
    toast('', 1); $('#toast').classList.remove('on');
    if (!todo.length && !coverTodo.length) { cloudStatus('Tout est déjà dans le cloud ✓'); toast('Tout est déjà dans le cloud ✓', 3000); await cloudPush(); return; }
    S.cloudBusy = false;
    const ok = await askConfirm('Envoyer vers le cloud ?', `${plural(todo.length, 'morceau')} (${mo(total)}) vont être envoyés. Garde l'appli ouverte et l'appareil éveillé pendant l'envoi. Si ça s'arrête, relance : ça reprend là où ça s'est arrêté.${total > 9.5e9 ? ' Attention : ça dépasse les 10 Go gratuits de Cloudflare.' : ''}`, 'Envoyer', 'ok');
    S.cloudBusy = true; if (!ok) { cloudStatus('Envoi annulé'); return; }
    let done = 0, sent = 0, fail = 0, bytes = 0, lastPush = 0; const failed = [];
    const progress = () => upd(`Envoi ${done}/${todo.length} · ${mo(bytes)} sur ${mo(total)}`, total ? bytes / total * 100 : 100);
    await cloudPool(todo, 3, async t => {
      try {
        const b = await idbGet('blobs', 'a:' + t.id); if (!b) throw new Error('fichier local introuvable');
        await cloudPut('/a/' + t.id, b, b.type || 'audio/mpeg'); t.up = true; bytes += b.size; sent++;
        await idbPut('tracks', t);
      } catch (e) { fail++; failed.push(t.title); if (e.status === 401 || e.status === 403) { S.cloudStop = true; S.cloudMsg = cloudErrMsg(e); } }
      done++; progress();
    });
    for (let i = 0; i < coverTodo.length && !S.cloudStop; i++) {
      const t = coverTodo[i]; const cb = await idbGet('blobs', 'c:' + t.id); if (!cb) continue;
      try { await cloudPut('/c/' + t.id, cb, cb.type || 'image/jpeg'); t.cu = true; await idbPut('tracks', t); } catch (e) { if (e.status === 401 || e.status === 403) S.cloudStop = true; }
      if (i % 10 === 0) upd(`Envoi des pochettes ${i}/${coverTodo.length}…`);
    }
    await cloudPush();
    const msg = S.cloudStop ? (S.cloudMsg || 'Envoi interrompu') : `Terminé : ${plural(sent, 'morceau')} envoyé${sent > 1 ? 's' : ''}${fail ? ` · ${plural(fail, 'échec')} (relance pour réessayer)` : ''}`;
    cloudStatus(msg, 100); toast(msg, 6000, fail || S.cloudStop ? 'err' : '');
  } catch (e) { cloudStatus(cloudErrMsg(e)); toast(cloudErrMsg(e), 6000, 'err'); }
  finally { S.cloudBusy = false; try { await lock?.release(); } catch { } rerender(); }
}

/* ---------- nettoyage : doublons ---------- */
const FMT = { 'audio/mpeg': 'MP3', 'audio/mp3': 'MP3', 'audio/mp4': 'M4A', 'audio/x-m4a': 'M4A', 'audio/aac': 'AAC', 'audio/flac': 'FLAC', 'audio/x-flac': 'FLAC', 'audio/wav': 'WAV', 'audio/x-wav': 'WAV', 'audio/ogg': 'OGG' };
const mo = n => (n / 1048576).toFixed(n < 1e7 ? 1 : 0) + ' Mo';
function titleKey(s) {
  return norm(s)
    .replace(/[(\[][^)\]]*\b(feat|ft|featuring|remaster|remastered|explicit|deluxe|bonus|album version)\b[^)\]]*[)\]]/g, ' ')
    .replace(/\s[-–]\s*(remaster(ed)?(\s\d{4})?|\d{4}\s*remaster(ed)?)\b.*$/, ' ')
    .replace(/\b(feat|ft)\.?\s.*$/, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
const artistKey = a => norm(a).split(/\s*(?:,|;|&|\bfeat\b\.?|\bft\b\.?|\bx\b)\s*/)[0].trim();
function dupeCandidates() {
  const g = group(all(), t => artistKey(t.artist) + '|' + titleKey(t.title)), out = [];
  for (const [k, l] of g) {
    if (l.length < 2 || k.endsWith('|')) continue;
    l.sort((a, b) => (a.dur || 0) - (b.dur || 0));
    let cl = [l[0]];
    for (let i = 1; i < l.length; i++) {
      const a = cl[cl.length - 1], b = l[i];
      if (!a.dur || !b.dur || b.dur - a.dur <= 3) cl.push(b); else { if (cl.length > 1) out.push(cl); cl = [b]; }
    }
    if (cl.length > 1) out.push(cl);
  }
  return out;
}
async function scanDupes() {
  toast('Analyse de la bibliothèque…', 60000);
  const groups = [], del = new Set();
  for (const l of dupeCandidates()) {
    const items = [];
    for (const t of l) { const b = await idbGet('blobs', 'a:' + t.id); items.push({ id: t.id, size: b?.size || t.size || 0, type: b?.type || '' }); }
    const T = x => S.tracks.get(x.id);
    items.sort((a, b) => b.size - a.size || (T(b).plays - T(a).plays) || (T(a).added - T(b).added));
    groups.push(items); items.slice(1).forEach(x => del.add(x.id));
  }
  $('#toast').classList.remove('on');
  go({ t: 'dupes', groups, del });
}
function dupesHTML(v) {
  if (!v.groups.length) return emptyHTML('check', 'Aucun doublon', 'Ta bibliothèque est propre : aucun morceau n\'apparaît en double.');
  const n = v.del.size;
  return `<p class="hint">Chaque groupe contient le même morceau en plusieurs exemplaires. La version la plus complète (la plus lourde) est gardée par défaut : touche une ligne pour changer d'avis.</p>` +
    v.groups.map(g => {
      const t0 = S.tracks.get(g[0].id);
      return `<div class="sect">${esc(t0.title)} <span class="s">· ${esc(t0.artist)}</span></div>` + g.map(x => {
        const t = S.tracks.get(x.id), off = v.del.has(x.id);
        return `<div class="crow" data-act="dupe-toggle" data-id="${x.id}"><span class="chk ${off ? 'on' : ''}">${off ? ic('check') : ''}</span><div class="cv" data-cid="${x.id}"></div>
          <div class="meta"><div class="t">${esc(t.album)}</div><div class="s">${FMT[x.type] || 'Audio'} · ${mo(x.size)} · ${fmt(t.dur)}${t.plays ? ' · ' + plural(t.plays, 'écoute') : ''}</div></div>
          <span class="tag ${off ? 'del' : 'keep'}">${off ? 'Supprimer' : 'Garder'}</span></div>`;
      }).join('');
    }).join('') +
    `<div class="stickybar"><button class="pill danger" data-act="dupe-apply" ${n ? '' : 'disabled'}>Supprimer ${plural(n, 'doublon')}</button></div>`;
}
function dupeToggle(id) {
  const v = S.view, g = v.groups.find(g => g.some(x => x.id === id)); if (!g) return;
  if (v.del.has(id)) v.del.delete(id);
  else { if (g.every(x => x.id === id || v.del.has(x.id))) return toast('Il faut garder au moins une version', 2400, 'err'); v.del.add(id); }
  rerender();
}
async function dupeApply() {
  const v = S.view, n = v.del.size; if (!n) return;
  if (!await askConfirm(`Supprimer ${plural(n, 'doublon')} ?`, 'Les copies cochées sont retirées de cet appareil (et du cloud, si elles y sont). Les écoutes et les favoris sont regroupés sur la version gardée.')) return;
  const gone = [];
  for (const g of v.groups) {
    const keep = g.filter(x => !v.del.has(x.id)), dead = g.filter(x => v.del.has(x.id)); if (!keep.length || !dead.length) continue;
    const k = S.tracks.get(keep[0].id);
    for (const x of dead) {
      const d = S.tracks.get(x.id); if (!d) continue;
      k.plays = (k.plays || 0) + (d.plays || 0); if (d.fav && !k.fav) k.u = Date.now(); k.fav = !!(k.fav || d.fav); k.last = Math.max(k.last || 0, d.last || 0);
      if (!k.cover && d.cover) { const cb = await idbGet('blobs', 'c:' + d.id); if (cb) { await idbPut('blobs', cb, 'c:' + k.id); k.cover = true; k.noCover = false; coverURLs.delete(k.id); } }
      gone.push(d.id);
    }
    await idbPut('tracks', k);
  }
  await deleteTracks(gone);
  S.view = S.history.pop() || { t: 'settings' }; render(); toast(`${plural(gone.length, 'doublon')} supprimé${gone.length > 1 ? 's' : ''}`);
}

/* ---------- nettoyage : interludes / morceaux désactivés ---------- */
const SKIP_RE = /\b(intro|interlude|interludes|outro|skit|prelude|prologue|epilogue|intermede)\b/;
const skipReason = (t, thr = 90) => SKIP_RE.test(norm(t.title)) ? 'Titre' : (t.dur && t.dur < thr ? 'Court · ' + fmt(t.dur) : '');
function scanSkips() {
  go({ t: 'skips', thr: 90, sel: new Set(all().filter(t => t.skip || skipReason(t, 90)).map(t => t.id)) });
}
const skipChanges = v => all().filter(t => !!t.skip !== v.sel.has(t.id) && (v.sel.has(t.id) || t.skip)).length;
function skipsHTML(v, lib) {
  const l = lib.filter(t => t.skip || skipReason(t, v.thr)).sort((a, b) => coll.compare(a.aa, b.aa) || byAlbum(a, b));
  const chips = `<div class="chips"><span class="s">Considérer comme court :</span>${[60, 90, 120, 180].map(x => `<button class="chip ${x === v.thr ? 'on' : ''}" data-act="skip-thr" data-v="${x}">moins de ${x} s</button>`).join('')}</div>`;
  const hint = `<p class="hint">Les morceaux cochés sont désactivés : ils sont sautés en lecture, en aléatoire et dans les mixes, mais restent dans ta bibliothèque. Les titres contenant « intro », « interlude », « outro » ou « skit » et les morceaux très courts sont repérés automatiquement : décoche ceux que tu veux garder.</p>`;
  if (!l.length) return hint + chips + emptyHTML('check', 'Rien à signaler', 'Aucun interlude détecté. Essaie d\'allonger la durée ci-dessus.');
  let html = hint + chips, last = '';
  for (const t of l) {
    const k = albumKey(t); if (k !== last) { last = k; html += `<div class="sect">${esc(t.aa)} <span class="s">· ${esc(t.album)}</span></div>`; }
    const on = v.sel.has(t.id), why = skipReason(t, v.thr);
    html += `<div class="crow" data-act="skip-toggle" data-id="${t.id}"><span class="chk ${on ? 'on' : ''}">${on ? ic('check') : ''}</span><div class="cv" data-cid="${t.id}"></div>
      <div class="meta"><div class="t">${esc(t.title)}</div><div class="s">${esc(why || 'Désactivé à la main')}${t.dur && !why.startsWith('Court') ? ' · ' + fmt(t.dur) : ''}</div></div>
      <span class="tag ${on ? 'del' : ''}">${on ? 'Désactivé' : 'Actif'}</span></div>`;
  }
  const n = skipChanges(v);
  return html + `<div class="stickybar"><button class="pill" data-act="skip-apply" ${n ? '' : 'disabled'}>Appliquer${n ? ' (' + plural(n, 'changement') + ')' : ''}</button></div>`;
}
function skipToggle(id) { const v = S.view; v.sel.has(id) ? v.sel.delete(id) : v.sel.add(id); rerender(); }
function skipThr(x) {
  const v = S.view, cand = th => new Set(all().filter(t => skipReason(t, th)).map(t => t.id)), a = cand(v.thr), b = cand(x);
  b.forEach(id => { if (!a.has(id)) v.sel.add(id); });
  a.forEach(id => { if (!b.has(id) && !S.tracks.get(id).skip) v.sel.delete(id); });
  v.thr = x; rerender();
}
async function skipApply() {
  const v = S.view; let on = 0, off = 0;
  for (const t of all()) { const want = v.sel.has(t.id); if (!!t.skip !== want && (want || t.skip)) { t.skip = want; t.u = Date.now(); want ? on++ : off++; await idbPut('tracks', t); } }
  if (on || off) cloudDirty();
  S.view = S.history.pop() || { t: 'settings' }; render();
  toast(on || off ? `${on ? plural(on, 'morceau') + ' désactivé' + (on > 1 ? 's' : '') : ''}${on && off ? ' · ' : ''}${off ? plural(off, 'morceau') + ' réactivé' + (off > 1 ? 's' : '') : ''}` : 'Aucun changement', 3000);
}

async function relyrics() {
  const none = (await idbAll('lyrics')).filter(l => l.none); for (const l of none) await idbDel('lyrics', l.id);
  toast(none.length ? `${none.length} morceau${none.length > 1 ? 'x' : ''} sera${none.length > 1 ? 'ont' : ''} réessayé${none.length > 1 ? 's' : ''} à la prochaine lecture` : 'Rien à réessayer', 3000);
}
async function wipeAll() {
  if (!await askConfirm('Tout supprimer ?', 'Tous les morceaux, pochettes et paroles seront effacés de cet appareil.' + (cloudBase() ? ' Le cloud n\'est pas touché : ta bibliothèque pourra s\'y resynchroniser.' : ' Cette action est définitive.'), 'Tout supprimer')) return;
  audio.pause(); audio.removeAttribute('src'); S.queue = []; S.qi = -1; $('#mini').hidden = true; closeFull();
  for (const st of ['tracks', 'blobs', 'lyrics']) await tx(st, 'readwrite', s => s.clear());
  S.tracks.clear(); coverURLs.clear(); render(); toast('Bibliothèque vidée');
}
function openFull() { if (!cur()) return; $('#full').hidden = false; applyLyricsMode(); }
function closeFull() { $('#full').hidden = true; }

/* ---------- événements ---------- */
function bind() {
  $$('[data-ic]').forEach(b => b.innerHTML = ic(b.dataset.ic, b.dataset.cls || 'sv'));
  // déverrouille l'audio sur iOS au premier toucher
  const unlock = () => { audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='; audio.play().catch(() => { }); window.removeEventListener('pointerdown', unlock); };
  window.addEventListener('pointerdown', unlock);

  $('#addBtn').onclick = () => $('#file').click();
  if (IS_IOS) $('#folder').remove();
  $('#file').onchange = e => { importFiles(e.target.files); e.target.value = ''; };
  const fo = $('#folder'); if (fo) fo.onchange = e => { importFiles(e.target.files); e.target.value = ''; };
  $('#back').onclick = () => { S.view = S.history.pop() || { t: 'songs' }; render(); };
  $('#search').oninput = e => { S.query = e.target.value; render(); };
  $$('#tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));

  $('#main').addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return; const a = el.dataset.act;
    if (a === 'play') { const sid = S.listIds[+el.dataset.i]; const ids = S.listIds.filter(id => id === sid || playable(id)); playList(ids, ids.indexOf(sid)); }
    else if (a === 'playall') playAll(false);
    else if (a === 'shuffleall') playAll(true);
    else if (a === 'more') { e.stopPropagation(); const t = S.tracks.get(el.dataset.id); if (t) openSheet(t); }
    else if (a === 'artist') go({ t: 'artist', key: el.dataset.key });
    else if (a === 'album') go({ t: 'album', key: el.dataset.key, title: '' });
    else if (a === 'mix') { const m = MIXES.find(x => x.k === el.dataset.key); go({ t: 'mix', title: m.n, ids: m.f(all().filter(t => !t.skip)).map(t => t.id) }); }
    else if (a === 'add') $('#file').click();
    else if (a === 'addfolder') $('#folder')?.click();
    else if (a === 'theme') setTheme(el.dataset.k);
    else if (a === 'recovers') { all().forEach(t => { if (!t.cover) { t.noCover = false; idbPut('tracks', t); } }); toast(navigator.onLine ? 'Recherche des pochettes…' : 'Pas de connexion internet', 2500, navigator.onLine ? '' : 'err'); fetchCovers(); }
    else if (a === 'relyrics') relyrics();
    else if (a === 'wipe') wipeAll();
    else if (a === 'scan-dupes') scanDupes();
    else if (a === 'dupe-toggle') dupeToggle(el.dataset.id);
    else if (a === 'dupe-apply') dupeApply();
    else if (a === 'scan-skips') scanSkips();
    else if (a === 'skip-toggle') skipToggle(el.dataset.id);
    else if (a === 'skip-thr') skipThr(+el.dataset.v);
    else if (a === 'skip-apply') skipApply();
    else if (a === 'cloud-connect') cloudConnect();
    else if (a === 'cloud-gen') cloudGen();
    else if (a === 'cloud-sync') cloudManualSync();
    else if (a === 'cloud-upload') cloudUpload();
    else if (a === 'cloud-off') cloudOff();
    else if (a === 'sink-pick') audioOutPick();
    else if (a === 'sink-reset') audioOutReset();
    else if (a === 'free-local') freeLocal();
    else if (a === 'fix-online') fixOnline();
    else if (a === 'regroup') regroupArtists();
  });
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') $('#sheet').hidden = true; const b = e.target.closest('[data-s]'); if (b) sheetAction(b.dataset.s); });

  $('#mini').addEventListener('click', e => { if (!e.target.closest('button')) openFull(); });
  $('#mpp').onclick = $('#pp').onclick = () => { if (!audio.src) return; audio.paused ? audio.play() : audio.pause(); };
  $('#mnext').onclick = $('#next').onclick = () => next(false);
  $('#prev').onclick = $('#mprev').onclick = prev; $('#shuf').onclick = toggleShuffle;
  $('#rep').onclick = () => { S.repeat = { off: 'all', all: 'one', one: 'off' }[S.repeat]; updateCtrl(); };
  $('#closeFull').onclick = closeFull;
  $('#lyrBtn').onclick = () => { S.showLyrics = !S.showLyrics; applyLyricsMode(); };
  $('#favBtn').onclick = async () => { const t = cur(); if (!t) return; t.fav = !t.fav; t.u = Date.now(); await idbPut('tracks', t); cloudDirty(); updateCtrl(); };
  $('#vol').oninput = e => audio.volume = e.target.value / 100;
  const sk = $('#seek');
  sk.addEventListener('input', () => { S.seeking = true; $('#cur').textContent = fmt(sk.value / 1000 * (audio.duration || 0)); });
  sk.addEventListener('change', () => { if (audio.duration) audio.currentTime = sk.value / 1000 * audio.duration; S.seeking = false; });
  const ly = $('#lyrics');
  ['touchstart', 'wheel', 'mousedown'].forEach(ev => ly.addEventListener(ev, () => S.userScroll = Date.now(), { passive: true }));
  ly.addEventListener('click', e => { const p = e.target.closest('.ln'); if (p && S.lyrics?.synced) { audio.currentTime = S.lyrics.synced[+p.dataset.i].s; S.userScroll = 0; } });

  document.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range') return;
    if (e.code === 'Space') { e.preventDefault(); if (audio.src) audio.paused ? audio.play() : audio.pause(); }
    else if (e.code === 'ArrowRight' && e.shiftKey) next(false); else if (e.code === 'ArrowLeft' && e.shiftKey) prev();
    else if (e.key === '/' && !$('#searchbar').hidden) { e.preventDefault(); $('#search').focus(); }
    else if (e.key === 'Enter' && $('#full').hidden && $('#sheet').hidden && !e.target.closest('button,[data-act]')) openFull();
    else if (e.key === 'Escape') { if (!$('#sheet').hidden) $('#sheet').hidden = true; else closeFull(); }
  });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer?.files?.length) importFiles(e.dataTransfer.files); });
  window.addEventListener('online', () => { fetchCovers(); const t = cur(); if (t && !S.lyrics) loadLyrics(t); });

  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    const set = (a, f) => { try { ms.setActionHandler(a, f); } catch { } };
    set('play', () => audio.play()); set('pause', () => audio.pause());
    set('previoustrack', prev); set('nexttrack', () => next(false));
    set('seekto', d => { audio.currentTime = d.seekTime; });
    set('seekbackward', () => audio.currentTime -= 10); set('seekforward', () => audio.currentTime += 10);
    let lp = 0; audio.addEventListener('timeupdate', () => { const n = Date.now(); if (n - lp < 1000 || !isFinite(audio.duration)) return; lp = n; try { ms.setPositionState({ duration: audio.duration, position: audio.currentTime, playbackRate: audio.playbackRate }); } catch { } });
  }
}

/* ---------- démarrage ---------- */
(async function init() {
  try { db = await openDB(); } catch (e) { document.body.innerHTML = '<p style="padding:30px">Le stockage local est indisponible (navigation privée ?).</p>'; return; }
  for (const t of await idbAll('tracks')) S.tracks.set(t.id, t);
  bind(); setTheme(curTheme(), false); render(); updateCtrl();
  { const sk = sinkCfg(); if (sk && typeof audio.setSinkId === 'function') audio.setSinkId(sk.id).catch(() => toast('Sortie audio introuvable : sortie par défaut utilisée', 3500, 'err')); }
  if (cloudBase()) cloudSync(false).then(() => rerender()).catch(() => { });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cloudBase() && Date.now() - (S.cloudLast || 0) > 120000) cloudSync(false).then(() => rerender()).catch(() => { }); });
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  fetchCovers();
})();
