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
function askConfirm(title, text, okLabel = 'Supprimer') {
  return new Promise(res => {
    const p = $('#sheetPanel');
    p.innerHTML = `<div class="hd"><div class="t">${esc(title)}</div><p>${esc(text)}</p></div>
      <button class="danger" data-c="1">${esc(okLabel)}</button><button class="cancel" data-c="0">Annuler</button>`;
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
  const b = await idbGet('blobs', 'c:' + t.id); if (!b) return null;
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
  let added = 0, n = 0;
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
        year: tags.year || '', dur: await getDur(f), added: Date.now(), plays: 0, last: 0, fav: false, cover: false, noCover: false
      };
      t.aa = (typeof g('TPE2') === 'string' && g('TPE2').trim()) || t.artist;
      const blob = f.type ? f : new Blob([f], { type: MIME[ext] || 'audio/mpeg' });
      await idbPut('blobs', blob, 'a:' + id);
      if (tags.picture) {
        const cb = new Blob([new Uint8Array(tags.picture.data)], { type: tags.picture.format || 'image/jpeg' });
        await idbPut('blobs', cb, 'c:' + id); t.cover = true;
      }
      await idbPut('tracks', t); S.tracks.set(id, t); added++;
    } catch (e) { console.error(e); }
  }
  toast(added ? `${added} morceau${added > 1 ? 'x' : ''} ajouté${added > 1 ? 's' : ''}` : 'Déjà dans la bibliothèque');
  render(); fetchCovers();
}

/* pochettes manquantes via iTunes (gratuit, sans clé) */
async function itunesCover(t) {
  try {
    const term = encodeURIComponent(t.aa + ' ' + t.album);
    const r = await fetch(`https://itunes.apple.com/search?term=${term}&entity=album&limit=1`);
    const res = (await r.json()).results?.[0]; if (!res?.artworkUrl100) return null;
    const a = norm(res.artistName), b = norm(t.aa); if (!(a.includes(b) || b.includes(a))) return null;
    const ir = await fetch(res.artworkUrl100.replace('100x100bb', '600x600bb')); if (!ir.ok) return null;
    return await ir.blob();
  } catch { return null; }
}
let fetchingCovers = false;
async function fetchCovers() {
  if (fetchingCovers || !navigator.onLine) return; fetchingCovers = true;
  try {
    const groups = new Map();
    for (const t of all()) if (!t.cover && !t.noCover) { const k = t.aa + '\u0001' + t.album; (groups.get(k) || groups.set(k, []).get(k)).push(t); }
    for (const list of groups.values()) {
      const t0 = list[0], known = t0.aa !== 'Artiste inconnu' && t0.album !== 'Album inconnu';
      const blob = known ? await itunesCover(t0) : null;
      for (const t of list) { if (blob) { await idbPut('blobs', blob, 'c:' + t.id); t.cover = true; } else t.noCover = true; await idbPut('tracks', t); }
    }
  } finally { fetchingCovers = false; render(); }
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
  if (!blob) return toast('Fichier introuvable');
  if (curURL) URL.revokeObjectURL(curURL);
  curURL = URL.createObjectURL(blob); audio.src = curURL;
  audio.play().catch(e => console.warn(e));
  S.lyrics = null; updateNow(); loadLyrics(t);
}
function next(auto) {
  if (!S.queue.length) return;
  if (auto && S.repeat === 'one') { audio.currentTime = 0; audio.play(); return; }
  let i = S.qi + 1;
  if (i >= S.queue.length) { if (S.repeat === 'all' || !auto) i = 0; else { audio.pause(); return; } }
  playIndex(i);
}
function prev() {
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  let i = S.qi - 1; if (i < 0) i = S.repeat === 'all' ? S.queue.length - 1 : 0; playIndex(i);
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
const tabOf = v => ({ songs: 'songs', artists: 'artists', artist: 'artists', albums: 'albums', album: 'albums', mixes: 'mixes', mix: 'mixes', settings: 'settings' }[v.t]);
const emptyHTML = (ico, h, p, btn) => `<div class="empty"><div class="ico">${ic(ico)}</div><h2>${h}</h2><p>${p}</p>${btn || ''}</div>`;
const themeCard = t => `<button class="tcard" data-theme="${t.k}" data-act="theme" data-k="${t.k}" aria-pressed="${t.k === curTheme()}" aria-label="Thème ${esc(t.n)}">
  <span class="tc-mock"><span class="tc-panel"><b></b><b></b></span><span class="tc-pill"></span></span>
  <span class="tc-name">${esc(t.n)}</span><span class="tc-check">${ic('check')}</span></button>`;
function settingsHTML() {
  const lib = all(), tot = lib.reduce((a, t) => a + (t.dur || 0), 0), h = Math.floor(tot / 3600), m = Math.round(tot % 3600 / 60);
  const nArt = new Set(lib.map(t => t.aa)).size, nAlb = new Set(lib.map(albumKey)).size, nCov = lib.filter(t => t.cover).length;
  const themes = THEME_CATS.map(c => `<h4>${c.n}</h4><div class="tgrid">${THEMES.filter(t => t.c === c.c).map(themeCard).join('')}</div>`).join('');
  return `<section class="set"><h3>Apparence</h3><p class="hint">Choisis un thème : il s'applique tout de suite à toute l'appli et reste enregistré.</p>${themes}</section>
  <section class="set"><h3>Bibliothèque</h3><div class="set-card">
    <div class="kv"><span>Morceaux</span><span>${lib.length}</span></div>
    <div class="kv"><span>Artistes · Albums</span><span>${nArt} · ${nAlb}</span></div>
    <div class="kv"><span>Durée totale</span><span>${h ? h + ' h ' : ''}${m} min</span></div>
    <div class="kv"><span>Stockage utilisé</span><span id="storage">…</span></div>
    <div class="set-actions"><button class="pill" data-act="add">${ic('plus')}Ajouter des fichiers</button>${IS_IOS ? '' : '<button class="pill alt" data-act="addfolder">Ajouter un dossier</button>'}</div></div></section>
  <section class="set"><h3>Pochettes et paroles</h3><div class="set-card">
    <div class="kv"><span>Morceaux avec pochette</span><span>${nCov} / ${lib.length}</span></div>
    <div class="set-actions"><button class="pill alt" data-act="recovers">Chercher les pochettes manquantes</button><button class="pill alt" data-act="relyrics">Rechercher les paroles introuvables</button></div></div></section>
  <section class="set desk-only"><h3>Raccourcis clavier</h3><div class="set-card">
    <div class="kv"><span>Lecture / pause</span><span><span class="kbd">Espace</span></span></div>
    <div class="kv"><span>Morceau suivant / précédent</span><span><span class="kbd">Maj</span> + <span class="kbd">→</span> / <span class="kbd">←</span></span></div>
    <div class="kv"><span>Rechercher</span><span><span class="kbd">/</span></span></div>
    <div class="kv"><span>Afficher le lecteur</span><span><span class="kbd">Entrée</span></span></div></div></section>
  <section class="set"><h3>Zone sensible</h3><div class="set-card"><div class="set-actions"><button class="pill danger" data-act="wipe">Tout supprimer</button></div></div>
    <p class="hint" style="margin-top:10px">Efface tous les morceaux, pochettes et paroles de cet appareil. Tes fichiers d'origine ne sont pas touchés.</p></section>`;
}
const byTitle = (a, b) => coll.compare(a.title, b.title);
const byAlbum = (a, b) => coll.compare(a.album, b.album) || (a.disc - b.disc) || (a.no - b.no) || byTitle(a, b);
function group(list, key) { const m = new Map(); for (const t of list) { const k = key(t); (m.get(k) || m.set(k, []).get(k)).push(t); } return m; }
const covT = list => (list.find(t => t.cover) || list[0]).id;
const albumKey = t => t.aa + '\u0001' + t.album;

function rowHTML(t, i) {
  return `<div class="row" data-act="play" data-i="${i}" data-id="${t.id}"><div class="cv" data-cid="${t.id}"></div>
  <div class="meta"><div class="t">${esc(t.title)}</div><div class="s">${esc(t.artist)}<span class="sepalb"> · ${esc(t.album)}</span></div></div>
  <div class="al">${esc(t.album)}</div><div class="d">${t.dur ? fmt(t.dur) : ''}</div><button class="more" data-act="more" data-id="${t.id}" aria-label="Options">${ic('more', 'f')}</button></div>`;
}
const listHTML = l => l.map((t, i) => rowHTML(t, i)).join('');
const btnsHTML = '<div class="btns"><button class="pill" data-act="playall">▶ Lire</button><button class="pill alt" data-act="shuffleall">Aléatoire</button></div>';
const hero = (title, sub, tid) => `<div class="hero"><div class="cv big" data-cid="${tid}"></div><div><h2>${esc(title)}</h2><p>${esc(sub)}</p>${btnsHTML}</div></div>`;
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

function render() {
  const v = S.view, q = norm(S.query), main = $('#main'); let html = '', ids = [];
  const lib = all(), match = t => !q || norm(t.title + ' ' + t.artist + ' ' + t.album).includes(q);
  const titles = { songs: 'Morceaux', artists: 'Artistes', albums: 'Albums', mixes: 'Mixes', settings: 'Réglages' };
  $('#title').textContent = titles[v.t] || v.title || '';
  $('#back').hidden = !['artist', 'album', 'mix'].includes(v.t);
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
  }
  main.innerHTML = html; S.listIds = ids; hydrate(); markPlaying();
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
  <button data-s="artist">Voir l'artiste</button><button data-s="album">Voir l'album</button>
  <button class="danger" data-s="del">Supprimer de la bibliothèque</button>`;
  p.dataset.id = t.id; $('#sheet').hidden = false;
}
async function sheetAction(a) {
  const t = S.tracks.get($('#sheetPanel').dataset.id); $('#sheet').hidden = true; if (!t) return;
  if (a === 'next' || a === 'queue') {
    if (!S.queue.length) return playList([t.id]);
    S.queue = S.queue.filter((x, i) => x !== t.id || i === S.qi); const at = a === 'next' ? S.qi + 1 : S.queue.length;
    S.queue.splice(at, 0, t.id); toast(a === 'next' ? 'Lecture ensuite' : 'Ajouté à la file');
  } else if (a === 'fav') { t.fav = !t.fav; await idbPut('tracks', t); updateCtrl(); toast(t.fav ? 'Ajouté aux favoris' : 'Retiré des favoris'); }
  else if (a === 'artist') { closeFull(); go({ t: 'artist', key: t.aa }); }
  else if (a === 'album') { closeFull(); go({ t: 'album', key: albumKey(t) }); }
  else if (a === 'del') {
    if (!await askConfirm('Supprimer ce morceau ?', `« ${t.title} » sera retiré de la bibliothèque de cet appareil.`)) return;
    await idbDel('tracks', t.id); await idbDel('blobs', 'a:' + t.id); await idbDel('blobs', 'c:' + t.id); await idbDel('lyrics', t.id);
    S.tracks.delete(t.id); render(); toast('Supprimé');
  }
}
async function relyrics() {
  const none = (await idbAll('lyrics')).filter(l => l.none); for (const l of none) await idbDel('lyrics', l.id);
  toast(none.length ? `${none.length} morceau${none.length > 1 ? 'x' : ''} sera${none.length > 1 ? 'ont' : ''} réessayé${none.length > 1 ? 's' : ''} à la prochaine lecture` : 'Rien à réessayer', 3000);
}
async function wipeAll() {
  if (!await askConfirm('Tout supprimer ?', 'Tous les morceaux, pochettes et paroles seront effacés de cet appareil. Cette action est définitive.', 'Tout supprimer')) return;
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
    if (a === 'play') playList(S.listIds, +el.dataset.i);
    else if (a === 'playall') playList(S.listIds, 0);
    else if (a === 'shuffleall') playList(S.listIds, 0, true);
    else if (a === 'more') { e.stopPropagation(); const t = S.tracks.get(el.dataset.id); if (t) openSheet(t); }
    else if (a === 'artist') go({ t: 'artist', key: el.dataset.key });
    else if (a === 'album') go({ t: 'album', key: el.dataset.key, title: '' });
    else if (a === 'mix') { const m = MIXES.find(x => x.k === el.dataset.key); go({ t: 'mix', title: m.n, ids: m.f(all()).map(t => t.id) }); }
    else if (a === 'add') $('#file').click();
    else if (a === 'addfolder') $('#folder')?.click();
    else if (a === 'theme') setTheme(el.dataset.k);
    else if (a === 'recovers') { all().forEach(t => { if (!t.cover) { t.noCover = false; idbPut('tracks', t); } }); toast(navigator.onLine ? 'Recherche des pochettes…' : 'Pas de connexion internet', 2500, navigator.onLine ? '' : 'err'); fetchCovers(); }
    else if (a === 'relyrics') relyrics();
    else if (a === 'wipe') wipeAll();
  });
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') $('#sheet').hidden = true; const b = e.target.closest('[data-s]'); if (b) sheetAction(b.dataset.s); });

  $('#mini').addEventListener('click', e => { if (!e.target.closest('button')) openFull(); });
  $('#mpp').onclick = $('#pp').onclick = () => { if (!audio.src) return; audio.paused ? audio.play() : audio.pause(); };
  $('#mnext').onclick = $('#next').onclick = () => next(false);
  $('#prev').onclick = $('#mprev').onclick = prev; $('#shuf').onclick = toggleShuffle;
  $('#rep').onclick = () => { S.repeat = { off: 'all', all: 'one', one: 'off' }[S.repeat]; updateCtrl(); };
  $('#closeFull').onclick = closeFull;
  $('#lyrBtn').onclick = () => { S.showLyrics = !S.showLyrics; applyLyricsMode(); };
  $('#favBtn').onclick = async () => { const t = cur(); if (!t) return; t.fav = !t.fav; await idbPut('tracks', t); updateCtrl(); };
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
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  fetchCovers();
})();
