'use strict';
if (window.__TAURI__) try { navigator.serviceWorker && navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())); window.caches && caches.keys().then(ks => ks.forEach(k => caches.delete(k))); } catch { }
const T = window.__TAURI__;
const LIB = 'bibliotheque\\';
const MUS = 'musique\\';
const src = p => (T && T.core && T.core.convertFileSrc) ? T.core.convertFileSrc(p) : p;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
};
const opts = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('');
const head = (title, sub, tools = '') => `<header class="head"><h1>${esc(title)}</h1><span class="count" id="cnt">${sub}</span>${tools ? `<div class="tools">${tools}</div>` : ''}</header>`;

const ICON = {
  play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  next: 'M6 6l8.5 6L6 18zM16 6h2v12h-2z', prev: 'M18 6l-8.5 6L18 18zM6 6h2v12H6z',
  shuffle: 'M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z',
  repeat: 'M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z',
  repeat1: 'M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z',
  lyrics: 'M6 17h3l2-4V7H5v6h3zm8 0h3l2-4V7h-6v6h3z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z'
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const playBtns = `<button class="btn" data-playview="0">${ic('play')} Lire</button><button class="btn alt" data-playview="1">${ic('shuffle')} Aléatoire</button>`;
const KIND = { album: 'Album', ep: 'EP', single: 'Single', compile: 'Compilation' };
const THEMES = { nuit: ['Nuit', '#0e0f13', '#1ed760'], oled: ['Noir OLED', '#000', '#fff'], clair: ['Clair', '#f6f7f9', '#e5484d'], ocean: ['Océan', '#081a24', '#3ec6e0'], violet: ['Violet', '#120d1d', '#b18cff'] };

const CFG = Object.assign({ theme: 'nuit', hideDups: true, shuffleNoInterludes: true, sort: 'title', albumSort: 'artist' }, store.get('cfg', {}));
const saveCfg = () => store.set('cfg', CFG);
const plays = store.get('plays', {});
const L = { tracks: [], byId: new Map(), albums: [], albumMap: new Map(), artists: [], artistMap: new Map() };
const P = { queue: [], base: [], i: -1, shuffle: store.get('shuffle', false), repeat: store.get('repeat', 'off'), counted: false };
const audio = $('#audio');
let view = { name: null }, hist = [], lyr = null, lyrCur = -1;

/* ---------- Bibliothèque ---------- */
async function loadLibrary() {
  const r = await fetch(src(LIB + 'library.json'), { cache: 'no-store' });
  const data = await r.json();
  const tracks = data.tracks.filter(t => !(CFG.hideDups && t.dup));
  const al = new Map(), ar = new Map();
  for (const t of tracks) {
    t.artists = Array.isArray(t.artists) && t.artists.length ? t.artists : [t.artist];
    t.coverUrl = t.cover ? src(LIB + 'covers\\' + t.cover) : '';
    t.n = norm(t.title + ' ' + t.artists.join(' ') + ' ' + (t.album || ''));
    if (t.album) {
      const k = norm(t.album) + '|' + norm(t.albumArtist || t.artist);
      let a = al.get(k);
      if (!a) al.set(k, a = { key: k, title: t.album, artist: t.albumArtist || t.artist, year: t.year, kind: t.kind, genre: t.genre, coverUrl: t.coverUrl, tracks: [] });
      a.tracks.push(t); t.albumKey = k;
    }
    const ak = norm(t.artist);
    let x = ar.get(ak);
    if (!x) ar.set(ak, x = { key: ak, name: t.artist, photo: '', tracks: [], albums: new Set() });
    x.tracks.push(t);
    if (t.artistId && !x.photo) x.photo = src(LIB + 'artists\\' + t.artistId + '.jpg');
    if (t.albumKey) x.albums.add(t.albumKey);
  }
  L.tracks = tracks; L.byId = new Map(tracks.map(t => [t.id, t]));
  L.albums = [...al.values()]; L.albums.forEach(a => a.tracks.sort((x, y) => (x.track || 99) - (y.track || 99)));
  L.albumMap = al;
  L.artists = [...ar.values()].sort((a, b) => norm(a.name).localeCompare(norm(b.name)));
  L.artistMap = ar;
}

/* ---------- Affichage ---------- */
const sorters = {
  title: (a, b) => norm(a.title).localeCompare(norm(b.title)),
  artist: (a, b) => norm(a.artist).localeCompare(norm(b.artist)) || norm(a.title).localeCompare(norm(b.title)),
  added: (a, b) => (b.added || '').localeCompare(a.added || ''),
  year: (a, b) => (b.year || 0) - (a.year || 0),
  plays: (a, b) => (plays[b.id] || 0) - (plays[a.id] || 0)
};
const img = u => u ? `<img class="thumb" loading="lazy" src="${u}" alt="">` : `<div class="thumb"></div>`;
const rowHTML = (t, i, num) => `<div class="row" data-id="${t.id}" data-i="${i}"><span class="rsel" data-sel="${t.id}" title="Sélectionner"></span>${num ? `<span class="num">${t.track || ''}</span>` : img(t.coverUrl)}<div class="meta"><div class="t1">${esc(t.title)}</div><div class="t2">${artistLinks(t)}</div></div><div class="alb">${num ? '' : esc(t.album || '')}</div><button class="icon sm like${likes.has(t.id) ? ' on' : ''}" data-like="${t.id}" title="J'aime">${ic(likes.has(t.id) ? 'heart' : 'heartO')}</button><div class="dur">${fmt(t.duration)}</div><button class="icon sm" data-more="${t.id}" title="Plus">${ic('more')}</button></div>`;
const cardAlbum = a => `<div class="card" data-album="${esc(a.key)}"><img loading="lazy" src="${a.coverUrl}" alt=""><div class="t1">${esc(a.title)}</div><div class="t2">${esc(a.artist)}${a.year ? ' · ' + a.year : ''}</div></div>`;
const avatar = x => `<div class="avatar"><span>${esc(((x.name || '?').trim()[0] || '?').toUpperCase())}</span>${x.photo ? `<img loading="lazy" src="${x.photo}" alt="" onerror="this.remove()">` : ''}</div>`;
const tog = (k, label) => `<label class="item"><span>${label}</span><input type="checkbox" class="sw" data-cfg="${k}"${CFG[k] ? ' checked' : ''}></label>`;

function vSongs(m) {
  m.innerHTML = head('Morceaux', '', `<input id="q" type="search" placeholder="Rechercher un titre, un artiste, un album…"><select id="sort">${opts({ title: 'Titre A-Z', artist: 'Artiste', added: 'Ajouts récents', year: 'Année', plays: 'Plus écoutés' }, CFG.sort)}</select>${playBtns}`) + `<div id="list" class="list"></div>`;
  const draw = () => {
    const q = norm($('#q').value).split(/\s+/).filter(Boolean);
    view.list = L.tracks.filter(t => q.every(w => t.n.includes(w))).sort(sorters[CFG.sort]);
    $('#cnt').textContent = view.list.length + ' titres';
    $('#list').innerHTML = view.list.map((t, i) => rowHTML(t, i)).join('');
    markPlaying();
  };
  $('#q').oninput = draw;
  $('#sort').onchange = e => { CFG.sort = e.target.value; saveCfg(); draw(); };
  draw();
}
function vAlbums(m) {
  m.innerHTML = head('Albums', L.albums.length + ' albums', `<select id="asort">${opts({ artist: 'Artiste', title: 'Titre A-Z', year: 'Plus récents' }, CFG.albumSort)}</select>`) + `<div id="grid" class="grid"></div>`;
  const draw = () => {
    const s = CFG.albumSort;
    const a = [...L.albums].sort(s === 'title' ? (x, y) => norm(x.title).localeCompare(norm(y.title)) : s === 'year' ? (x, y) => (y.year || 0) - (x.year || 0) : (x, y) => norm(x.artist).localeCompare(norm(y.artist)) || (x.year || 0) - (y.year || 0));
    $('#grid').innerHTML = a.map(cardAlbum).join('');
  };
  $('#asort').onchange = e => { CFG.albumSort = e.target.value; saveCfg(); draw(); };
  draw();
}
function vAlbum(m, key) {
  const a = L.albumMap.get(key); if (!a) return go('albums', null, false);
  view.list = a.tracks;
  const art = L.artistMap.has(norm(a.artist)) ? `<a data-artist="${esc(norm(a.artist))}">${esc(a.artist)}</a>` : esc(a.artist);
  m.innerHTML = `<button class="back">‹ Retour</button><section class="hero"><img src="${a.coverUrl}" alt=""><div><div class="kind">${KIND[a.kind] || 'Album'}</div><h1>${esc(a.title)}</h1><div class="sub">${art}${a.year ? ' · ' + a.year : ''}${a.genre ? ' · ' + esc(a.genre) : ''} · ${a.tracks.length} titre${a.tracks.length > 1 ? 's' : ''}</div><div class="tools">${playBtns}</div></div></section><div class="list">${a.tracks.map((t, i) => rowHTML(t, i, true)).join('')}</div>`;
}
function vArtists(m) {
  m.innerHTML = head('Artistes', L.artists.length + ' artistes', `<input id="q" type="search" placeholder="Rechercher un artiste…">`) + `<div id="grid" class="grid"></div>`;
  const draw = () => {
    const q = norm($('#q').value);
    $('#grid').innerHTML = L.artists.filter(x => norm(x.name).includes(q)).map(x => `<div class="card art" data-artist="${esc(x.key)}">${avatar(x)}<div class="t1">${esc(x.name)}</div><div class="t2">${x.tracks.length} titre${x.tracks.length > 1 ? 's' : ''}</div></div>`).join('');
  };
  $('#q').oninput = draw; draw();
}
function vArtist(m, key) {
  const x = L.artistMap.get(key); if (!x) return go('artists', null, false);
  const albs = [...x.albums].map(k => L.albumMap.get(k)).filter(Boolean).sort((a, b) => (b.year || 0) - (a.year || 0));
  const big = albs.filter(a => a.kind !== 'single'), singles = albs.filter(a => a.kind === 'single');
  const tr = [...x.tracks].sort((a, b) => (plays[b.id] || 0) - (plays[a.id] || 0) || norm(a.title).localeCompare(norm(b.title)));
  view.list = tr;
  m.innerHTML = `<button class="back">‹ Retour</button><section class="hero">${avatar(x)}<div><div class="kind">Artiste</div><h1>${esc(x.name)}</h1><div class="sub">${tr.length} titre${tr.length > 1 ? 's' : ''} · ${albs.length} sortie${albs.length > 1 ? 's' : ''}</div><div class="tools">${playBtns}</div></div></section>`
    + (big.length ? `<h2>Albums et EP</h2><div class="grid">${big.map(cardAlbum).join('')}</div>` : '')
    + (singles.length ? `<h2>Singles</h2><div class="grid">${singles.map(cardAlbum).join('')}</div>` : '')
    + `<h2>Titres</h2><div class="list">${tr.map((t, i) => rowHTML(t, i)).join('')}</div>`;
}
function vSettings(m) {
  m.innerHTML = head('Réglages', '') + `<section class="set">
    <h2>Apparence</h2><button class="item" data-go="themes"><span>Thèmes</span><span class="t2">${(THEMES[CFG.theme] || [''])[0]} ›</span></button>
    <h2>Lecture</h2>${tog('shuffleNoInterludes', 'Exclure les intros et interludes de l’aléatoire')}
    <h2>Bibliothèque</h2>${tog('hideDups', 'Masquer les doublons')}
    <div class="item"><span>${L.tracks.length} titres · ${L.albums.length} albums · ${L.artists.length} artistes</span></div>
    <button class="item" id="reload"><span>Recharger la bibliothèque</span></button></section>`;
  $('#reload').onclick = reload;
}
function vThemes(m) {
  m.innerHTML = `<button class="back">‹ Réglages</button>` + head('Thèmes', '') + `<div class="themes">${Object.entries(THEMES).map(([k, [n, bg, ac]]) => `<div class="theme${CFG.theme === k ? ' on' : ''}" data-theme-id="${k}"><div class="pv" style="background:${bg}"><i style="background:${ac}"></i><i style="background:${ac};opacity:.5"></i></div><div class="n">${n}</div></div>`).join('')}</div>`;
}
function setTheme(k) { CFG.theme = k; saveCfg(); document.body.dataset.theme = k; $$('.theme').forEach(t => t.classList.toggle('on', t.dataset.themeId === k)); }

const VIEWS = { songs: vSongs, albums: vAlbums, album: vAlbum, artists: vArtists, artist: vArtist, settings: vSettings, themes: vThemes };
function go(name, arg, push = true) {
  if (push && view.name) hist.push({ name: view.name, arg: view.arg, scroll: $('#main').scrollTop });
  view = { name, arg, list: [] };
  const top = { album: 'albums', artist: 'artists', themes: 'settings' }[name] || name;
  $$('.nav').forEach(b => b.classList.toggle('on', b.dataset.view === top));
  const m = $('#main'); VIEWS[name](m, arg); m.scrollTop = 0; markPlaying();
}
function back() { const h = hist.pop(); if (!h) return; go(h.name, h.arg, false); $('#main').scrollTop = h.scroll; }
async function reload() { await loadLibrary(); go(view.name, view.arg, false); }
function markPlaying() {
  const cur = P.queue[P.i];
  $$('.row.playing').forEach(r => r.classList.remove('playing'));
  if (cur) $$(`.row[data-id="${cur.id}"]`).forEach(r => r.classList.add('playing'));
}

$$('.nav').forEach(b => b.onclick = () => { hist = []; go(b.dataset.view, null, false); });
$('#main').addEventListener('click', e => {
  const el = e.target.closest('.back,[data-album],[data-artist],[data-go],[data-playview],[data-theme-id],.row');
  if (!el) return;
  if (el.classList.contains('back')) return back();
  if (el.dataset.album) return go('album', el.dataset.album);
  if (el.dataset.artist) return go('artist', el.dataset.artist);
  if (el.dataset.go) return go(el.dataset.go);
  if (el.dataset.playview) return playList(view.list, 0, el.dataset.playview === '1');
  if (el.dataset.themeId) return setTheme(el.dataset.themeId);
  if (el.classList.contains('row')) return playList(view.list, +el.dataset.i);
});
$('#main').addEventListener('change', e => {
  const k = e.target.dataset.cfg; if (!k) return;
  CFG[k] = e.target.checked; saveCfg();
  if (k === 'hideDups') reload();
});

/* ---------- Lecteur ---------- */
function smartShuffle(arr) {
  let a = arr.filter(t => !(CFG.shuffleNoInterludes && t.interlude));
  if (!a.length) a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  for (let i = 1; i < a.length; i++) {
    if (norm(a[i].artist) !== norm(a[i - 1].artist)) continue;
    for (let j = i + 1; j < a.length; j++) if (norm(a[j].artist) !== norm(a[i - 1].artist)) { [a[i], a[j]] = [a[j], a[i]]; break; }
  }
  return a;
}
function playList(list, i = 0, forceShuffle = false) {
  if (!list || !list.length) return;
  if (forceShuffle) { P.shuffle = true; store.set('shuffle', true); }
  P.base = list.slice();
  let q = list.slice();
  if (forceShuffle) { q = smartShuffle(q); i = 0; }
  else if (P.shuffle) { const start = q[i] || q[0]; q = [start, ...smartShuffle(q.filter(t => t !== start))]; i = 0; }
  P.queue = q; store.set('lastBase', P.base.map(t => t.id));
  updShuf(); playAt(i);
}
function playAt(i) {
  const t = P.queue[i]; if (!t) return;
  P.i = i; P.counted = false;
  audio.src = src(MUS + t.file);
  audio.play().catch(() => { });
  showNow(t); loadLyrics(t); markPlaying();
  store.set('last', { id: t.id, list: P.queue.map(x => x.id) }); store.set('lastPos', 0);
}
function next(auto) {
  if (auto && P.repeat === 'one') { audio.currentTime = 0; audio.play(); return; }
  if (P.i + 1 < P.queue.length) return playAt(P.i + 1);
  if (P.repeat === 'all' || !auto) { if (P.shuffle) P.queue = smartShuffle(P.base); playAt(0); }
}
function prev() { if (audio.currentTime > 3 || P.i <= 0) audio.currentTime = 0; else playAt(P.i - 1); }
function toggleShuffle() {
  P.shuffle = !P.shuffle; store.set('shuffle', P.shuffle);
  const cur = P.queue[P.i];
  if (cur && P.base.length) {
    if (P.shuffle) { P.queue = [cur, ...smartShuffle(P.base.filter(t => t !== cur))]; P.i = 0; }
    else { P.queue = P.base.slice(); P.i = Math.max(0, P.queue.indexOf(cur)); }
  }
  updShuf();
}
function showNow(t) {
  $('#npTitle').textContent = t.title; $('#npArtist').textContent = t.artists.join(', ');
  const c = $('#npCover'); c.src = t.coverUrl || ''; c.style.visibility = t.coverUrl ? '' : 'hidden';
  document.title = t.title + ' · ' + t.artist;
  $('#lyrics').style.setProperty('--bgimg', t.coverUrl ? `url("${t.coverUrl}")` : 'none');
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artists.join(', '), album: t.album || '', artwork: t.coverUrl ? [{ src: t.coverUrl, sizes: '1000x1000', type: 'image/jpeg' }] : [] }); } catch { }
}
const updPlay = () => { $('#bPlay').innerHTML = ic(audio.paused ? 'play' : 'pause'); };
const updShuf = () => { $('#bShuf').classList.toggle('on', P.shuffle); };
const updRep = () => { $('#bRep').classList.toggle('on', P.repeat !== 'off'); $('#bRep').innerHTML = ic(P.repeat === 'one' ? 'repeat1' : 'repeat'); };

let seeking = false, lastSave = 0;
audio.onplay = audio.onpause = updPlay;
audio.onended = () => next(true);
audio.ontimeupdate = () => {
  const d = audio.duration || 0, c = audio.currentTime;
  if (!seeking && d) $('#seek').value = Math.round(c / d * 1000);
  $('#tCur').textContent = fmt(c); $('#tDur').textContent = fmt(d);
  const t = P.queue[P.i];
  if (t && !P.counted && d && c > Math.min(30, d / 2)) {
    P.counted = true; plays[t.id] = (plays[t.id] || 0) + 1; store.set('plays', plays);
    const h = store.get('hist', []); h.unshift({ id: t.id, at: Date.now() }); store.set('hist', h.slice(0, 1000));
  }
  if (Date.now() - lastSave > 5000) { lastSave = Date.now(); store.set('lastPos', c); }
};
$('#seek').oninput = () => { seeking = true; $('#tCur').textContent = fmt($('#seek').value / 1000 * (audio.duration || 0)); };
$('#seek').onchange = () => { if (audio.duration) audio.currentTime = $('#seek').value / 1000 * audio.duration; seeking = false; };
$('#vol').value = store.get('vol', 1); audio.volume = +$('#vol').value;
$('#vol').oninput = () => { audio.volume = +$('#vol').value; store.set('vol', audio.volume); };
$('#bPlay').onclick = () => { if (!audio.getAttribute('src')) { if (L.tracks.length) playList(L.tracks, 0, true); return; } audio.paused ? audio.play() : audio.pause(); };
$('#bNext').onclick = () => next(false);
$('#bPrev').onclick = prev;
$('#bShuf').onclick = toggleShuffle;
$('#bRep').onclick = () => { P.repeat = { off: 'all', all: 'one', one: 'off' }[P.repeat]; store.set('repeat', P.repeat); updRep(); };
try {
  const ms = navigator.mediaSession;
  ms.setActionHandler('play', () => audio.play()); ms.setActionHandler('pause', () => audio.pause());
  ms.setActionHandler('nexttrack', () => next(false)); ms.setActionHandler('previoustrack', prev);
} catch { }
document.addEventListener('keydown', e => {
  if (e.target.matches('input,select,textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); $('#bPlay').click(); }
  else if (e.key === 'Escape') toggleLyrics(false);
});

/* ---------- Paroles ---------- */
function parseLrc(s) {
  const out = [];
  for (const line of s.split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const x of tags) out.push({ t: +x[1] * 60 + +x[2], text });
  }
  return out.sort((a, b) => a.t - b.t);
}
async function loadLyrics(t) {
  lyr = null; renderLyrics();
  if (!t.lyrics || t.lyrics === 'instru') { lyr = { none: true, instru: t.lyrics === 'instru' }; return renderLyrics(); }
  try {
    const txt = await (await fetch(src(LIB + 'lyrics\\' + t.id + '.' + t.lyrics))).text();
    if (P.queue[P.i] !== t) return;
    lyr = t.lyrics === 'lrc' ? { synced: true, lines: parseLrc(txt) } : { synced: false, lines: txt.split(/\r?\n/).map(x => ({ text: x })) };
  } catch { lyr = { none: true }; }
  renderLyrics();
}
function renderLyrics() {
  const b = $('#lyrBody'); lyrCur = -1;
  b.classList.toggle('plain', !!lyr && !lyr.none && !lyr.synced);
  if (!lyr) { b.innerHTML = '<p class="empty">Chargement…</p>'; return; }
  if (lyr.none) { b.innerHTML = `<p class="empty">${lyr.instru ? 'Morceau instrumental' : 'Pas de paroles pour ce morceau'}</p>`; return; }
  b.innerHTML = lyr.lines.map((l, i) => `<p data-l="${i}"${lyr.synced ? ` data-t="${l.t}"` : ''}>${esc(l.text) || '♪'}</p>`).join('');
  b.scrollTop = 0;
}
function syncLyrics() {
  if (!lyr || !lyr.synced) return;
  const now = audio.currentTime + 0.25; let k = -1;
  for (let i = 0; i < lyr.lines.length && lyr.lines[i].t <= now; i++) k = i;
  if (k === lyrCur) return;
  lyrCur = k;
  $$('#lyrBody p.on').forEach(p => p.classList.remove('on'));
  const p = $(`#lyrBody p[data-l="${k}"]`);
  if (p) { p.classList.add('on'); p.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
function loop() { if ($('#lyrics').hidden) return; syncLyrics(); requestAnimationFrame(loop); }
function toggleLyrics(force) {
  const el = $('#lyrics');
  el.hidden = force === undefined ? !el.hidden : !force;
  $('#bLyr').classList.toggle('on', !el.hidden);
  if (!el.hidden) { lyrCur = -1; loop(); }
}
$('#bLyr').onclick = () => toggleLyrics();
$('#lyrClose').onclick = () => toggleLyrics(false);
$('.np').onclick = () => toggleLyrics(true);
$('#lyrBody').onclick = e => { const p = e.target.closest('p[data-t]'); if (p) { audio.currentTime = +p.dataset.t; if (audio.paused) audio.play(); } };

/* ---------- Démarrage ---------- */
function restore() {
  const l = store.get('last', null); if (!l) return;
  const q = (l.list || []).map(id => L.byId.get(id)).filter(Boolean), t = L.byId.get(l.id);
  if (!t || !q.length) return;
  P.queue = q; P.i = Math.max(0, q.indexOf(t));
  P.base = (store.get('lastBase', []) || []).map(id => L.byId.get(id)).filter(Boolean);
  if (!P.base.length) P.base = q.slice();
  audio.src = src(MUS + t.file); showNow(t); loadLyrics(t);
  const pos = store.get('lastPos', 0);
  audio.addEventListener('loadedmetadata', () => { audio.currentTime = pos; }, { once: true });
}
(async () => {
  document.body.dataset.theme = CFG.theme;
  $('#bPrev').innerHTML = ic('prev'); $('#bNext').innerHTML = ic('next'); $('#bLyr').innerHTML = ic('lyrics'); $('#lyrClose').innerHTML = ic('close'); $('#bShuf').innerHTML = ic('shuffle');
  updPlay(); updShuf(); updRep();
  try { await loadLibrary(); }
  catch (e) { $('#main').innerHTML = `<div class="set"><h1>Bibliothèque introuvable</h1><p class="t2">Lance d’abord le script de référencement. (${esc(e.message)})</p></div>`; return; }
  restore(); go('home', null, false);
})();
/* ========== BLOC 1 : likes, file d'attente, playlists, mode album ========== */
Object.assign(ICON, {
  heart: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  heartO: 'M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55l-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z',
  more: 'M6 10a2 2 0 100 4 2 2 0 000-4zm6 0a2 2 0 100 4 2 2 0 000-4zm6 0a2 2 0 100 4 2 2 0 000-4z',
  queue: 'M3 5h14v2H3zm0 4h14v2H3zm0 4h9v2H3zm13 0v6l5-3z',
  pin: 'M16 9V4h1V2H7v2h1v5l-2 2v2h5.2v7h1.6v-7H18v-2z',
  drag: 'M9 5a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm6 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3zM9 10.5a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm6 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3zM9 16a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm6 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3z'
});
const likes = new Set(store.get('likes', []));
const saveLikes = () => store.set('likes', [...likes]);
let PL = store.get('playlists', []);
const savePL = () => { store.set('playlists', PL); drawPinned(); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
P.added = 0; P.albumMode = false;

function toast(msg) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }
function ask(label, value = '', confirmOnly = false) {
  return new Promise(res => {
    const md = $('#modal');
    md.innerHTML = `<div class="box"><div class="t1">${esc(label)}</div>${confirmOnly ? '' : `<input id="askIn" type="text" value="${esc(value || '')}">`}<div class="tools"><button class="btn alt" data-a="0">Annuler</button><button class="btn" data-a="1">${confirmOnly ? 'Confirmer' : 'OK'}</button></div></div>`;
    md.hidden = false;
    const inp = $('#askIn'); if (inp) { inp.focus(); inp.select(); }
    const done = ok => { md.hidden = true; res(ok ? (confirmOnly ? true : (inp.value.trim() || null)) : null); };
    md.onclick = e => { const b = e.target.closest('[data-a]'); if (b) done(b.dataset.a === '1'); else if (e.target === md) done(false); };
    md.onkeydown = e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
  });
}

/* Likes */
function updLike() { const cur = P.queue[P.i], on = !!cur && likes.has(cur.id), b = $('#bLike'); b.classList.toggle('on', on); b.innerHTML = ic(on ? 'heart' : 'heartO'); }
function toggleLike(id) {
  likes.has(id) ? likes.delete(id) : likes.add(id); saveLikes();
  $$(`[data-like="${id}"]`).forEach(b => { b.classList.toggle('on', likes.has(id)); b.innerHTML = ic(likes.has(id) ? 'heart' : 'heartO'); });
  updLike();
  if (view.name === 'likes') { const s = $('#main').scrollTop; go('likes', null, false); $('#main').scrollTop = s; }
}
function vLikes(m) {
  const list = [...likes].reverse().map(id => L.byId.get(id)).filter(Boolean);
  view.list = list;
  m.innerHTML = head('Titres likés', list.length + ' titre' + (list.length > 1 ? 's' : ''), list.length ? playBtns : '')
    + (list.length ? `<div class="list">${list.map((t, i) => rowHTML(t, i)).join('')}</div>` : `<p class="t2">Clique sur le cœur d’un morceau pour l’ajouter ici.</p>`);
}

/* Playlists */
const plCover = p => {
  const c = [...new Set(p.tracks.map(id => (L.byId.get(id) || {}).coverUrl).filter(Boolean))].slice(0, 4);
  return c.length >= 4 ? `<div class="mosaic">${c.map(u => `<img src="${u}" alt="">`).join('')}</div>` : c.length ? `<img src="${c[0]}" alt="">` : `<div class="mosaic empty">${ic('queue')}</div>`;
};
function vPlaylists(m) {
  const list = [...PL].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.created - a.created);
  m.innerHTML = head('Playlists', PL.length + ' playlist' + (PL.length > 1 ? 's' : ''), `<button class="btn" id="newPl">+ Nouvelle playlist</button>`)
    + (list.length ? `<div class="grid">${list.map(p => `<div class="card" data-pl="${p.id}">${plCover(p)}<div class="t1">${p.pinned ? ic('pin') + ' ' : ''}${esc(p.name)}</div><div class="t2">${p.tracks.length} titre${p.tracks.length > 1 ? 's' : ''}</div></div>`).join('')}</div>` : `<p class="t2">Aucune playlist. Crée-en une, ou fais un clic droit sur un morceau.</p>`);
  $('#newPl').onclick = async () => { const n = await ask('Nom de la playlist'); if (n) { PL.push({ id: uid(), name: n, tracks: [], pinned: false, created: Date.now() }); savePL(); go('playlists', null, false); } };
}
function vPlaylist(m, id) {
  const p = PL.find(x => x.id === id); if (!p) return go('playlists', null, false);
  const tr = p.tracks.map(x => L.byId.get(x)).filter(Boolean); view.list = tr;
  const dur = tr.reduce((s, t) => s + (t.duration || 0), 0);
  m.innerHTML = `<button class="back">‹ Retour</button><section class="hero">${plCover(p)}<div><div class="kind">Playlist</div><h1>${esc(p.name)}</h1><div class="sub">${tr.length} titre${tr.length > 1 ? 's' : ''} · ${Math.round(dur / 60)} min</div><div class="tools">${tr.length ? playBtns : ''}<button class="btn alt" id="plPin">${ic('pin')} ${p.pinned ? 'Désépingler' : 'Épingler'}</button><button class="btn alt" id="plRen">Renommer</button><button class="btn alt" id="plDel">Supprimer</button></div></div></section>`
    + (tr.length ? `<div class="list">${tr.map((t, i) => rowHTML(t, i)).join('')}</div>` : `<p class="t2">Playlist vide : fais un clic droit sur un morceau > Ajouter à une playlist.</p>`);
  $('#plPin').onclick = () => { p.pinned = !p.pinned; savePL(); go('playlist', id, false); };
  $('#plRen').onclick = async () => { const n = await ask('Nouveau nom', p.name); if (n) { p.name = n; savePL(); go('playlist', id, false); } };
  $('#plDel').onclick = async () => { if (await ask(`Supprimer « ${p.name} » ?`, null, true)) { PL = PL.filter(x => x !== p); savePL(); hist = []; go('playlists', null, false); } };
}
function drawPinned() {
  const el = $('#pinned'); if (!el) return;
  const pins = PL.filter(p => p.pinned);
  el.innerHTML = pins.length ? `<div class="mt">Épinglées</div>` + pins.map(p => `<button class="nav pin" data-pin="${p.id}">${ic('pin')}<span>${esc(p.name)}</span></button>`).join('') : '';
}
$('#pinned').onclick = e => { const b = e.target.closest('[data-pin]'); if (b) { hist = []; go('playlist', b.dataset.pin, false); } };

/* Menu clic droit */
function openMenu(t, x, y) {
  if (!t) return;
  const mn = $('#menu'), inPl = view.name === 'playlist';
  mn.innerHTML = `<button data-m="next">Lire ensuite</button><button data-m="queue">Ajouter à la file d’attente</button><button data-m="like">${likes.has(t.id) ? 'Retirer des titres likés' : 'Ajouter aux titres likés'}</button><hr><div class="mt">Ajouter à une playlist</div><button data-m="newpl">+ Nouvelle playlist…</button>${PL.map(p => `<button data-m="pl" data-pl-id="${p.id}">${esc(p.name)}</button>`).join('')}${inPl ? '<hr><button data-m="unpl">Retirer de cette playlist</button>' : ''}<hr>${t.albumKey ? '<button data-m="album">Aller à l’album</button>' : ''}<button data-m="artist">Aller à l’artiste</button>`;
  mn.style.left = x + 'px'; mn.style.top = y + 'px'; mn.hidden = false;
  const r = mn.getBoundingClientRect();
  mn.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  mn.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  mn.onclick = async e => {
    const b = e.target.closest('[data-m]'); if (!b) return; mn.hidden = true;
    switch (b.dataset.m) {
      case 'next': addNext(t); break;
      case 'queue': addQueue(t); break;
      case 'like': toggleLike(t.id); break;
      case 'newpl': { const n = await ask('Nom de la playlist'); if (n) { PL.push({ id: uid(), name: n, tracks: [t.id], pinned: false, created: Date.now() }); savePL(); toast(`Ajouté à « ${n} »`); } break; }
      case 'pl': { const p = PL.find(x => x.id === b.dataset.plId); if (p) { if (!p.tracks.includes(t.id)) p.tracks.push(t.id); savePL(); toast(`Ajouté à « ${p.name} »`); } break; }
      case 'unpl': { const p = PL.find(x => x.id === view.arg); if (p) { p.tracks = p.tracks.filter(x => x !== t.id); savePL(); go('playlist', p.id, false); } break; }
      case 'album': go('album', t.albumKey); break;
      case 'artist': go('artist', norm(t.artist)); break;
    }
  };
}
$('#main').addEventListener('click', e => {
  const l = e.target.closest('[data-like]'); if (l) { e.stopImmediatePropagation(); return toggleLike(l.dataset.like); }
  const mo = e.target.closest('[data-more]'); if (mo) { e.stopImmediatePropagation(); const r = mo.getBoundingClientRect(); return openMenu(L.byId.get(mo.dataset.more), r.left, r.bottom); }
  const pl = e.target.closest('[data-pl]'); if (pl) { e.stopImmediatePropagation(); return go('playlist', pl.dataset.pl); }
}, true);
$('#main').addEventListener('contextmenu', e => { const r = e.target.closest('.row'); if (!r) return; e.preventDefault(); openMenu(L.byId.get(r.dataset.id), e.clientX, e.clientY); });
document.addEventListener('click', e => { if (!e.target.closest('#menu')) $('#menu').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('#menu').hidden = true; toggleQueue(false); } });

/* File d'attente */
function addNext(t) {
  if (P.i < 0 || !P.queue.length) { P.queue = [t]; P.base = [t]; P.i = -1; return playAt(0); }
  P.queue.splice(P.i + 1, 0, t); P.added++; toast('Lu ensuite : ' + t.title); drawQueue();
}
function addQueue(t) {
  if (P.i < 0 || !P.queue.length) return addNext(t);
  P.queue.splice(P.i + 1 + P.added, 0, t); P.added++; toast('Ajouté à la file : ' + t.title); drawQueue();
}
const qRow = (t, i, up) => `<div class="qrow${up ? '' : ' cur'}" data-qi="${i}"${up ? ' draggable="true"' : ''}>${up ? `<span class="grip">${ic('drag')}</span>` : ''}${img(t.coverUrl)}<div class="meta"><div class="t1">${esc(t.title)}</div><div class="t2">${esc(t.artists.join(', '))}</div></div>${up ? `<button class="icon sm" data-qdel="${i}" title="Retirer">${ic('close')}</button>` : ''}</div>`;
function drawQueue() {
  const qp = $('#queue'); if (!qp || qp.hidden) return;
  const cur = P.queue[P.i], up = P.queue.slice(P.i + 1, P.i + 201), rest = P.queue.length - P.i - 201;
  $('#qBody').innerHTML = (cur ? `<div class="qs">En cours</div>${qRow(cur, P.i, false)}` : '<p class="t2">Rien en lecture</p>')
    + (up.length ? `<div class="qs">Ensuite${P.added ? ` · ${P.added} ajouté${P.added > 1 ? 's' : ''} par toi` : ''}</div>${up.map((t, k) => qRow(t, P.i + 1 + k, true)).join('')}` : '')
    + (rest > 0 ? `<p class="t2" style="padding:8px">… et ${rest} autres</p>` : '');
}
function toggleQueue(force) { const q = $('#queue'); q.hidden = force === undefined ? !q.hidden : !force; $('#bQueue').classList.toggle('on', !q.hidden); drawQueue(); }
const qb = $('#qBody'); let dragI = -1;
qb.onclick = e => {
  const d = e.target.closest('[data-qdel]');
  if (d) { const i = +d.dataset.qdel; P.queue.splice(i, 1); if (i <= P.i + P.added) P.added = Math.max(0, P.added - 1); return drawQueue(); }
  const r = e.target.closest('.qrow:not(.cur)'); if (r) playAt(+r.dataset.qi);
};
qb.addEventListener('dragstart', e => { const r = e.target.closest('.qrow'); if (!r) return; dragI = +r.dataset.qi; r.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
qb.addEventListener('dragend', () => { dragI = -1; $$('.qrow.dragging,.qrow.over').forEach(r => r.classList.remove('dragging', 'over')); });
qb.addEventListener('dragover', e => { const r = e.target.closest('.qrow:not(.cur)'); if (!r || dragI < 0) return; e.preventDefault(); $$('.qrow.over').forEach(x => x.classList.remove('over')); r.classList.add('over'); });
qb.addEventListener('drop', e => { const r = e.target.closest('.qrow:not(.cur)'); if (!r || dragI < 0) return; e.preventDefault(); const to = +r.dataset.qi; const [t] = P.queue.splice(dragI, 1); P.queue.splice(to, 0, t); dragI = -1; drawQueue(); });

/* Lecteur (versions mises a jour) */
function playList(list, i = 0, forceShuffle = false) {
  if (!list || !list.length) return;
  const ordered = !forceShuffle && view.name === 'album';
  if (forceShuffle) { P.shuffle = true; store.set('shuffle', true); }
  P.base = list.slice(); P.added = 0; P.albumMode = ordered;
  let q = list.slice();
  if (forceShuffle) { q = smartShuffle(q); i = 0; }
  else if (P.shuffle && !ordered) { const start = q[i] || q[0]; q = [start, ...smartShuffle(q.filter(t => t !== start))]; i = 0; }
  if (ordered && P.shuffle) toast('Mode album : lecture dans l’ordre');
  P.queue = q; store.set('lastBase', P.base.map(t => t.id));
  updShuf(); P.i = -1; playAt(i);
}
function playAt(i) {
  const t = P.queue[i]; if (!t) return;
  P.added = (P.i < 0 || i <= P.i) ? 0 : Math.max(0, (P.added || 0) - (i - P.i));
  P.i = i; P.counted = false;
  audio.src = src(MUS + t.file); audio.play().catch(() => { });
  showNow(t); loadLyrics(t); markPlaying(); drawQueue();
  store.set('last', { id: t.id, list: P.queue.map(x => x.id) }); store.set('lastPos', 0);
}
function next(auto) {
  if (auto && P.repeat === 'one') { audio.currentTime = 0; audio.play(); return; }
  if (P.i + 1 < P.queue.length) return playAt(P.i + 1);
  if (P.repeat === 'all' || !auto) { P.queue = (P.shuffle && !P.albumMode) ? smartShuffle(P.base) : P.base.slice(); P.added = 0; P.i = -1; playAt(0); }
}
function showNow(t) {
  $('#npTitle').textContent = t.title; $('#npArtist').textContent = t.artists.join(', ');
  const c = $('#npCover'); c.src = t.coverUrl || ''; c.style.visibility = t.coverUrl ? '' : 'hidden';
  document.title = t.title + ' · ' + t.artist;
  $('#lyrics').style.setProperty('--bgimg', t.coverUrl ? `url("${t.coverUrl}")` : 'none');
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artists.join(', '), album: t.album || '', artwork: t.coverUrl ? [{ src: t.coverUrl, sizes: '1000x1000', type: 'image/jpeg' }] : [] }); } catch { }
  updLike();
}
function go(name, arg, push = true) {
  if (push && view.name) hist.push({ name: view.name, arg: view.arg, scroll: $('#main').scrollTop });
  view = { name, arg, list: [] };
  const top = { album: 'albums', artist: 'artists', themes: 'settings', playlist: 'playlists' }[name] || name;
  $$('.nav').forEach(b => b.classList.toggle('on', b.dataset.view === top || (name === 'playlist' && b.dataset.pin === arg)));
  const m = $('#main'); VIEWS[name](m, arg); m.scrollTop = 0; markPlaying();
}
Object.assign(VIEWS, { likes: vLikes, playlists: vPlaylists, playlist: vPlaylist });
$('#bLike').onclick = () => { const t = P.queue[P.i]; if (t) toggleLike(t.id); };
$('#bQueue').onclick = () => toggleQueue();
$('#qClose').onclick = () => toggleQueue(false);
$('#bQueue').innerHTML = ic('queue'); $('#qClose').innerHTML = ic('close');
drawPinned(); updLike();
/* ========== BLOC 2 : fondu, sans blanc, volume harmonise, egaliseur, effets ========== */
for (const [k, v] of Object.entries({ xfade: false, xfadeDur: 6, xfadeNoAlbum: true, gapless: true, norm: false, eq: 'plat', eqCustom: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], rate: 1, rev: 0 })) if (!(k in CFG)) CFG[k] = v;
ICON.fx = 'M4 20h2V10H4zm5 0h2V4H9zm5 0h2v-7h-2zm5 0h2V8h-2z';
const BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const EQP = { plat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], basses: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0], rap: [5, 4, 3, 1, -1, 0, 1, 2, 2, 1], voix: [-2, -1, 0, 1, 3, 4, 3, 2, 0, -1], rock: [4, 3, 1, -1, -2, -1, 1, 3, 4, 4], electro: [5, 4, 1, 0, -2, 1, 0, 2, 4, 5], aigus: [0, 0, 0, 0, 0, 1, 2, 4, 5, 6], perso: null };
const EQN = { plat: 'Plat', basses: 'Basses+', rap: 'Rap', voix: 'Voix', rock: 'Rock', electro: 'Électro', aigus: 'Aigus+', perso: 'Perso' };
const SP = { normal: [1, 0], slowed: [0.85, 0.35], speedup: [1.25, 0] };
const curEq = () => CFG.eq === 'perso' ? CFG.eqCustom : (EQP[CFG.eq] || EQP.plat);
const vol = () => +$('#vol').value;
const X = { ghost: new Audio(), prepared: false, fading: false, starting: false, t0: 0, dur: 0 };
X.ghost.preload = 'auto';
const FX = { ctx: null };

/* Graphe audio (cree seulement si un effet est active) */
function makeIR(ctx, sec = 2.8, decay = 3) {
  const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  return b;
}
function ensureGraph() {
  if (FX.ctx) return true;
  try {
    const ctx = FX.ctx = new AudioContext();
    const pos = audio.currentTime, wasPlaying = !audio.paused, s = audio.getAttribute('src');
    audio.crossOrigin = 'anonymous'; X.ghost.crossOrigin = 'anonymous';
    if (s) { audio.src = s; audio.addEventListener('loadedmetadata', () => { audio.currentTime = pos; if (wasPlaying) audio.play().catch(() => { }); }, { once: true }); }
    FX.comp = ctx.createDynamicsCompressor(); FX.comp.knee.value = 12; FX.comp.attack.value = 0.01; FX.comp.release.value = 0.25;
    FX.makeup = ctx.createGain();
    FX.eq = BANDS.map((f, i) => { const b = ctx.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === BANDS.length - 1 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.1; return b; });
    FX.dry = ctx.createGain(); FX.wet = ctx.createGain(); FX.conv = ctx.createConvolver(); FX.conv.buffer = makeIR(ctx);
    ctx.createMediaElementSource(audio).connect(FX.comp);
    ctx.createMediaElementSource(X.ghost).connect(FX.comp);
    FX.comp.connect(FX.makeup);
    let n = FX.makeup; for (const b of FX.eq) { n.connect(b); n = b; }
    n.connect(FX.dry); n.connect(FX.conv); FX.conv.connect(FX.wet);
    FX.dry.connect(ctx.destination); FX.wet.connect(ctx.destination);
    audio.addEventListener('play', () => ctx.resume());
    ctx.resume();
    return true;
  } catch (e) { console.error(e); return false; }
}
function applyFX() {
  for (const el of [audio, X.ghost]) { el.preservesPitch = false; el.defaultPlaybackRate = CFG.rate; el.playbackRate = CFG.rate; }
  const b = $('#bFx'); if (b) b.classList.toggle('on', CFG.rate !== 1 || CFG.rev > 0);
  const need = CFG.norm || CFG.rev > 0 || curEq().some(g => g);
  if (!FX.ctx && !need) return;
  if (!ensureGraph()) return;
  curEq().forEach((g, i) => FX.eq[i].gain.value = g);
  if (CFG.norm) { FX.comp.threshold.value = -24; FX.comp.ratio.value = 4; FX.makeup.gain.value = 1.5; }
  else { FX.comp.threshold.value = 0; FX.comp.ratio.value = 1; FX.makeup.gain.value = 1; }
  FX.wet.gain.value = CFG.rev * 0.9; FX.dry.gain.value = 1 - CFG.rev * 0.35;
}

/* Fondu enchaine + lecture sans blanc */
const upcoming = () => P.queue[P.i + 1] || (P.repeat === 'all' ? P.base[0] : null);
function fadeDur() {
  const cur = P.queue[P.i], nx = upcoming();
  if (!nx || P.repeat === 'one') return 0;
  const sameAlb = cur && nx.albumKey && nx.albumKey === cur.albumKey;
  if (CFG.xfade && !(CFG.xfadeNoAlbum && sameAlb)) return CFG.xfadeDur;
  return CFG.gapless ? 0.25 : 0;
}
function cancelFade() { if (X.fading || X.prepared) { X.fading = X.prepared = false; X.ghost.pause(); } audio.volume = vol(); }
setInterval(() => {
  if (X.fading) {
    const k = Math.min(1, (performance.now() - X.t0) / (X.dur * 1000)), v = vol();
    audio.volume = v * Math.sin(k * Math.PI / 2); X.ghost.volume = v * Math.cos(k * Math.PI / 2);
    if (k >= 1) { X.fading = false; X.ghost.pause(); audio.volume = v; }
    return;
  }
  const d = audio.duration, c = audio.currentTime;
  if (audio.paused || !d || !isFinite(d)) { if (X.prepared) { X.prepared = false; X.ghost.pause(); } return; }
  const fd = fadeDur(); if (!fd) return;
  const left = (d - c) / (audio.playbackRate || 1);
  if (X.prepared && left > fd + 3) { X.prepared = false; X.ghost.pause(); }
  if (!X.prepared && left <= fd + 2 && left > fd) {
    X.prepared = true; X.ghost.src = audio.currentSrc || audio.src; X.ghost.preservesPitch = false;
    X.ghost.defaultPlaybackRate = X.ghost.playbackRate = audio.playbackRate; X.ghost.volume = 0; X.ghost.currentTime = c;
    X.ghost.play().catch(() => { });
  }
  if (left <= fd && X.prepared) {
    if (Math.abs(X.ghost.currentTime - audio.currentTime) > 0.15) X.ghost.currentTime = audio.currentTime;
    X.ghost.volume = vol(); X.prepared = false; X.dur = fd; audio.volume = 0;
    X.starting = true; next(true); X.starting = false;
    X.fading = true; X.t0 = performance.now();
  }
}, 100);
audio.addEventListener('pause', () => { if (X.fading && performance.now() - X.t0 > 500) { X.fading = false; X.ghost.pause(); audio.volume = vol(); } });
function playAt(i) {
  const t = P.queue[i]; if (!t) return;
  if (!X.starting) cancelFade();
  P.added = (P.i < 0 || i <= P.i) ? 0 : Math.max(0, (P.added || 0) - (i - P.i));
  P.i = i; P.counted = false;
  audio.src = src(MUS + t.file); audio.play().catch(() => { });
  showNow(t); loadLyrics(t); markPlaying(); drawQueue();
  store.set('last', { id: t.id, list: P.queue.map(x => x.id) }); store.set('lastPos', 0);
}

/* Reglages */
function vSettings(m) {
  m.innerHTML = head('Réglages', '') + `<section class="set">
    <h2>Apparence</h2><button class="item" data-go="themes"><span>Thèmes</span><span class="t2">${(THEMES[CFG.theme] || [''])[0]} ›</span></button>
    <h2>Lecture</h2>${tog('xfade', 'Fondu enchaîné')}
    <label class="item"><span>Durée du fondu</span><span class="rl"><input type="range" min="1" max="12" step="1" value="${CFG.xfadeDur}" data-range="xfadeDur"><b>${CFG.xfadeDur} s</b></span></label>
    ${tog('xfadeNoAlbum', 'Pas de fondu à l’intérieur d’un album')}
    ${tog('gapless', 'Lecture sans blanc entre les morceaux')}
    ${tog('shuffleNoInterludes', 'Exclure les intros et interludes de l’aléatoire')}
    <h2>Son</h2>${tog('norm', 'Volume harmonisé')}
    <button class="item" data-go="eq"><span>Égaliseur</span><span class="t2">${EQN[CFG.eq] || 'Plat'} ›</span></button>
    <h2>Bibliothèque</h2>${tog('hideDups', 'Masquer les doublons')}
    <div class="item"><span>${L.tracks.length} titres · ${L.albums.length} albums · ${L.artists.length} artistes</span></div>
    <button class="item" id="reload"><span>Recharger la bibliothèque</span></button></section>`;
  $('#reload').onclick = reload;
}
function vEq(m) {
  const g = curEq();
  m.innerHTML = `<button class="back">‹ Réglages</button>` + head('Égaliseur', '', `<div class="chips">${Object.keys(EQN).map(k => `<button class="chip${CFG.eq === k ? ' on' : ''}" data-eq="${k}">${EQN[k]}</button>`).join('')}</div>`)
    + `<div class="eq">${BANDS.map((f, i) => `<label><b>${g[i] > 0 ? '+' : ''}${g[i]}</b><input type="range" min="-12" max="12" step="1" value="${g[i]}" data-band="${i}"><span>${f < 1000 ? f : f / 1000 + 'k'}</span></label>`).join('')}</div><p class="t2" style="margin-top:10px">Bouger un curseur passe en mode Perso.</p>`;
}
function go(name, arg, push = true) {
  if (push && view.name) hist.push({ name: view.name, arg: view.arg, scroll: $('#main').scrollTop });
  view = { name, arg, list: [] };
  const top = { album: 'albums', artist: 'artists', themes: 'settings', eq: 'settings', playlist: 'playlists' }[name] || name;
  $$('.nav').forEach(b => b.classList.toggle('on', b.dataset.view === top || (name === 'playlist' && b.dataset.pin === arg)));
  const m = $('#main'); VIEWS[name](m, arg); m.scrollTop = 0; markPlaying();
}
VIEWS.eq = vEq;
$('#main').addEventListener('click', e => {
  const c = e.target.closest('[data-eq]'); if (!c) return;
  e.stopImmediatePropagation(); CFG.eq = c.dataset.eq; saveCfg(); applyFX(); go('eq', null, false);
}, true);
$('#main').addEventListener('input', e => {
  const k = e.target.dataset.range;
  if (k) { CFG[k] = +e.target.value; saveCfg(); e.target.nextElementSibling.textContent = CFG[k] + ' s'; return; }
  if (e.target.dataset.band !== undefined) {
    CFG.eqCustom = $$('[data-band]').map(x => +x.value); CFG.eq = 'perso'; saveCfg(); applyFX();
    e.target.previousElementSibling.textContent = (+e.target.value > 0 ? '+' : '') + e.target.value;
    $$('[data-eq]').forEach(x => x.classList.toggle('on', x.dataset.eq === 'perso'));
  }
});
$('#main').addEventListener('change', e => { if (e.target.dataset.cfg === 'norm') applyFX(); if (e.target.dataset.cfg === 'xfade' && !CFG.xfade) cancelFade(); });

/* Bouton Effets du lecteur */
$('.right').insertAdjacentHTML('afterbegin', `<button id="bFx" class="icon" title="Effets">${ic('fx')}</button>`);
document.body.insertAdjacentHTML('beforeend', `<div id="fxPop" hidden><div class="mt">Effets</div><div class="chips"><button class="chip" data-sp="normal">Normal</button><button class="chip" data-sp="slowed">Slowed + reverb</button><button class="chip" data-sp="speedup">Speed up</button></div><label class="rl"><span>Vitesse</span><input type="range" id="fxRate" min="0.5" max="1.5" step="0.01"><b id="fxRateV"></b></label><label class="rl"><span>Réverb</span><input type="range" id="fxRev" min="0" max="1" step="0.01"><b id="fxRevV"></b></label></div>`);
function drawFx() {
  $('#fxRate').value = CFG.rate; $('#fxRev').value = CFG.rev;
  $('#fxRateV').textContent = '×' + (+CFG.rate).toFixed(2); $('#fxRevV').textContent = Math.round(CFG.rev * 100) + ' %';
  $$('[data-sp]').forEach(c => { const [r, v] = SP[c.dataset.sp]; c.classList.toggle('on', Math.abs(CFG.rate - r) < 0.005 && Math.abs(CFG.rev - v) < 0.005); });
}
$('#bFx').onclick = e => { e.stopPropagation(); const f = $('#fxPop'); f.hidden = !f.hidden; drawFx(); };
$('#fxPop').onclick = e => { e.stopPropagation(); const c = e.target.closest('[data-sp]'); if (!c) return; [CFG.rate, CFG.rev] = SP[c.dataset.sp]; saveCfg(); applyFX(); drawFx(); };
$('#fxRate').oninput = e => { CFG.rate = +e.target.value; saveCfg(); applyFX(); drawFx(); };
$('#fxRev').oninput = e => { CFG.rev = +e.target.value; saveCfg(); applyFX(); drawFx(); };
document.addEventListener('click', e => { if (!e.target.closest('#fxPop') && !e.target.closest('#bFx')) $('#fxPop').hidden = true; });
applyFX();
/* ========== BLOC 3 : reparateur de bibliotheque ========== */
let OV = { tracks: {} };
const TOP = { album: 'albums', artist: 'artists', themes: 'settings', eq: 'settings', repair: 'settings', playlist: 'playlists' };
const cleanT = s => String(s || '').replace(/\s*[\(\[](feat|ft|with|avec)\.?\s[^\)\]]*[\)\]]/gi, '').replace(/\s*[-\(\[]\s*(\d{4}\s*)?remaster(ed)?[^\)\]]*[\)\]]?$/i, '').trim();
const key2 = s => norm(s).replace(/[^a-z0-9]/g, '');

async function loadLibrary() {
  const data = await (await fetch(src(LIB + 'library.json'), { cache: 'no-store' })).json();
  OV = { tracks: {} };
  try { const r = await fetch(src(LIB + 'overrides.json'), { cache: 'no-store' }); if (r.ok) OV = await r.json(); } catch { }
  OV.tracks = OV.tracks || {};
  L.updated = data.updated;
  for (const t of data.tracks) {
    t.artists = Array.isArray(t.artists) && t.artists.length ? t.artists : [t.artist];
    const o = OV.tracks[t.id];
    t.hidden = false; t.trashed = false;
    if (o) {
      if (o.title) t.title = o.title;
      if (Array.isArray(o.artists) && o.artists.length) { t.artists = o.artists; t.artist = o.artists[0]; }
      if (o.album) { t.album = o.album; t.albumArtist = t.artist; }
      if (o.year) t.year = o.year;
      if (o.genre) t.genre = o.genre; if (o.track) t.track = +o.track;
      if (o.dup !== undefined) t.dup = o.dup;
      t.hidden = !!o.hidden; t.trashed = !!o.trashed;
    }
    t.coverUrl = t.cover ? src(LIB + 'covers\\' + t.cover) : '';
    t.n = norm(t.title + ' ' + t.artists.join(' ') + ' ' + (t.album || ''));
    t.albumKey = undefined;
  }
  L.all = data.tracks;
  const tracks = L.all.filter(t => !t.hidden && !t.trashed && !(CFG.hideDups && t.dup));
  const al = new Map(), ar = new Map();
  for (const t of tracks) {
    if (t.album) {
      const k = norm(t.album) + '|' + norm(t.albumArtist || t.artist);
      let a = al.get(k);
      if (!a) al.set(k, a = { key: k, title: t.album, artist: t.albumArtist || t.artist, year: t.year, kind: t.kind, genre: t.genre, coverUrl: t.coverUrl, tracks: [] });
      a.tracks.push(t); t.albumKey = k;
    }
    const ak = norm(t.artist);
    let x = ar.get(ak);
    if (!x) ar.set(ak, x = { key: ak, name: t.artist, photo: '', tracks: [], albums: new Set() });
    x.tracks.push(t);
    if (t.artistId && !x.photo) x.photo = src(LIB + 'artists\\' + t.artistId + '.jpg');
    if (t.albumKey) x.albums.add(t.albumKey);
  }
  L.tracks = tracks; L.byId = new Map(L.all.map(t => [t.id, t]));
  L.albums = [...al.values()]; L.albums.forEach(a => a.tracks.sort((x, y) => (x.track || 99) - (y.track || 99)));
  L.albumMap = al;
  L.artists = [...ar.values()].sort((a, b) => norm(a.name).localeCompare(norm(b.name)));
  L.artistMap = ar;
}
async function saveOV() { try { await T.core.invoke('save_overrides', { json: JSON.stringify(OV) }); return true; } catch (e) { toast('Erreur de sauvegarde : ' + e); return false; } }
async function setFlags(changes) {
  for (const [id, k, v] of changes) { const o = OV.tracks[id] = OV.tracks[id] || {}; if (v === null) delete o[k]; else o[k] = v; }
  if (await saveOV()) await reload();
}
async function readDone() { try { const r = await fetch(src(LIB + 'indexer-done.txt'), { cache: 'no-store' }); return r.ok ? await r.text() : ''; } catch { return ''; } }
let indexing = false;
async function runIndexer() {
  if (indexing || await indexerRunning()) return toast('Une recherche est déjà en cours');
  const before = await readDone();
  try { await T.core.invoke('run_indexer'); } catch (e) { return toast('Impossible de lancer la recherche : ' + e); }
  indexing = true; toast('Recherche des pochettes et paroles en cours…');
  let n = 0;
  const iv = setInterval(async () => {
    n++;
    if ((await readDone()) !== before) { clearInterval(iv); indexing = false; await reload(); toast('Bibliothèque mise à jour'); }
    else if (n > 2400) { clearInterval(iv); indexing = false; toast('La recherche prend du temps, recharge la bibliothèque plus tard'); }
  }, 5000);
}

function dupGroups() {
  const g = new Map();
  for (const t of L.all) { if (t.trashed) continue; const k = key2(cleanT(t.title)) + '|' + key2(t.artist); if (!g.has(k)) g.set(k, []); g.get(k).push(t); }
  return [...g.values()].filter(a => a.length > 1);
}
const rrow = (t, acts) => `<div class="rrow">${img(t.coverUrl)}<div class="meta"><div class="t1">${esc(t.title)}</div><div class="t2">${esc(t.artists.join(', '))}${t.album ? ' · ' + esc(t.album) : ''} · ${fmt(t.duration)}</div><div class="file">${esc(t.file)}</div></div><div class="acts">${acts}</div></div>`;
const act = (a, id, label, alt = true) => `<button class="btn sm${alt ? ' alt' : ''}" data-act="${a}" data-id="${id}">${label}</button>`;
function vRepair(m, tab) {
  tab = tab || 'missing';
  const A = L.all;
  const lists = {
    missing: A.filter(t => !t.ok && !t.trashed),
    lyrics: A.filter(t => t.ok && !t.trashed && !t.hidden && !['lrc', 'txt', 'instru'].includes(t.lyrics)),
    hidden: A.filter(t => t.hidden && !t.trashed),
    trash: A.filter(t => t.trashed)
  };
  const groups = dupGroups();
  const names = { missing: 'Non trouvés', lyrics: 'Sans paroles', dups: 'Doublons', hidden: 'Masqués', trash: 'Corbeille' };
  const count = k => k === 'dups' ? groups.length : lists[k].length;
  let body = '';
  if (tab === 'missing' || tab === 'lyrics') {
    body = (lists[tab].length ? `<div class="tools" style="margin-bottom:12px"><button class="btn" data-act="research" data-id="">Relancer la recherche</button></div>` : '')
      + lists[tab].map(t => rrow(t, act('edit', t.id, 'Modifier', false) + act('hide', t.id, 'Masquer') + act('trash', t.id, 'Corbeille'))).join('');
  } else if (tab === 'dups') {
    body = groups.map((g, gi) => `<div class="grp"><div class="gh"><span class="t2">${g.length} versions</span><button class="btn sm alt" data-act="notdup" data-id="${gi}">Pas des doublons</button></div>${g.map(t => rrow(t, act('keep', t.id + '|' + gi, 'Garder celui-ci', false))).join('')}</div>`).join('');
  } else if (tab === 'hidden') {
    body = lists.hidden.map(t => rrow(t, act('unhide', t.id, 'Réafficher', false))).join('');
  } else {
    body = (lists.trash.length ? `<div class="tools" style="margin-bottom:12px"><button class="btn" data-act="empty" data-id="">Vider la corbeille</button><span class="t2">Les fichiers sont déplacés dans MaMusique-exe\\supprimes, pas effacés.</span></div>` : '')
      + lists.trash.map(t => rrow(t, act('restore', t.id, 'Restaurer', false))).join('');
  }
  if (!body) body = `<p class="t2">Rien ici 👌</p>`;
  m.innerHTML = `<button class="back">‹ Réglages</button>` + head('Réparateur', '', `<div class="chips">${Object.keys(names).map(k => `<button class="chip${tab === k ? ' on' : ''}" data-rtab="${k}">${names[k]} (${count(k)})</button>`).join('')}</div>`) + `<div class="list">${body}</div>`;
  view.groups = groups;
}
VIEWS.repair = vRepair;
$('#main').addEventListener('click', async e => {
  const tb = e.target.closest('[data-rtab]');
  if (tb) { e.stopImmediatePropagation(); const s = 0; go('repair', tb.dataset.rtab, false); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  e.stopImmediatePropagation();
  const id = b.dataset.id, t = L.byId.get(id), tab = view.arg;
  switch (b.dataset.act) {
    case 'edit': editTrack(t); break;
    case 'hide': await setFlags([[id, 'hidden', true]]); break;
    case 'unhide': await setFlags([[id, 'hidden', null]]); break;
    case 'trash': await setFlags([[id, 'trashed', true]]); break;
    case 'restore': await setFlags([[id, 'trashed', null]]); break;
    case 'research': (view.arg === 'lyrics' ? runLyrics : runIndexer)(); break;
    case 'keep': { const [kid, gi] = id.split('|'); const g = view.groups[+gi]; await setFlags([[kid, 'dup', false], ...g.filter(x => x.id !== kid).map(x => [x.id, 'trashed', true])]); toast('Les autres versions sont dans la corbeille'); break; }
    case 'notdup': { const g = view.groups[+id]; await setFlags(g.map(x => [x.id, 'dup', false])); break; }
    case 'empty': {
      const files = L.all.filter(x => x.trashed).map(x => x.file);
      if (!await ask(`Déplacer ${files.length} fichier(s) dans le dossier « supprimes » ?`, null, true)) break;
      try { const n = await T.core.invoke('empty_trash2', { files }); toast(n + ' fichier(s) déplacé(s)'); runIndexer(); } catch (err) { toast('Erreur : ' + err); }
      break;
    }
  }
}, true);

function editTrack(t) {
  if (!t) return;
  const md = $('#modal');
  md.innerHTML = `<div class="box form"><div class="t1">Modifier les infos</div><div class="file">${esc(t.file)}</div>
    <label>Titre<input name="title" value="${esc(t.title)}"></label>
    <label>Artiste(s), séparés par des virgules<input name="artists" value="${esc(t.artists.join(', '))}"></label>
    <label>Album<input name="album" value="${esc(t.album || '')}"></label>
    <div class="two"><label>Année<input name="year" value="${t.year || ''}" inputmode="numeric"></label><label>Genre<input name="genre" value="${esc(t.genre || '')}"></label></div>
    <label class="ck"><input type="checkbox" name="research"${t.ok ? '' : ' checked'}> Rechercher à nouveau la pochette et les paroles</label>
    <div class="tools"><button class="btn alt" data-a="0">Annuler</button><button class="btn" data-a="1">Enregistrer</button></div></div>`;
  md.hidden = false; md.onkeydown = null;
  md.querySelector('[name="title"]').focus();
  md.onclick = async e => {
    const b = e.target.closest('[data-a]');
    if (!b) { if (e.target === md) md.hidden = true; return; }
    if (b.dataset.a === '0') { md.hidden = true; return; }
    const f = n => md.querySelector(`[name="${n}"]`);
    const o = OV.tracks[t.id] = OV.tracks[t.id] || {};
    o.title = f('title').value.trim() || t.title;
    const ar = f('artists').value.split(',').map(s => s.trim()).filter(Boolean); if (ar.length) o.artists = ar;
    const alb = f('album').value.trim(); if (alb) o.album = alb;
    const y = parseInt(f('year').value, 10); if (y) o.year = y;
    const g = f('genre').value.trim(); if (g) o.genre = g;
    const re = f('research').checked; if (re) o.research = true;
    md.hidden = true;
    if (await saveOV()) { await reload(); if (re) runIndexer(); else toast('Infos enregistrées'); }
  };
}

function openMenu(t, x, y) {
  if (!t) return;
  const mn = $('#menu'), inPl = view.name === 'playlist';
  mn.innerHTML = `<button data-m="next">Lire ensuite</button><button data-m="queue">Ajouter à la file d’attente</button><button data-m="like">${likes.has(t.id) ? 'Retirer des titres likés' : 'Ajouter aux titres likés'}</button><hr><div class="mt">Ajouter à une playlist</div><button data-m="newpl">+ Nouvelle playlist…</button>${PL.map(p => `<button data-m="pl" data-pl-id="${p.id}">${esc(p.name)}</button>`).join('')}${inPl ? '<hr><button data-m="unpl">Retirer de cette playlist</button>' : ''}<hr>${t.albumKey ? '<button data-m="album">Aller à l’album</button>' : ''}<button data-m="artist">Aller à l’artiste</button><hr><button data-m="edit">Modifier les infos…</button><button data-m="hide">Masquer</button><button data-m="trash">Mettre à la corbeille</button>`;
  mn.style.left = x + 'px'; mn.style.top = y + 'px'; mn.hidden = false;
  const r = mn.getBoundingClientRect();
  mn.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  mn.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  mn.onclick = async e => {
    const b = e.target.closest('[data-m]'); if (!b) return; mn.hidden = true;
    switch (b.dataset.m) {
      case 'next': addNext(t); break;
      case 'queue': addQueue(t); break;
      case 'like': toggleLike(t.id); break;
      case 'newpl': { const n = await ask('Nom de la playlist'); if (n) { PL.push({ id: uid(), name: n, tracks: [t.id], pinned: false, created: Date.now() }); savePL(); toast(`Ajouté à « ${n} »`); } break; }
      case 'pl': { const p = PL.find(q => q.id === b.dataset.plId); if (p) { if (!p.tracks.includes(t.id)) p.tracks.push(t.id); savePL(); toast(`Ajouté à « ${p.name} »`); } break; }
      case 'unpl': { const p = PL.find(q => q.id === view.arg); if (p) { p.tracks = p.tracks.filter(q => q !== t.id); savePL(); go('playlist', p.id, false); } break; }
      case 'album': go('album', t.albumKey); break;
      case 'artist': go('artist', norm(t.artist)); break;
      case 'edit': editTrack(t); break;
      case 'hide': await setFlags([[t.id, 'hidden', true]]); toast('Morceau masqué (Réglages > Réparateur > Masqués)'); break;
      case 'trash': await setFlags([[t.id, 'trashed', true]]); toast('Mis à la corbeille'); break;
    }
  };
}
function vSettings(m) {
  const nFix = (L.all || []).filter(t => !t.ok && !t.trashed).length;
  m.innerHTML = head('Réglages', '') + `<section class="set">
    <h2>Apparence</h2><button class="item" data-go="themes"><span>Thèmes</span><span class="t2">${(THEMES[CFG.theme] || [''])[0]} ›</span></button>
    <h2>Lecture</h2>${tog('xfade', 'Fondu enchaîné')}
    <label class="item"><span>Durée du fondu</span><span class="rl"><input type="range" min="1" max="12" step="1" value="${CFG.xfadeDur}" data-range="xfadeDur"><b>${CFG.xfadeDur} s</b></span></label>
    ${tog('xfadeNoAlbum', 'Pas de fondu à l’intérieur d’un album')}
    ${tog('gapless', 'Lecture sans blanc entre les morceaux')}
    ${tog('shuffleNoInterludes', 'Exclure les intros et interludes de l’aléatoire')}
    <h2>Son</h2>${tog('norm', 'Volume harmonisé')}
    <button class="item" data-go="eq"><span>Égaliseur</span><span class="t2">${EQN[CFG.eq] || 'Plat'} ›</span></button>
    <h2>Bibliothèque</h2><button class="item" data-go="repair"><span>Réparateur de bibliothèque</span><span class="t2">${nFix ? nFix + ' à corriger ' : ''}›</span></button>
    ${tog('hideDups', 'Masquer les doublons')}
    <div class="item"><span>${L.tracks.length} titres · ${L.albums.length} albums · ${L.artists.length} artistes</span></div>
    <button class="item" id="reload"><span>Recharger la bibliothèque</span></button>
    <button class="item" id="reindex"><span>Relancer le référencement complet</span></button></section>`;
  $('#reload').onclick = reload;
  $('#reindex').onclick = () => runIndexer();
}
function go(name, arg, push = true) {
  if (push && view.name) hist.push({ name: view.name, arg: view.arg, scroll: $('#main').scrollTop });
  view = { name, arg, list: [] };
  const top = TOP[name] || name;
  $$('.nav').forEach(b => b.classList.toggle('on', b.dataset.view === top || (name === 'playlist' && b.dataset.pin === arg)));
  const m = $('#main'); VIEWS[name](m, arg); m.scrollTop = 0; markPlaying();
}
/* ========== BLOC 4 : ecran En cours, couleurs, visualiseur, carte de paroles, recherche paroles ========== */
for (const [k, v] of Object.entries({ dynColor: true, viz: false })) if (!(k in CFG)) CFG[k] = v;

/* Couleurs */
function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; }
function hsl2rgb(h, s, l) { const f = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }; if (!s) return [l, l, l].map(v => Math.round(v * 255)); const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map(v => Math.round(v * 255)); }
const colorCache = new Map();
function coverColor(url) {
  return new Promise(res => {
    if (!url) return res(null);
    if (colorCache.has(url)) return res(colorCache.get(url));
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 32;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 32, 32);
        const d = x.getImageData(0, 0, 32, 32).data, B = new Map();
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = mx / 255, s = mx ? (mx - mn) / mx : 0;
          if (v < 0.15) continue;
          const k = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5), w = 0.15 + s * v * 2;
          const e = B.get(k) || [0, 0, 0, 0]; e[0] += r * w; e[1] += g * w; e[2] += b * w; e[3] += w; B.set(k, e);
        }
        let best = null; for (const e of B.values()) if (!best || e[3] > best[3]) best = e;
        const col = best ? [best[0] / best[3], best[1] / best[3], best[2] / best[3]] : null;
        colorCache.set(url, col); res(col);
      } catch { res(null); }
    };
    im.onerror = () => res(null); im.src = url;
  });
}
let lastCol = null;
function applyDyn(col) {
  lastCol = col; const s = document.body.style;
  const off = () => { s.removeProperty('--accent'); s.removeProperty('--accent-t'); s.removeProperty('--dyn'); };
  if (!CFG.dynColor || !col) return off();
  let [h, sat, l] = rgb2hsl(...col);
  if (sat < 0.12) return off();
  sat = Math.max(sat, 0.45);
  l = CFG.theme === 'clair' ? Math.min(Math.max(l, 0.32), 0.45) : Math.min(Math.max(l, 0.55), 0.7);
  const [r, g, b] = hsl2rgb(h, sat, l);
  s.setProperty('--accent', `rgb(${r},${g},${b})`);
  s.setProperty('--accent-t', (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#000' : '#fff');
  s.setProperty('--dyn', `rgb(${col.map(Math.round).join(',')})`);
}

/* Ecran En cours */
$('#lyrics').insertAdjacentHTML('afterbegin', `<div id="nf"><img id="nfCover" alt=""><div id="nfTitle" class="nfT"></div><div id="nfArtist" class="nfA"></div><div class="nfBtns"><button id="nfLike" class="icon" title="J'aime"></button><button id="nfCard" class="btn alt sm">Carte de paroles</button></div><canvas id="viz"></canvas></div>`);
$('#lyrics').insertAdjacentHTML('beforeend', `<div id="cardBar" hidden><span id="cardN"></span><button class="btn alt sm" id="cardCancel">Annuler</button><button class="btn sm" id="cardGo">Créer la carte</button></div>`);
function updLike() {
  const cur = P.queue[P.i], on = !!cur && likes.has(cur.id);
  for (const b of [$('#bLike'), $('#nfLike')]) { if (!b) continue; b.classList.toggle('on', on); b.innerHTML = ic(on ? 'heart' : 'heartO'); }
}
function showNow(t) {
  $('#npTitle').textContent = t.title; $('#npArtist').textContent = t.artists.join(', ');
  const c = $('#npCover'); c.src = t.coverUrl || ''; c.style.visibility = t.coverUrl ? '' : 'hidden';
  const nc = $('#nfCover'); if (nc) { nc.src = t.coverUrl || ''; nc.style.visibility = t.coverUrl ? '' : 'hidden'; $('#nfTitle').textContent = t.title; $('#nfArtist').textContent = t.artists.join(', '); }
  document.title = t.title + ' · ' + t.artist;
  $('#lyrics').style.setProperty('--bgimg', t.coverUrl ? `url("${t.coverUrl}")` : 'none');
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artists.join(', '), album: t.album || '', artwork: t.coverUrl ? [{ src: t.coverUrl, sizes: '1000x1000', type: 'image/jpeg' }] : [] }); } catch { }
  updLike(); endSel();
  coverColor(t.coverUrl).then(col => { if (P.queue[P.i] === t) applyDyn(col); });
}
function loop() { if ($('#lyrics').hidden) return; if (!lyrSel) syncLyrics(); requestAnimationFrame(loop); }
function toggleLyrics(force) {
  const el = $('#lyrics');
  el.hidden = force === undefined ? !el.hidden : !force;
  $('#bLyr').classList.toggle('on', !el.hidden);
  if (!el.hidden) { lyrCur = -1; loop(); if (CFG.viz && ensureViz()) vizLoop(); } else endSel();
}
$('#nfLike').onclick = () => { const t = P.queue[P.i]; if (t) toggleLike(t.id); };

/* Visualiseur */
function ensureViz() {
  if (FX.an) return true;
  if (!ensureGraph()) return false;
  FX.an = FX.ctx.createAnalyser(); FX.an.fftSize = 512; FX.an.smoothingTimeConstant = 0.82;
  FX.dry.connect(FX.an); FX.wet.connect(FX.an); FX.vbuf = new Uint8Array(FX.an.frequencyBinCount);
  return true;
}
function vizLoop() {
  const cv = $('#viz');
  if (!CFG.viz || $('#lyrics').hidden || !FX.an) { cv.classList.remove('on'); return; }
  cv.classList.add('on');
  const W = Math.round(cv.clientWidth * devicePixelRatio), H = Math.round(cv.clientHeight * devicePixelRatio);
  if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H;
  const x = cv.getContext('2d'); FX.an.getByteFrequencyData(FX.vbuf); x.clearRect(0, 0, W, H);
  const N = 40, step = W / N, bw = step * 0.62;
  x.fillStyle = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#fff';
  for (let i = 0; i < N; i++) {
    const a = Math.floor(Math.pow(i / N, 1.7) * FX.vbuf.length * 0.7) + 1, v = FX.vbuf[a] / 255, h = Math.max(3 * devicePixelRatio, v * v * H);
    x.beginPath(); x.roundRect(i * step + (step - bw) / 2, H - h, bw, h, bw / 2); x.fill();
  }
  requestAnimationFrame(vizLoop);
}

/* Carte de paroles */
let lyrSel = null;
function updSel() { $('#cardN').textContent = lyrSel.size ? `${lyrSel.size} ligne${lyrSel.size > 1 ? 's' : ''} sur 5` : 'Clique jusqu’à 5 lignes'; $('#cardGo').disabled = !lyrSel.size; }
function startSel() {
  if (!lyr || lyr.none || !lyr.lines.length) return toast('Pas de paroles pour ce morceau');
  lyrSel = new Set(); $('#lyrBody').classList.add('select'); $$('#lyrBody p.on').forEach(p => p.classList.remove('on')); $('#cardBar').hidden = false; updSel();
}
function endSel() { lyrSel = null; const b = $('#lyrBody'); if (b) b.classList.remove('select'); $$('#lyrBody p.sel').forEach(p => p.classList.remove('sel')); const cb = $('#cardBar'); if (cb) cb.hidden = true; lyrCur = -1; }
$('#lyrBody').onclick = e => {
  const p = e.target.closest('p[data-l]'); if (!p) return;
  if (lyrSel) {
    const i = +p.dataset.l;
    if (lyrSel.has(i)) { lyrSel.delete(i); p.classList.remove('sel'); } else if (lyrSel.size < 5) { lyrSel.add(i); p.classList.add('sel'); }
    return updSel();
  }
  if (p.dataset.t !== undefined) { audio.currentTime = +p.dataset.t; if (audio.paused) audio.play(); }
};
$('#nfCard').onclick = startSel;
$('#cardCancel').onclick = endSel;
$('#cardGo').onclick = () => makeCard().catch(() => toast('Impossible de créer l’image'));
const clipTxt = (x, s, w) => { if (x.measureText(s).width <= w) return s; while (s && x.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
function wrapTxt(x, s, w) { const out = []; let cur = ''; for (const word of s.split(/\s+/)) { const t = cur ? cur + ' ' + word : word; if (x.measureText(t).width > w && cur) { out.push(cur); cur = word; } else cur = t; } if (cur) out.push(cur); return out; }
async function makeCard() {
  const t = P.queue[P.i]; if (!t || !lyrSel || !lyrSel.size) return;
  const lines = [...lyrSel].sort((a, b) => a - b).map(i => lyr.lines[i].text).filter(Boolean);
  const W = 1080, H = 1350, pad = 90, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.textBaseline = 'top';
  const col = (await coverColor(t.coverUrl)) || [40, 40, 55];
  const [h, s] = rgb2hsl(...col), top = hsl2rgb(h, Math.min(1, s + 0.1), 0.34), bot = hsl2rgb(h, Math.min(1, s), 0.12);
  const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgb(${top})`); gr.addColorStop(1, `rgb(${bot})`); x.fillStyle = gr; x.fillRect(0, 0, W, H);
  const im = t.coverUrl ? await new Promise(r => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = t.coverUrl; }) : null;
  if (im) { x.save(); x.beginPath(); x.roundRect(pad, pad, 150, 150, 18); x.clip(); x.drawImage(im, pad, pad, 150, 150); x.restore(); }
  const tx = im ? pad + 180 : pad, tw = W - tx - pad;
  x.fillStyle = '#fff'; x.font = '700 46px "Segoe UI", sans-serif'; x.fillText(clipTxt(x, t.title, tw), tx, pad + 26);
  x.fillStyle = 'rgba(255,255,255,.75)'; x.font = '500 34px "Segoe UI", sans-serif'; x.fillText(clipTxt(x, t.artists.join(', '), tw), tx, pad + 86);
  let fs = 72, wr = [];
  for (; fs >= 36; fs -= 4) { x.font = `800 ${fs}px "Segoe UI", sans-serif`; wr = lines.flatMap(l => wrapTxt(x, l, W - pad * 2)); if (wr.length * fs * 1.25 <= H - 330 - 170) break; }
  const lh = fs * 1.25; let y = 330 + Math.max(0, (H - 330 - 170 - wr.length * lh) / 2);
  x.fillStyle = '#fff'; for (const l of wr) { x.fillText(l, pad, y); y += lh; }
  x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '600 28px "Segoe UI", sans-serif'; x.fillText('Ma Musique', pad, H - pad - 28);
  const url = c.toDataURL('image/png'), md = $('#modal');
  md.innerHTML = `<div class="box card-prev"><img src="${url}" alt=""><div class="tools"><button class="btn alt" data-c="close">Fermer</button><button class="btn alt" data-c="copy">Copier</button><button class="btn" data-c="save">Enregistrer</button></div></div>`;
  md.hidden = false; md.onkeydown = null;
  md.onclick = async e => {
    const b = e.target.closest('[data-c]'); if (!b) { if (e.target === md) md.hidden = true; return; }
    if (b.dataset.c === 'close') md.hidden = true;
    else if (b.dataset.c === 'copy') { try { const blob = await new Promise(r => c.toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Image copiée, colle-la où tu veux'); } catch { toast('Copie impossible, utilise Enregistrer'); } }
    else { const a = document.createElement('a'); a.href = url; a.download = (t.title + ' - paroles.png').replace(/[\\/:*?"<>|]/g, ''); document.body.appendChild(a); a.click(); a.remove(); toast('Image enregistrée'); }
  };
  endSel();
}

/* Recherche dans les paroles */
const LYR = { idx: null, loading: null };
const clean2 = s => norm(s).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
function loadLyrIdx() {
  if (LYR.idx) return Promise.resolve(LYR.idx);
  if (LYR.loading) return LYR.loading;
  LYR.loading = (async () => {
    const idx = new Map(), ts = L.all.filter(t => t.lyrics === 'lrc' || t.lyrics === 'txt');
    for (let i = 0; i < ts.length; i += 40) await Promise.all(ts.slice(i, i + 40).map(async t => {
      try {
        const s = await (await fetch(src(LIB + 'lyrics\\' + t.id + '.' + t.lyrics))).text();
        const lines = s.split(/\r?\n/).map(l => l.replace(/\[[^\]]*\]/g, '').trim()).filter(Boolean), n = lines.map(clean2);
        idx.set(t.id, { lines, n, j: ' ' + n.join(' ') + ' ' });
      } catch { }
    }));
    LYR.idx = idx; return idx;
  })();
  return LYR.loading;
}
let lyrMode = false;
function vSongs(m) {
  m.innerHTML = head('Morceaux', '', `<input id="q" type="search"><button class="chip${lyrMode ? ' on' : ''}" id="lyrMode">Dans les paroles</button><select id="sort">${opts({ title: 'Titre A-Z', artist: 'Artiste', added: 'Ajouts récents', year: 'Année', plays: 'Plus écoutés' }, CFG.sort)}</select>${playBtns}`) + `<div id="list" class="list"></div>`;
  const setPh = () => { $('#q').placeholder = lyrMode ? 'Tape une phrase des paroles…' : 'Rechercher un titre, un artiste, un album…'; $('#lyrMode').classList.toggle('on', lyrMode); };
  const draw = async () => {
    const raw = lyrMode ? clean2($('#q').value) : norm($('#q').value), q = raw.split(/\s+/).filter(Boolean);
    let list, snip = null;
    if (lyrMode && q.length) {
      if (!LYR.idx) { $('#cnt').textContent = ''; $('#list').innerHTML = '<p class="t2">Chargement des paroles…</p>'; await loadLyrIdx(); if (view.name !== 'songs') return; }
      snip = new Map();
      list = L.tracks.filter(t => {
        const e = LYR.idx.get(t.id); if (!e || !q.every(w => e.j.includes(w))) return false;
        let k = e.n.findIndex(l => l.includes(raw)); if (k < 0) k = e.n.findIndex(l => l.includes(q[0]));
        snip.set(t.id, { line: e.lines[Math.max(0, k)], exact: e.j.includes(raw) ? 1 : 0 }); return true;
      });
      list.sort((a, b) => (snip.get(b.id).exact - snip.get(a.id).exact) || sorters[CFG.sort](a, b));
    } else list = L.tracks.filter(t => q.every(w => t.n.includes(w))).sort(sorters[CFG.sort]);
    view.list = list; $('#cnt').textContent = list.length + ' titres';
    $('#list').innerHTML = list.map((t, i) => { const h = rowHTML(t, i), s = snip && snip.get(t.id); return s ? h.replace('<div class="t2">', `<div class="t2"><i class="snip">« ${esc(s.line)} »</i> · `) : h; }).join('');
    markPlaying();
  };
  $('#q').oninput = draw;
  $('#lyrMode').onclick = () => { lyrMode = !lyrMode; setPh(); draw(); $('#q').focus(); };
  $('#sort').onchange = e => { CFG.sort = e.target.value; saveCfg(); draw(); };
  setPh(); draw();
}
VIEWS.songs = vSongs;

/* Reglages : options d'apparence */
const _setBase = VIEWS.settings;
VIEWS.settings = (m, a) => { _setBase(m, a); const th = m.querySelector('[data-go="themes"]'); if (th) th.insertAdjacentHTML('afterend', tog('dynColor', 'Couleurs selon la pochette') + tog('viz', 'Visualiseur audio (écran En cours)')); };
$('#main').addEventListener('change', e => {
  const k = e.target.dataset.cfg;
  if (k === 'dynColor') applyDyn(lastCol);
  if (k === 'viz' && CFG.viz) ensureViz();
});
/* ========== BLOC 5 : mix, stats, Wrapped, succes, skips ========== */
if (!('skipLearn' in CFG)) CFG.skipLearn = false;
const DAY = 864e5;
const p2 = n => String(n).padStart(2, '0');
const ym = d => d.getFullYear() + '-' + p2(d.getMonth() + 1);
const ymd = d => ym(d) + '-' + p2(d.getDate());
const skips = store.get('skips', {}), secs = store.get('secs', {}), dsecs = store.get('dsecs', {});
let HIST = store.get('hist', []);
const ach = new Set(store.get('ach', []));
let achInit = false;
const shuffleArr = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function spaced(a) {
  for (let i = 1; i < a.length; i++) {
    if (norm(a[i].artist) !== norm(a[i - 1].artist)) continue;
    for (let j = i + 1; j < a.length; j++) if (norm(a[j].artist) !== norm(a[i - 1].artist)) { [a[i], a[j]] = [a[j], a[i]]; break; }
  }
  return a;
}
const weighted = (list, n) => list.map(t => [Math.pow(Math.random(), 1 / (1 + (plays[t.id] || 0) + (likes.has(t.id) ? 3 : 0))), t]).sort((a, b) => b[0] - a[0]).slice(0, n).map(z => z[1]);

/* Ecoutes, temps d'ecoute, skips */
function countPlay(t) {
  if (!achInit) { achInit = true; checkAch(true); }
  P.counted = true; plays[t.id] = (plays[t.id] || 0) + 1; store.set('plays', plays);
  HIST.unshift({ id: t.id, at: Date.now() }); if (HIST.length > 20000) HIST.length = 20000; store.set('hist', HIST);
  checkAch();
}
let lastT = null, secsDirty = 0;
function trackTime(c) {
  if (audio.paused || lastT === null) { lastT = c; return; }
  const dt = (c - lastT) / (audio.playbackRate || 1); lastT = c;
  if (dt <= 0 || dt > 2) return;
  const now = new Date(), mk = ym(now), dk = ymd(now);
  secs[mk] = (secs[mk] || 0) + dt; dsecs[dk] = (dsecs[dk] || 0) + dt; secsDirty += dt;
  if (secsDirty > 15) {
    secsDirty = 0; store.set('secs', secs);
    const ks = Object.keys(dsecs).sort(); while (ks.length > 420) delete dsecs[ks.shift()];
    store.set('dsecs', dsecs);
    if (achInit) checkAch(); else { achInit = true; checkAch(true); }
  }
}
audio.ontimeupdate = () => {
  const d = audio.duration || 0, c = audio.currentTime;
  if (!seeking && d) $('#seek').value = Math.round(c / d * 1000);
  $('#tCur').textContent = fmt(c); $('#tDur').textContent = fmt(d);
  const t = P.queue[P.i];
  if (t && !P.counted && d && c > Math.min(30, d / 2)) countPlay(t);
  if (Date.now() - lastSave > 5000) { lastSave = Date.now(); store.set('lastPos', c); }
  trackTime(c);
};
function playAt(i) {
  const t = P.queue[i]; if (!t) return;
  const prev = P.queue[P.i];
  if (prev && prev !== t && !P.counted && !X.starting && audio.currentTime > 1) { skips[prev.id] = (skips[prev.id] || 0) + 1; store.set('skips', skips); }
  if (!X.starting) cancelFade();
  P.added = (P.i < 0 || i <= P.i) ? 0 : Math.max(0, (P.added || 0) - (i - P.i));
  P.i = i; P.counted = false; lastT = null;
  audio.src = src(MUS + t.file); audio.play().catch(() => { });
  showNow(t); loadLyrics(t); markPlaying(); drawQueue();
  store.set('last', { id: t.id, list: P.queue.map(x => x.id) }); store.set('lastPos', 0);
}
function smartShuffle(arr) {
  let a = arr.filter(t => !(CFG.shuffleNoInterludes && t.interlude));
  if (!a.length) a = arr.slice();
  if (CFG.skipLearn) a = a.map(t => [Math.pow(Math.random(), 1 / (1 / (1 + Math.max(0, (skips[t.id] || 0) - (plays[t.id] || 0) * 0.5)))), t]).sort((x, y) => y[0] - x[0]).map(z => z[1]);
  else a = shuffleArr(a);
  return spaced(a);
}

/* Succes */
const ACH = [
  ['p1', 'Première écoute', 'Écouter un morceau', s => s.plays, 1],
  ['p100', 'Centurion', '100 écoutes', s => s.plays, 100],
  ['p1k', 'Mélomane', '1 000 écoutes', s => s.plays, 1000],
  ['p10k', 'Légende', '10 000 écoutes', s => s.plays, 10000],
  ['h10', '10 heures', '10 h d’écoute', s => s.hours, 10],
  ['h100', '100 heures', '100 h d’écoute', s => s.hours, 100],
  ['h500', 'Accro', '500 h d’écoute', s => s.hours, 500],
  ['u100', 'Explorateur', '100 titres différents écoutés', s => s.uniq, 100],
  ['u500', 'Grand explorateur', '500 titres différents écoutés', s => s.uniq, 500],
  ['u1k', 'Tour complet', '1 000 titres différents écoutés', s => s.uniq, 1000],
  ['loop50', 'Obsession', 'Écouter le même son 50 fois', s => s.maxTrack, 50],
  ['fan100', 'Fan absolu', '100 écoutes d’un même artiste', s => s.maxArtist, 100],
  ['like10', 'Coup de cœur', '10 titres likés', s => s.likes, 10],
  ['like100', 'Cœur d’artichaut', '100 titres likés', s => s.likes, 100],
  ['pl5', 'DJ', 'Créer 5 playlists', s => s.pls, 5],
  ['night50', 'Noctambule', '50 écoutes entre minuit et 5 h', s => s.night, 50],
  ['morning50', 'Lève-tôt', '50 écoutes entre 5 h et 8 h', s => s.morning, 50],
  ['day5', 'Marathon', '5 h d’écoute en une journée', s => s.maxDay, 5]
];
function achStats() {
  const pv = Object.values(plays), byA = new Map();
  for (const [id, n] of Object.entries(plays)) { const t = L.byId.get(id); if (t) { const k = norm(t.artist); byA.set(k, (byA.get(k) || 0) + n); } }
  let night = 0, morning = 0;
  for (const h of HIST) { const hr = new Date(h.at).getHours(); if (hr < 5) night++; else if (hr < 8) morning++; }
  return { plays: pv.reduce((a, b) => a + b, 0), hours: Object.values(secs).reduce((a, b) => a + b, 0) / 3600, uniq: pv.length, maxTrack: Math.max(0, ...pv), maxArtist: Math.max(0, ...byA.values()), likes: likes.size, pls: PL.length, night, morning, maxDay: Math.max(0, ...Object.values(dsecs)) / 3600 };
}
function checkAch(silent) {
  const st = achStats(); let n = 0;
  for (const [id, name, , f, goal] of ACH) if (!ach.has(id) && f(st) >= goal) { ach.add(id); if (!silent) setTimeout(() => toast('🏆 Succès débloqué : ' + name), 700 * n++); }
  store.set('ach', [...ach]);
}

/* Mix */
let MIXES = new Map();
const SLOTS = [[0, 5, 'Ton mix de la nuit', 'la nuit'], [5, 12, 'Ton mix du matin', 'le matin'], [12, 18, 'Ton mix de l’après-midi', 'l’après-midi'], [18, 24, 'Ton mix du soir', 'le soir']];
const slotOf = h => SLOTS.find(s => h >= s[0] && h < s[1]);
function lastPlayedMap() { const m = new Map(); for (const h of HIST) if (!m.has(h.id)) m.set(h.id, h.at); return m; }
function buildMixes() {
  MIXES = new Map();
  const now = Date.now(), last = lastPlayedMap(), avail = new Map(L.tracks.map(t => [t.id, t])), T = L.tracks.filter(t => !t.interlude);
  const add = (id, title, sub, list, min = 8) => MIXES.set(id, { id, title, sub, list: spaced(list.filter(Boolean)), ok: list.length >= min });
  const c14 = new Map();
  for (const h of HIST) { if (h.at < now - 14 * DAY) break; if (avail.has(h.id)) c14.set(h.id, (c14.get(h.id) || 0) + 1); }
  add('loop', 'En boucle en ce moment', 'Tes sons les plus écoutés ces 2 dernières semaines', [...c14].filter(x => x[1] >= 2).sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => avail.get(x[0])));
  const sl = slotOf(new Date().getHours()), cm = new Map();
  for (const h of HIST) if (slotOf(new Date(h.at).getHours()) === sl && avail.has(h.id)) cm.set(h.id, (cm.get(h.id) || 0) + 1);
  let mo = [...cm].sort((a, b) => b[1] - a[1]).slice(0, 35).map(x => avail.get(x[0]));
  const moOk = mo.length >= 8;
  if (moOk && mo.length < 30) mo = mo.concat(shuffleArr(T.filter(t => likes.has(t.id) && !mo.includes(t))).slice(0, 30 - mo.length));
  add('moment', sl[2], 'Ce que tu écoutes le plus ' + sl[3], moOk ? shuffleArr(mo) : mo);
  let re = shuffleArr(T.filter(t => (plays[t.id] || 0) >= 1 && now - (last.get(t.id) || 0) > 45 * DAY).sort((a, b) => (plays[b.id] || 0) - (plays[a.id] || 0)).slice(0, 60)).slice(0, 40);
  if (re.length < 25) re = re.concat(shuffleArr(T.filter(t => !plays[t.id] && !re.includes(t))).slice(0, 40 - re.length));
  add('redec', 'Redécouvertes', 'Des sons que tu n’as pas écoutés depuis longtemps', re);
  add('decouv', 'Jamais écoutés', 'Des sons de ta bibliothèque que tu n’as jamais lancés', shuffleArr(T.filter(t => !plays[t.id])).slice(0, 50));
  add('likes', 'Tes favoris mélangés', 'Tes titres likés dans le désordre', shuffleArr(T.filter(t => likes.has(t.id))).slice(0, 80), 5);
  const g = new Map(); for (const t of T) if (t.genre) g.set(t.genre, (g.get(t.genre) || 0) + 1 + (plays[t.id] || 0));
  [...g].sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([gn]) => add('g:' + gn, 'Mix ' + gn, 'Le meilleur de ton ' + gn, weighted(T.filter(t => t.genre === gn), 50)));
  const ya = now - 365 * DAY, yl = [], seen = new Set();
  for (const h of HIST) if (Math.abs(h.at - ya) < 3 * DAY && avail.has(h.id) && !seen.has(h.id)) { seen.add(h.id); yl.push(avail.get(h.id)); }
  const first = HIST.length ? HIST[HIST.length - 1].at : now;
  MIXES.set('year', { id: 'year', title: 'Il y a un an', sub: yl.length ? 'Ce que tu écoutais à la même époque l’an dernier' : 'Disponible à partir du ' + new Date(first + 365 * DAY).toLocaleDateString('fr-FR'), list: yl, ok: yl.length >= 3 });
}
function buildRadio(key) {
  const x = L.artistMap.get(key); if (!x) return null;
  const own = shuffleArr(x.tracks.filter(t => !t.interlude)).slice(0, 15);
  const genres = new Set(x.tracks.map(t => t.genre).filter(Boolean)), co = new Map();
  for (let i = 0; i < HIST.length - 1; i++) {
    const a = L.byId.get(HIST[i].id), b = L.byId.get(HIST[i + 1].id);
    if (!a || !b || HIST[i].at - HIST[i + 1].at > 30 * 60e3) continue;
    const ka = norm(a.artist), kb = norm(b.artist);
    if (ka === key && kb !== key) co.set(kb, (co.get(kb) || 0) + 1);
    if (kb === key && ka !== key) co.set(ka, (co.get(ka) || 0) + 1);
  }
  const others = shuffleArr(L.tracks.filter(t => !t.interlude && norm(t.artist) !== key).map(t => [(co.get(norm(t.artist)) || 0) * 3 + (genres.has(t.genre) ? 1.5 : 0) + Math.min(2, (plays[t.id] || 0) * 0.3) + (likes.has(t.id) ? 1 : 0) + Math.random() * 2, t]).sort((a, b) => b[0] - a[0]).slice(0, 35).map(z => z[1]));
  const mix = []; let o = 0, k = 0;
  while (o < own.length || k < others.length) { if (o < own.length) mix.push(own[o++]); for (let j = 0; j < 2 && k < others.length; j++) mix.push(others[k++]); }
  const m = { id: 'radio:' + key, title: 'Radio ' + x.name, sub: 'Inspirée de ' + x.name + ' et de tes écoutes', list: spaced(mix), ok: true, radio: key };
  MIXES.set(m.id, m); return m;
}
const mixCover = list => { const c = [...new Set(list.map(t => t.coverUrl).filter(Boolean))].slice(0, 4); return c.length >= 4 ? `<div class="mosaic">${c.map(u => `<img src="${u}" alt="">`).join('')}</div>` : c.length ? `<img src="${c[0]}" alt="">` : `<div class="mosaic empty">${ic('queue')}</div>`; };
function topArtistsList(n) {
  const c = new Map(); for (const [id, v] of Object.entries(plays)) { const t = L.byId.get(id); if (t) { const k = norm(t.artist); c.set(k, (c.get(k) || 0) + v); } }
  let r = [...c].sort((a, b) => b[1] - a[1]).map(([k]) => L.artistMap.get(k)).filter(Boolean).slice(0, n);
  if (r.length < n) r = r.concat([...L.artists].sort((a, b) => b.tracks.length - a.tracks.length).filter(x => !r.includes(x)).slice(0, n - r.length));
  return r;
}
function vMixes(m) {
  buildMixes();
  const card = x => `<div class="card${x.ok ? '' : ' off'}"${x.ok ? ` data-mix="${esc(x.id)}"` : ''}>${mixCover(x.list)}<div class="t1">${esc(x.title)}</div><div class="t2">${x.ok ? x.list.length + ' titres · ' + esc(x.sub) : (x.id === 'year' ? esc(x.sub) : 'Écoute encore quelques sons pour le débloquer')}</div></div>`;
  m.innerHTML = head('Mix', 'Générés à partir de tes écoutes') + `<div class="grid">${[...MIXES.values()].map(card).join('')}</div>`
    + `<h2>Radios de tes artistes</h2><div class="grid">${topArtistsList(6).map(x => `<div class="card art" data-radio="${esc(x.key)}">${avatar(x)}<div class="t1">Radio ${esc(x.name)}</div></div>`).join('')}</div>`;
}
function vMix(m, id) {
  if (!MIXES.has(id)) { if (String(id).startsWith('radio:')) buildRadio(id.slice(6)); else buildMixes(); }
  const x = MIXES.get(id); if (!x) return go('mixes', null, false);
  view.list = x.list;
  m.innerHTML = `<button class="back">‹ Retour</button><section class="hero">${mixCover(x.list)}<div><div class="kind">${x.radio ? 'Radio' : 'Mix'}</div><h1>${esc(x.title)}</h1><div class="sub">${esc(x.sub)} · ${x.list.length} titres</div><div class="tools">${playBtns}<button class="btn alt" id="remix">Régénérer</button></div></div></section><div class="list">${x.list.map((t, i) => rowHTML(t, i)).join('')}</div>`;
  $('#remix').onclick = () => { if (x.radio) buildRadio(x.radio); else buildMixes(); go('mix', id, false); };
}

/* Stats et Wrapped */
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const hm = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), mn = Math.round(s % 3600 / 60); return h ? `${h} h ${p2(mn)}` : `${mn} min`; };
function vStats(m, per) {
  per = per || 'month';
  const d = new Date(), y = d.getFullYear(), mo = d.getMonth();
  const R = { month: [new Date(y, mo, 1), new Date(y, mo + 1, 1), 'Ce mois-ci'], prev: [new Date(y, mo - 1, 1), new Date(y, mo, 1), 'Le mois dernier'], year: [new Date(y, 0, 1), new Date(y + 1, 0, 1), 'Cette année'], all: [new Date(0), new Date(8.64e15), 'Depuis le début'] }[per];
  const from = +R[0], to = +R[1];
  const H = HIST.filter(h => h.at >= from && h.at < to);
  const sec = Object.entries(secs).filter(([k]) => { const [yy, mm] = k.split('-').map(Number), t = +new Date(yy, mm - 1, 1); return t >= from && t < to; }).reduce((s, [, v]) => s + v, 0);
  const ct = new Map(), ca = new Map(), cal = new Map(), cg = new Map(), sl = [0, 0, 0, 0];
  for (const h of H) {
    const t = L.byId.get(h.id); if (!t) continue;
    ct.set(t.id, (ct.get(t.id) || 0) + 1); const ak = norm(t.artist); ca.set(ak, (ca.get(ak) || 0) + 1);
    if (t.albumKey) cal.set(t.albumKey, (cal.get(t.albumKey) || 0) + 1);
    if (t.genre) cg.set(t.genre, (cg.get(t.genre) || 0) + 1);
    sl[SLOTS.indexOf(slotOf(new Date(h.at).getHours()))]++;
  }
  const top = (mp, n) => [...mp].sort((a, b) => b[1] - a[1]).slice(0, n);
  const tt = top(ct, 10).map(([id, v]) => [L.byId.get(id), v]);
  const ta = top(ca, 6).map(([k, v]) => [L.artistMap.get(k), v]).filter(z => z[0]);
  const tal = top(cal, 1).map(([k, v]) => [L.albumMap.get(k), v]).filter(z => z[0])[0];
  const tg = top(cg, 1)[0], bs = sl.indexOf(Math.max(...sl));
  const bars = []; for (let i = 11; i >= 0; i--) { const dt = new Date(y, mo - i, 1); bars.push([MOIS[dt.getMonth()], secs[ym(dt)] || 0]); }
  const mx = Math.max(1, ...bars.map(b => b[1]));
  const chips = `<div class="chips">${Object.entries({ month: 'Ce mois-ci', prev: 'Mois dernier', year: 'Cette année', all: 'Tout' }).map(([k, l]) => `<button class="chip${per === k ? ' on' : ''}" data-period="${k}">${l}</button>`).join('')}</div>`;
  const kpi = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
  let html = head(per === 'year' ? `Ton Wrapped ${y}` : 'Stats', R[2], chips);
  if (!H.length && !sec) html += `<p class="t2">Pas encore d’écoutes sur cette période. Lance un son 🎧</p>`;
  else {
    html += `<div class="kpis">${kpi(hm(sec), 'd’écoute')}${kpi(H.length, 'écoutes')}${kpi(ct.size, 'titres différents')}${kpi(ca.size, 'artistes')}</div><div class="wcards">`
      + (ta[0] ? `<div class="wc" data-artist="${esc(ta[0][0].key)}">${avatar(ta[0][0])}<div><span>Artiste n°1</span><b>${esc(ta[0][0].name)}</b><i>${ta[0][1]} écoutes</i></div></div>` : '')
      + (tt[0] ? `<div class="wc">${img(tt[0][0].coverUrl)}<div><span>Son n°1</span><b>${esc(tt[0][0].title)}</b><i>${tt[0][1]} écoutes</i></div></div>` : '')
      + (tal ? `<div class="wc" data-album="${esc(tal[0].key)}">${img(tal[0].coverUrl)}<div><span>Album n°1</span><b>${esc(tal[0].title)}</b><i>${tal[1]} écoutes</i></div></div>` : '')
      + (tg ? `<div class="wc"><div class="gicon">♪</div><div><span>Genre n°1</span><b>${esc(tg[0])}</b><i>${Math.round(tg[1] / H.length * 100)} % de tes écoutes</i></div></div>` : '')
      + (H.length ? `<div class="wc"><div class="gicon">◷</div><div><span>Ton moment</span><b>${esc(SLOTS[bs][3])}</b><i>${sl[bs]} écoutes</i></div></div>` : '')
      + `</div>`;
    if (ta.length) html += `<h2>Top artistes</h2><div class="grid">${ta.map(([x, v], i) => `<div class="card art" data-artist="${esc(x.key)}">${avatar(x)}<div class="t1">${i + 1}. ${esc(x.name)}</div><div class="t2">${v} écoutes</div></div>`).join('')}</div>`;
    if (tt.length) { view.list = tt.map(z => z[0]); html += `<h2>Top titres</h2><div class="list">${tt.map(([t, v], i) => rowHTML(t, i).replace('<div class="alb">', `<div class="alb">${v} écoute${v > 1 ? 's' : ''} · `)).join('')}</div>`; }
  }
  html += `<h2>Temps d’écoute par mois</h2><div class="bars">${bars.map(([l, v]) => `<div class="bar1" title="${hm(v)}"><div style="height:${Math.round(v / mx * 100)}%"></div><span>${l}</span></div>`).join('')}</div>`;
  const st = achStats();
  html += `<h2>Succès · ${ach.size}/${ACH.length}</h2><div class="achs">${ACH.map(([id, n, desc, f, goal]) => { const v = f(st), done = ach.has(id); return `<div class="ach${done ? ' done' : ''}"><div class="ai">${done ? '🏆' : '🔒'}</div><div class="am"><b>${n}</b><span>${desc}</span><div class="pg"><i style="width:${Math.min(100, v / goal * 100)}%"></i></div><small>${done ? 'Débloqué' : Math.floor(Math.min(v, goal)) + ' / ' + goal}</small></div></div>`; }).join('')}</div>`;
  m.innerHTML = html;
}

/* Branchements */
Object.assign(VIEWS, { mixes: vMixes, mix: vMix, stats: vStats });
TOP.mix = 'mixes';
$('#main').addEventListener('click', e => {
  const a = e.target.closest('[data-mix]'); if (a) { e.stopImmediatePropagation(); return go('mix', a.dataset.mix); }
  const r = e.target.closest('[data-radio]'); if (r) { e.stopImmediatePropagation(); const x = buildRadio(r.dataset.radio); if (x) go('mix', x.id); return; }
  const pe = e.target.closest('[data-period]'); if (pe) { e.stopImmediatePropagation(); go('stats', pe.dataset.period, false); }
}, true);
const _artBase5 = VIEWS.artist;
VIEWS.artist = (m, key) => { _artBase5(m, key); const tl = m.querySelector('.hero .tools'); if (tl) tl.insertAdjacentHTML('beforeend', `<button class="btn alt" data-radio="${esc(key)}">Radio</button>`); };
const _setBase5 = VIEWS.settings;
VIEWS.settings = (m, a) => { _setBase5(m, a); const it = m.querySelector('[data-cfg="shuffleNoInterludes"]'); if (it) it.closest('.item').insertAdjacentHTML('afterend', tog('skipLearn', 'Apprentissage des skips (les sons souvent passés sortent moins en aléatoire)')); };
/* ========== BLOC 6 : streaming, sommeil, mini-lecteur, dossier surveille, sauvegarde ========== */
for (const [k, v] of Object.entries({ streamer: false, watch: true })) if (!(k in CFG)) CFG[k] = v;
Object.assign(ICON, {
  moon: 'M12 3a9 9 0 109 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 01-4.4 2.26 5.4 5.4 0 01-3.14-9.8c-.44-.06-.9-.1-1.36-.1z',
  mini: 'M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z'
});
$('.right').insertAdjacentHTML('afterbegin', `<span id="liveChip" hidden>LIVE</span>`);
$('.right').insertAdjacentHTML('beforeend', `<button id="bSleep" class="icon" title="Minuteur de sommeil">${ic('moon')}</button><button id="bMini" class="icon" title="Mini-lecteur">${ic('mini')}</button>`);

/* Mode streamer */
function pushNow() {
  const t = P.queue[P.i], on = CFG.streamer && !!t;
  const j = on ? { on: true, playing: !audio.paused, title: t.title, artist: t.artists.join(', '), album: t.album || '', cover: t.cover || '', pos: audio.currentTime || 0, dur: audio.duration || t.duration || 0 } : { on: false };
  const song = on ? `${t.title} - ${t.artists.join(', ')}` : 'Aucun son en cours';
  try { T.core.invoke('set_now', { json: JSON.stringify(j), song }).catch(() => { }); } catch { }
}
const updLive = () => { $('#liveChip').hidden = !CFG.streamer; };
['play', 'pause', 'seeked', 'loadedmetadata'].forEach(ev => audio.addEventListener(ev, pushNow));
setInterval(() => { if (CFG.streamer && !audio.paused) pushNow(); }, 1000);

/* Minuteur de sommeil */
const SLEEP = { end: 0, eot: false };
document.body.insertAdjacentHTML('beforeend', `<div id="sleepPop" hidden><div class="mt">Minuteur de sommeil</div><div class="t2" id="sleepState"></div><div class="chips">${[15, 30, 45, 60, 90].map(n => `<button class="chip" data-sl="${n}">${n} min</button>`).join('')}<button class="chip" data-sl="eot">Fin du morceau</button><button class="chip" data-sl="0">Désactiver</button></div></div>`);
function updSleep() {
  const left = SLEEP.end ? Math.max(0, Math.ceil((SLEEP.end - Date.now()) / 60000)) : 0, on = SLEEP.eot || SLEEP.end > 0;
  const txt = SLEEP.eot ? 'Arrêt à la fin du morceau' : left ? `Arrêt dans ${left} min` : 'Désactivé';
  $('#bSleep').classList.toggle('on', on); $('#bSleep').title = on ? txt : 'Minuteur de sommeil';
  $('#sleepState').textContent = txt;
}
function setSleep(v) {
  SLEEP.end = 0; SLEEP.eot = false;
  if (v === 'eot') SLEEP.eot = true; else if (+v) SLEEP.end = Date.now() + v * 60000;
  updSleep(); if (v !== '0') toast(v === 'eot' ? 'Arrêt à la fin du morceau' : `Arrêt dans ${v} min`);
}
function doSleep() {
  SLEEP.end = 0; SLEEP.eot = false; updSleep();
  const v0 = vol(); let k = 0;
  const iv = setInterval(() => { k++; audio.volume = Math.max(0, v0 * (1 - k / 40)); if (k >= 40) { clearInterval(iv); audio.pause(); audio.volume = v0; toast('Bonne nuit 🌙'); } }, 200);
}
setInterval(() => { if (SLEEP.end && Date.now() >= SLEEP.end) doSleep(); else if (SLEEP.end) updSleep(); }, 1000);
$('#bSleep').onclick = e => { e.stopPropagation(); const s = $('#sleepPop'); s.hidden = !s.hidden; $('#fxPop').hidden = true; updSleep(); };
$('#sleepPop').onclick = e => { e.stopPropagation(); const c = e.target.closest('[data-sl]'); if (c) { setSleep(c.dataset.sl); $('#sleepPop').hidden = true; } };
document.addEventListener('click', e => { if (!e.target.closest('#sleepPop') && !e.target.closest('#bSleep')) $('#sleepPop').hidden = true; });
function next(auto) {
  if (auto && SLEEP.eot) { SLEEP.eot = false; updSleep(); audio.pause(); toast('Bonne nuit 🌙'); return; }
  if (auto && P.repeat === 'one') { audio.currentTime = 0; audio.play(); return; }
  if (P.i + 1 < P.queue.length) return playAt(P.i + 1);
  if (P.repeat === 'all' || !auto) { P.queue = (P.shuffle && !P.albumMode) ? smartShuffle(P.base) : P.base.slice(); P.added = 0; P.i = -1; playAt(0); }
}
function fadeDur() {
  if (SLEEP.eot) return 0;
  const cur = P.queue[P.i], nx = upcoming();
  if (!nx || P.repeat === 'one') return 0;
  const sameAlb = cur && nx.albumKey && nx.albumKey === cur.albumKey;
  if (CFG.xfade && !(CFG.xfadeNoAlbum && sameAlb)) return CFG.xfadeDur;
  return CFG.gapless ? 0.25 : 0;
}

/* Mini-lecteur */
let mini = false;
$('#bMini').onclick = async () => {
  mini = !mini; document.body.classList.toggle('mini', mini);
  toggleLyrics(false); toggleQueue(false); $('#fxPop').hidden = true; $('#sleepPop').hidden = true;
  try { await T.core.invoke('mini_mode', { on: mini }); } catch (e) { toast('Mini-lecteur indisponible : ' + e); }
};

/* Dossier surveille */
async function watchTick() {
  if (!CFG.watch || indexing) return;
  try {
    const s = await T.core.invoke('music_stamp'), old = store.get('mstamp', null);
    if (old === null) { store.set('mstamp', s); return; }
    if (s !== old) { store.set('mstamp', s); toast('Changement dans ton dossier musique, référencement…'); runIndexer(); }
  } catch { }
}
setInterval(watchTick, 60000); setTimeout(watchTick, 8000);

/* Sauvegarde */
const BK_KEYS = ['cfg', 'likes', 'playlists', 'plays', 'hist', 'secs', 'dsecs', 'ach', 'skips', 'shuffle', 'repeat', 'vol'];
async function backupNow(silent) {
  const d = new Date(), name = `sauvegarde-${ymd(d)}_${p2(d.getHours())}${p2(d.getMinutes())}.json`;
  const data = { v: 1, at: d.toISOString(), store: Object.fromEntries(BK_KEYS.map(k => [k, store.get(k, null)])), overrides: OV };
  try { await T.core.invoke('save_backup', { name, json: JSON.stringify(data) }); store.set('lastBackup', ymd(d)); if (!silent) toast('Sauvegarde faite'); return true; }
  catch (e) { if (!silent) toast('Erreur de sauvegarde : ' + e); return false; }
}
async function restoreBackup(name) {
  if (!await ask(`Restaurer la sauvegarde du ${bkLabel(name)} ? Tes données actuelles seront remplacées (elles sont sauvegardées avant, au cas où).`, null, true)) return;
  try {
    const d = JSON.parse(await T.core.invoke('read_backup', { name }));
    await backupNow(true);
    for (const [k, v] of Object.entries(d.store || {})) if (v !== null) store.set(k, v);
    if (d.overrides) { OV = d.overrides; await saveOV(); }
    location.reload();
  } catch (e) { toast('Erreur : ' + e); }
}
const bkLabel = n => n.replace('sauvegarde-', '').replace('.json', '').replace(/^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})$/, '$3/$2/$1 à $4h$5');
async function drawBk() {
  const el = $('#bkList'); if (!el) return;
  let v = []; try { v = await T.core.invoke('list_backups'); } catch { }
  el.innerHTML = v.length ? v.slice(0, 8).map(n => `<div class="item"><span>${esc(bkLabel(n))}</span><button class="btn sm alt" data-bk="${esc(n)}">Restaurer</button></div>`).join('') : '<p class="t2">Aucune sauvegarde pour l’instant.</p>';
}
setTimeout(() => { if (CFG.autoBackup !== false && store.get('lastBackup', '') !== ymd(new Date())) backupNow(true); }, 15000);

/* Reglages */
const _setBase6 = VIEWS.settings;
VIEWS.settings = (m, a) => {
  _setBase6(m, a);
  const hd = m.querySelector('[data-cfg="hideDups"]'); if (hd) hd.closest('.item').insertAdjacentHTML('afterend', tog('watch', 'Référencer automatiquement les nouveaux sons du dossier'));
  m.querySelector('.set').insertAdjacentHTML('beforeend', `<h2>Streaming</h2>${tog('streamer', 'Mode streamer : overlay OBS et commande !song')}
    <div class="item col"><span>Overlay OBS : source navigateur, largeur 600, hauteur 160 (clic pour copier)</span><code class="cp" id="ovUrl">…</code></div>
    <div class="item col"><span>Lien pour la commande !song (clic pour copier)</span><code class="cp" id="songUrl">…</code></div>
    <h2>Sauvegarde</h2><button class="item" id="bkNow"><span>Sauvegarder maintenant</span><span class="t2">Likes, playlists, stats, réglages, corrections</span></button><div id="bkList"></div>`);
  T.core.invoke('local_ip').then(ip => { if ($('#ovUrl')) { $('#ovUrl').textContent = `http://${ip}:8787/`; $('#songUrl').textContent = `http://${ip}:8787/song`; } }).catch(() => { });
  $('#bkNow').onclick = async () => { await backupNow(false); drawBk(); };
  drawBk();
};
$('#main').addEventListener('click', e => {
  const b = e.target.closest('[data-bk]'); if (b) { e.stopImmediatePropagation(); return restoreBackup(b.dataset.bk); }
  const c = e.target.closest('code.cp'); if (c) { e.stopImmediatePropagation(); navigator.clipboard.writeText(c.textContent).then(() => toast('Copié')).catch(() => { }); }
}, true);
$('#main').addEventListener('change', e => { const k = e.target.dataset.cfg; if (k === 'streamer') { pushNow(); updLive(); } if (k === 'watch' && CFG.watch) watchTick(); });
updLive(); updSleep(); pushNow();
/* ========== BLOC 7 : 21 themes ========== */
const TG = {
  classic: ['Classiques', { nuit: ['Nuit', '#0e0f13', '#1ed760'], clair: ['Clair', '#f6f7f9', '#e5484d'] }],
  color: ['Colorés', {
    oled: ['Noir OLED', '#000', '#fff'], ocean: ['Océan', '#081a24', '#3ec6e0'], violet: ['Violet', '#120d1d', '#b18cff'],
    bordeaux: ['Bordeaux', '#170a0e', '#ff4d6d'], foret: ['Forêt', '#0b1410', '#4ade80'], sunset: ['Coucher de soleil', '#1a0f0a', '#ff8a3d'],
    rose: ['Rose', '#1a0d17', '#ff6ec7'], menthe: ['Menthe', '#0a1716', '#2dd4bf'], cafe: ['Café', '#16110d', '#d6a06b'],
    cyber: ['Cyberpunk', '#0a0a14', '#00f0ff'], sable: ['Sable', '#f4ede2', '#c2410c']
  }],
  glass: ['Glass', {
    'g-aurora': ['Aurore', '#0b1020', '#5eead4', ['#1fd1a5', '#6a5cff', '#0ea5e9']],
    'g-ocean': ['Océan glass', '#04121f', '#7dd3fc', ['#0ea5e9', '#1e3a8a', '#06b6d4']],
    'g-rose': ['Rose glass', '#1a0712', '#ff8fc7', ['#ff4d94', '#ff9a8b', '#a83279']],
    'g-ambre': ['Ambre', '#1a0f04', '#fcd34d', ['#f59e0b', '#ef4444', '#fbbf24']],
    'g-violet': ['Violet glass', '#0f0820', '#c4b5fd', ['#8b5cf6', '#ec4899', '#3b82f6']],
    'g-nuit': ['Nuit glass', '#05060a', '#e5e7eb', ['#1f2937', '#312e81', '#111827']],
    'g-givre': ['Givre', '#e9eef5', '#2563eb', ['#a5c8ff', '#ffc6e0', '#b9f3d6']],
    'g-pochette': ['Pochette', '#0a0a0a', '#ffffff', ['#555', '#333', '#777']]
  }]
};
for (const k of Object.keys(THEMES)) delete THEMES[k];
for (const [g, [, list]] of Object.entries(TG)) for (const [k, v] of Object.entries(list)) THEMES[k] = [v[0], v[1], v[2], g, v[3]];
const LIGHT = new Set(['clair', 'sable', 'g-givre']);
if (!THEMES[CFG.theme]) CFG.theme = 'nuit';

function setTheme(k) {
  if (!THEMES[k]) k = 'nuit';
  CFG.theme = k; saveCfg();
  document.body.dataset.theme = k;
  document.body.classList.toggle('glass', THEMES[k][3] === 'glass');
  $$('.theme').forEach(t => t.classList.toggle('on', t.dataset.themeId === k));
  applyDyn(lastCol);
}
function vThemes(m) {
  const prev = ([n, bg, ac, g, gl]) => g === 'glass'
    ? `background:radial-gradient(circle at 20% 30%,${gl[0]},transparent 60%),radial-gradient(circle at 80% 70%,${gl[1]},transparent 60%),radial-gradient(circle at 50% 100%,${gl[2]},transparent 60%),${bg}`
    : `background:${bg}`;
  m.innerHTML = `<button class="back">‹ Réglages</button>` + head('Thèmes', '21 thèmes')
    + (CFG.dynColor ? `<p class="t2" style="margin:-6px 0 14px">« Couleurs selon la pochette » est activé : la couleur des boutons suit la pochette. Désactive-le dans Réglages pour la couleur du thème.</p>` : '')
    + Object.entries(TG).map(([g, [label, list]]) => `<h2>${label}</h2><div class="themes">${Object.keys(list).map(k => { const v = THEMES[k]; return `<div class="theme${CFG.theme === k ? ' on' : ''}${g === 'glass' ? ' gl' : ''}" data-theme-id="${k}"><div class="pv" style="${prev(v)}"><i style="background:${v[2]}"></i><i style="background:${v[2]};opacity:.5"></i>${g === 'glass' ? '<b></b>' : ''}</div><div class="n">${v[0]}</div></div>`; }).join('')}</div>`).join('');
}
function applyDyn(col) {
  lastCol = col; const s = document.body.style;
  const off = () => { s.removeProperty('--accent'); s.removeProperty('--accent-t'); s.removeProperty('--dyn'); };
  if (!CFG.dynColor || !col) return off();
  let [h, sat, l] = rgb2hsl(...col);
  if (sat < 0.12) return off();
  sat = Math.max(sat, 0.45);
  l = LIGHT.has(CFG.theme) ? Math.min(Math.max(l, 0.32), 0.45) : Math.min(Math.max(l, 0.55), 0.7);
  const [r, g, b] = hsl2rgb(h, sat, l);
  s.setProperty('--accent', `rgb(${r},${g},${b})`);
  s.setProperty('--accent-t', (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#000' : '#fff');
  s.setProperty('--dyn', `rgb(${col.map(Math.round).join(',')})`);
}
audio.addEventListener('loadstart', () => { const t = P.queue[P.i]; document.body.style.setProperty('--cover', t && t.coverUrl ? `url("${t.coverUrl}")` : 'none'); });
setTheme(CFG.theme);
/* ========== BLOC 8 : look Spotify, accueil, mini-lecteur, animations ========== */
THEMES.nuit[1] = '#121212';
Object.assign(ICON, {
  home: 'M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3z',
  note: 'M12 3v10.55A4 4 0 1014 17V7h4V3h-6z',
  disc: 'M12 2a10 10 0 100 20 10 10 0 000-20zm0 14.5a4.5 4.5 0 110-9 4.5 4.5 0 010 9zm0-5.5a1 1 0 100 2 1 1 0 000-2z',
  person: 'M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  stats: 'M5 9h3v11H5zm5.5-5h3v16h-3zM16 13h3v7h-3z',
  gear: 'M19.14 12.94a7.07 7.07 0 000-1.88l2.03-1.58a.5.5 0 00.12-.64l-1.92-3.32a.5.5 0 00-.6-.22l-2.39.96a7 7 0 00-1.62-.94l-.36-2.54a.5.5 0 00-.5-.42h-3.84a.5.5 0 00-.5.42l-.36 2.54a7 7 0 00-1.62.94l-2.39-.96a.5.5 0 00-.6.22L2.71 8.84a.5.5 0 00.12.64l2.03 1.58a7.07 7.07 0 000 1.88l-2.03 1.58a.5.5 0 00-.12.64l1.92 3.32c.13.22.39.3.6.22l2.39-.96c.5.38 1.04.7 1.62.94l.36 2.54c.05.24.25.42.5.42h3.84c.25 0 .45-.18.5-.42l.36-2.54a7 7 0 001.62-.94l2.39.96c.22.08.47 0 .6-.22l1.92-3.32a.5.5 0 00-.12-.64zM12 15.5a3.5 3.5 0 110-7 3.5 3.5 0 010 7z',
  vol: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 8v8a4.47 4.47 0 002.5-4zM14 3.23v2.06a7 7 0 010 13.42v2.06A9 9 0 0014 3.23z',
  mute: 'M16.5 12A4.5 4.5 0 0014 8v2.18l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0021 12a9 9 0 00-7-8.77v2.06A7 7 0 0119 12zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a9 9 0 003.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z'
});

/* Menu avec icones + Accueil */
$('#side .brand').insertAdjacentHTML('afterend', `<button class="nav" data-view="home">Accueil</button>`);
$('.nav[data-view="home"]').onclick = () => { hist = []; go('home', null, false); };
const NAVI = { home: 'home', songs: 'note', albums: 'disc', artists: 'person', mixes: 'shuffle', stats: 'stats', likes: 'heart', playlists: 'queue', settings: 'gear' };
$$('.nav[data-view]').forEach(b => { b.innerHTML = ic(NAVI[b.dataset.view] || 'note') + `<span>${b.textContent}</span>`; });

/* Accueil */
let HA = [];
function vHome(m) {
  HA = [];
  const reg = (target, play, ordered) => HA.push({ target, play, ordered }) - 1;
  buildMixes();
  const h = new Date().getHours(), greet = h >= 5 && h < 18 ? 'Bonjour' : 'Bonsoir';
  const recent = [], seen = new Set();
  for (const e of HIST) {
    const t = L.byId.get(e.id); if (!t || t.hidden || t.trashed) continue;
    const k = t.albumKey && L.albumMap.has(t.albumKey) ? 'a:' + t.albumKey : 'r:' + norm(t.artist);
    if (seen.has(k)) continue; seen.add(k);
    if (k[0] === 'a') recent.push({ a: L.albumMap.get(t.albumKey) }); else { const x = L.artistMap.get(norm(t.artist)); if (x) recent.push({ x }); }
    if (recent.length >= 14) break;
  }
  const quick = [];
  if (likes.size) quick.push({ title: 'Titres likés', img: `<div class="qimg likes">${ic('heart')}</div>`, i: reg(['likes'], () => [...likes].reverse().map(id => L.byId.get(id)).filter(Boolean)) });
  PL.filter(p => p.tracks.length).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)).slice(0, 3).forEach(p => quick.push({ title: p.name, img: plCover(p), i: reg(['playlist', p.id], () => p.tracks.map(id => L.byId.get(id)).filter(Boolean)) }));
  [...MIXES.values()].filter(x => x.ok).slice(0, 2).forEach(x => quick.push({ title: x.title, img: mixCover(x.list), i: reg(['mix', x.id], () => x.list) }));
  for (const r of recent) { if (quick.length >= 8) break; if (r.a) quick.push({ title: r.a.title, img: `<img src="${r.a.coverUrl}" alt="">`, i: reg(['album', r.a.key], () => r.a.tracks, true) }); }
  if (quick.length < 8) for (const a of shuffleArr(L.albums).slice(0, 8 - quick.length)) quick.push({ title: a.title, img: `<img src="${a.coverUrl}" alt="">`, i: reg(['album', a.key], () => a.tracks, true) });
  const card = (title, sub, imgHtml, i, round) => `<div class="card sc${round ? ' art' : ''}" data-h="${i}"><div class="cimg">${imgHtml}<button class="pbtn" data-hp="${i}" title="Lire">${ic('play')}</button></div><div class="t1">${esc(title)}</div><div class="t2">${esc(sub)}</div></div>`;
  const albumCard = a => card(a.title, (a.year ? a.year + ' · ' : '') + a.artist, `<img loading="lazy" src="${a.coverUrl}" alt="">`, reg(['album', a.key], () => a.tracks, true));
  const artistCard = x => card(x.name, 'Artiste', avatar(x), reg(['artist', x.key], () => smartShuffle(x.tracks)), true);
  const mixCard = x => card(x.title, x.sub, mixCover(x.list), reg(['mix', x.id], () => x.list));
  const shelf = (title, items) => items.length ? `<section class="shelf"><h2>${title}</h2><div class="srow">${items.join('')}</div></section>` : '';
  const alPlays = new Map(); for (const [id, n] of Object.entries(plays)) { const t = L.byId.get(id); if (t && t.albumKey) alPlays.set(t.albumKey, (alPlays.get(t.albumKey) || 0) + n); }
  const topAl = [...alPlays].sort((a, b) => b[1] - a[1]).map(([k]) => L.albumMap.get(k)).filter(Boolean).slice(0, 12);
  const added = a => a.tracks.reduce((m, t) => (t.added || '') > m ? t.added : m, '');
  const newAl = [...L.albums].sort((a, b) => added(b).localeCompare(added(a))).slice(0, 12);
  m.innerHTML = `<h1 class="greet">${greet}</h1><div class="quick">${quick.map(q => `<div class="qt" data-h="${q.i}">${q.img}<span>${esc(q.title)}</span><button class="pbtn sm" data-hp="${q.i}" title="Lire">${ic('play')}</button></div>`).join('')}</div>`
    + shelf('Écoutés récemment', recent.map(r => r.a ? albumCard(r.a) : artistCard(r.x)))
    + shelf('Tes mix', [...MIXES.values()].filter(x => x.ok).map(mixCard))
    + shelf('Tes artistes', topArtistsList(12).map(artistCard))
    + shelf('Tes albums les plus écoutés', topAl.map(albumCard))
    + shelf('Ajoutés récemment', newAl.map(albumCard))
    + shelf('À redécouvrir', shuffleArr(L.albums).slice(0, 12).map(albumCard));
}
VIEWS.home = vHome;
$('#main').addEventListener('click', e => {
  const pb = e.target.closest('[data-hp]');
  if (pb) {
    e.stopImmediatePropagation();
    const a = HA[+pb.dataset.hp]; if (!a) return;
    const list = a.play();
    if (a.ordered) { const vn = view.name; view.name = 'album'; playList(list, 0); view.name = vn; } else playList(list, 0);
    return;
  }
  const hc = e.target.closest('[data-h]');
  if (hc) { e.stopImmediatePropagation(); const a = HA[+hc.dataset.h]; if (a) go(...a.target); }
}, true);

/* Barres de progression et volume facon Spotify */
function fillRange(el) { const mn = +el.min || 0, mx = el.max === '' ? 100 : +el.max, v = +el.value; el.style.setProperty('--pct', (mx > mn ? (v - mn) / (mx - mn) * 100 : 0) + '%'); }
document.addEventListener('input', e => { if (e.target.matches && e.target.matches('input[type=range]')) fillRange(e.target); }, true);
audio.addEventListener('timeupdate', () => fillRange($('#seek')));
let rangeRaf = 0;
new MutationObserver(() => { if (rangeRaf) return; rangeRaf = requestAnimationFrame(() => { rangeRaf = 0; $$('input[type=range]').forEach(fillRange); }); }).observe(document.body, { childList: true, subtree: true });
$('#bFx').addEventListener('click', () => setTimeout(() => $$('#fxPop input[type=range]').forEach(fillRange), 0));
$('#vol').insertAdjacentHTML('beforebegin', `<button id="bMute" class="icon" title="Muet">${ic('vol')}</button>`);
let volBefore = 1;
const updMute = () => { $('#bMute').innerHTML = ic(+$('#vol').value === 0 ? 'mute' : 'vol'); };
$('#bMute').onclick = () => {
  const v = $('#vol');
  if (+v.value > 0) { volBefore = +v.value; v.value = 0; } else v.value = volBefore || 0.8;
  audio.volume = +v.value; store.set('vol', audio.volume); fillRange(v); updMute();
};
$('#vol').addEventListener('input', updMute);
updMute(); fillRange($('#vol')); fillRange($('#seek'));

/* Coeur a cote du titre, comme Spotify */
$('.np').appendChild($('#bLike'));
$('#bLike').onclick = e => { e.stopPropagation(); const t = P.queue[P.i]; if (t) toggleLike(t.id); };

/* Mini-lecteur separe */
function pushMini() {
  const t = P.queue[P.i];
  const j = t ? { title: t.title, artist: t.artists.join(', '), cover: t.coverUrl || '', pos: audio.currentTime || 0, dur: audio.duration || t.duration || 0, playing: !audio.paused, liked: likes.has(t.id), shuffle: P.shuffle, repeat: P.repeat, accent: getComputedStyle(document.body).getPropertyValue('--accent').trim() } : { title: '' };
  try { T.core.invoke('mini_set', { json: JSON.stringify(j) }).catch(() => { }); } catch { }
}
['play', 'pause', 'loadedmetadata', 'seeked'].forEach(ev => audio.addEventListener(ev, pushMini));
setInterval(pushMini, 1000);
function runMiniCmd(c) {
  const i = c.indexOf(':'), k = i < 0 ? c : c.slice(0, i), v = i < 0 ? '' : c.slice(i + 1);
  if (k === 'toggle') $('#bPlay').click();
  else if (k === 'next') next(false);
  else if (k === 'prev') prev();
  else if (k === 'like') { const t = P.queue[P.i]; if (t) toggleLike(t.id); }
  else if (k === 'shuffle') toggleShuffle();
  else if (k === 'repeat') $('#bRep').click();
  else if (k === 'seek' && audio.duration) audio.currentTime = +v;
  setTimeout(pushMini, 60);
}
try { T.event.listen('mini-cmd', e => runMiniCmd(String(e.payload))).catch(() => { }); } catch { }
$('#bMini').onclick = async () => {
  toggleLyrics(false); toggleQueue(false); $('#fxPop').hidden = true; $('#sleepPop').hidden = true;
  pushMini();
  try { await T.core.invoke('open_mini'); } catch (e) { toast('Mini-lecteur indisponible : ' + e); }
};

/* Animations */
const popEl = el => { if (!el) return; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); };
const setPaused = () => document.body.classList.toggle('is-paused', audio.paused);
audio.addEventListener('play', () => { setPaused(); popEl($('#bPlay')); });
audio.addEventListener('pause', () => { setPaused(); popEl($('#bPlay')); });
audio.addEventListener('loadstart', () => popEl($('#npCover')));
document.addEventListener('click', e => {
  const l = e.target.closest('[data-like],#bLike,#nfLike');
  if (l) setTimeout(() => { l.classList.remove('beat'); void l.offsetWidth; l.classList.add('beat'); }, 0);
}, true);
setPaused();
/* ========== BLOC 10 : albums/artistes ranges, suppression, playlists intelligentes, concentration, Mica ========== */
if (!('mica' in CFG)) CFG.mica = false;
Object.assign(ICON, {
  spark: 'M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z',
  focus: 'M3 5v4h2V5h4V3H5c-1.1 0-2 .9-2 2zm2 10H3v4c0 1.1.9 2 2 2h4v-2H5v-4zm14 4h-4v2h4c1.1 0 2-.9 2-2v-4h-2v4zm0-16h-4v2h4v4h2V5c0-1.1-.9-2-2-2z'
});

/* Classement par lettre */
const letterOf = s => { const c = (norm(s).trim().match(/[a-z0-9]/) || ['#'])[0]; return /[a-z]/.test(c) ? c.toUpperCase() : '#'; };
function letterSections(items, key, render) {
  const groups = new Map();
  for (const it of items) { const l = letterOf(key(it)); if (!groups.has(l)) groups.set(l, []); groups.get(l).push(it); }
  const letters = [...groups.keys()];
  return `<div class="az">${letters.map(l => `<button data-az="${l}">${l}</button>`).join('')}</div>`
    + letters.map(l => `<h3 class="letter" id="az-${l === '#' ? 'num' : l}">${l}</h3><div class="grid">${groups.get(l).map(render).join('')}</div>`).join('');
}
$('#main').addEventListener('click', e => {
  const z = e.target.closest('[data-az]'); if (!z) return;
  e.stopImmediatePropagation();
  const el = document.getElementById('az-' + (z.dataset.az === '#' ? 'num' : z.dataset.az));
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}, true);
const gcover = (urls, n, round) => `<div class="gcover${round ? ' round' : ''}">${urls.slice(0, 4).map(u => `<img src="${u}" alt="" onerror="this.remove()">`).join('')}<span>${n}</span></div>`;

/* Albums */
function loneTracks() { return [...L.albums.filter(a => a.tracks.length === 1).map(a => a.tracks[0]), ...L.tracks.filter(t => !t.albumKey)]; }
function vAlbums(m) {
  const real = L.albums.filter(a => a.tracks.length > 1), lone = loneTracks();
  m.innerHTML = head('Albums', real.length + ' albums et EP', `<select id="asort">${opts({ artist: 'Par artiste', title: 'Titre A-Z', year: 'Plus récents' }, CFG.albumSort)}</select>`) + `<div id="albBody"></div>`;
  const draw = () => {
    const s = CFG.albumSort;
    const group = lone.length ? `<div class="card group" data-go="singles">${gcover(lone.filter(t => t.coverUrl).map(t => t.coverUrl), lone.length)}<div class="t1">Singles et titres isolés</div><div class="t2">${lone.length} titres regroupés</div></div>` : '';
    if (s === 'year') { $('#albBody').innerHTML = `<div class="grid">${group}${[...real].sort((x, y) => (y.year || 0) - (x.year || 0)).map(cardAlbum).join('')}</div>`; return; }
    const byTitle = s === 'title';
    const a = [...real].sort(byTitle ? (x, y) => norm(x.title).localeCompare(norm(y.title)) : (x, y) => norm(x.artist).localeCompare(norm(y.artist)) || (x.year || 0) - (y.year || 0));
    $('#albBody').innerHTML = (group ? `<div class="grid">${group}</div>` : '') + letterSections(a, byTitle ? (x => x.title) : (x => x.artist), cardAlbum);
  };
  $('#asort').onchange = e => { CFG.albumSort = e.target.value; saveCfg(); draw(); };
  draw();
}
function vSingles(m) {
  const tr = loneTracks().sort((a, b) => norm(a.artist).localeCompare(norm(b.artist)) || norm(a.title).localeCompare(norm(b.title)));
  view.list = tr;
  m.innerHTML = `<button class="back">‹ Retour</button><section class="hero">${gcover(tr.filter(t => t.coverUrl).map(t => t.coverUrl), tr.length).replace('class="gcover"', 'class="gcover big"')}<div><div class="kind">Regroupement</div><h1>Singles et titres isolés</h1><div class="sub">Les sons seuls dans leur album · ${tr.length} titres</div><div class="tools">${playBtns}</div></div></section><div class="list">${tr.map((t, i) => rowHTML(t, i)).join('')}</div>`;
}

/* Artistes */
function vArtists(m) {
  const multi = L.artists.filter(x => x.tracks.length > 1), solo = L.artists.filter(x => x.tracks.length === 1);
  const card = x => `<div class="card art" data-artist="${esc(x.key)}">${avatar(x)}<div class="t1">${esc(x.name)}</div><div class="t2">${x.tracks.length} titre${x.tracks.length > 1 ? 's' : ''}</div></div>`;
  m.innerHTML = head('Artistes', multi.length + ' artistes', `<input id="q" type="search" placeholder="Rechercher un artiste…">`) + `<div id="arBody"></div>`;
  const draw = () => {
    const q = norm($('#q').value);
    if (q) { $('#arBody').innerHTML = `<div class="grid">${L.artists.filter(x => norm(x.name).includes(q)).map(card).join('')}</div>`; return; }
    const group = solo.length ? `<div class="card art group" data-go="soloartists">${gcover(solo.filter(x => x.photo).map(x => x.photo), solo.length, true)}<div class="t1">Artistes à un seul titre</div><div class="t2">${solo.length} artistes regroupés</div></div>` : '';
    $('#arBody').innerHTML = (group ? `<div class="grid">${group}</div>` : '') + letterSections(multi, x => x.name, card);
  };
  $('#q').oninput = draw; draw();
}
function vSoloArtists(m) {
  const tr = L.artists.filter(x => x.tracks.length === 1).map(x => x.tracks[0]).sort((a, b) => norm(a.artist).localeCompare(norm(b.artist)));
  view.list = tr;
  m.innerHTML = `<button class="back">‹ Retour</button>` + head('Artistes à un seul titre', tr.length + ' titres', playBtns) + `<div class="list">${tr.map((t, i) => rowHTML(t, i)).join('')}</div>`;
}
Object.assign(VIEWS, { singles: vSingles, soloartists: vSoloArtists });
Object.assign(TOP, { singles: 'albums', soloartists: 'artists' });

/* Suppression partout */
async function deleteTracks(list) {
  list = list.filter(Boolean); if (!list.length) return;
  const msg = list.length === 1 ? `Supprimer « ${list[0].title} » ?` : `Supprimer ces ${list.length} morceaux ?`;
  if (!await ask(msg + ' Les fichiers partent dans la corbeille Windows et disparaissent de l’appli, de tes likes et playlists (et du cloud quand il sera branché).', null, true)) return;
  const ids = new Set(list.map(t => t.id)), cur = P.queue[P.i];
  if (cur && ids.has(cur.id)) {
    const nx = P.queue.slice(P.i + 1).find(t => !ids.has(t.id));
    audio.pause(); audio.removeAttribute('src'); audio.load();
    P.queue = P.queue.filter(t => !ids.has(t.id)); P.base = P.base.filter(t => !ids.has(t.id)); P.i = -1;
    if (nx) playAt(P.queue.indexOf(nx));
  } else if (cur) {
    P.queue = P.queue.filter(t => !ids.has(t.id)); P.base = P.base.filter(t => !ids.has(t.id)); P.i = P.queue.indexOf(cur);
  }
  await new Promise(r => setTimeout(r, 300));
  let n = 0;
  try { n = await T.core.invoke('delete_tracks', { files: list.map(t => t.file) }); } catch (e) { return toast('Erreur : ' + e); }
  for (const id of ids) { likes.delete(id); const o = OV.tracks[id] = OV.tracks[id] || {}; o.trashed = true; o.deleted = true; }
  saveLikes(); PL.forEach(p => { if (!p.smart) p.tracks = p.tracks.filter(id => !ids.has(id)); }); savePL();
  OV.deleted = [...new Set([...(OV.deleted || []), ...ids])];
  await saveOV(); await reload();
  toast(`${n} morceau${n > 1 ? 'x' : ''} supprimé${n > 1 ? 's' : ''}`);
  try { store.set('mstamp2', await T.core.invoke('music_stamp_all')); } catch { }
  runIndexer();
}
const _albBase10 = VIEWS.album;
VIEWS.album = (m, key) => {
  _albBase10(m, key);
  const a = L.albumMap.get(key), tl = m.querySelector('.hero .tools');
  if (a && tl) { tl.insertAdjacentHTML('beforeend', `<button class="btn alt danger" id="delAlb">Supprimer</button>`); $('#delAlb').onclick = () => deleteTracks(a.tracks); }
};

/* Playlists intelligentes */
function evalSmart(r) {
  const now = Date.now();
  let a = L.tracks.filter(t => !(r.noInter !== false && t.interlude));
  if (r.genre) a = a.filter(t => t.genre === r.genre);
  if (r.y1) a = a.filter(t => (t.year || 0) >= r.y1);
  if (r.y2) a = a.filter(t => t.year && t.year <= r.y2);
  if (r.artist) { const q = norm(r.artist); a = a.filter(t => t.artists.some(x => norm(x).includes(q))); }
  if (r.plays === 'never') a = a.filter(t => !plays[t.id]);
  else if (r.plays === 'some') a = a.filter(t => plays[t.id]);
  else if (r.plays === 'ten') a = a.filter(t => (plays[t.id] || 0) >= 10);
  if (r.liked) a = a.filter(t => likes.has(t.id));
  if (r.days) a = a.filter(t => t.added && now - new Date(t.added).getTime() <= r.days * DAY);
  const S = { plays: (x, y) => (plays[y.id] || 0) - (plays[x.id] || 0), recent: (x, y) => (y.added || '').localeCompare(x.added || ''), year: (x, y) => (y.year || 0) - (x.year || 0), title: (x, y) => norm(x.title).localeCompare(norm(y.title)) };
  a = S[r.sort] ? a.sort(S[r.sort]) : spaced(shuffleArr(a));
  return r.limit ? a.slice(0, r.limit) : a;
}
function refreshSmart() { let ch = false; for (const p of PL) if (p.smart) { p.tracks = evalSmart(p.smart).map(t => t.id); ch = true; } if (ch) store.set('playlists', PL); }
const PRESETS = {
  never: ['Jamais écoutés', { plays: 'never', sort: 'random', limit: 50 }],
  top: ['Mes 50 plus écoutés', { plays: 'some', sort: 'plays', limit: 50 }],
  month: ['Ajoutés ce mois-ci', { days: 30, sort: 'recent', limit: 0 }],
  likedr: ['Likés au hasard', { liked: true, sort: 'random', limit: 100 }]
};
function smartEdit(p) {
  const r = Object.assign({ sort: 'random', limit: 50 }, p && p.smart);
  const genres = [...new Set(L.tracks.map(t => t.genre).filter(Boolean))].sort();
  const md = $('#modal');
  md.innerHTML = `<div class="box form smart"><div class="t1">${ic('spark')} ${p ? 'Modifier la' : 'Nouvelle'} playlist intelligente</div>
    ${p ? '' : `<div class="chips">${Object.entries(PRESETS).map(([k, [n]]) => `<button class="chip" data-pre="${k}">${n}</button>`).join('')}</div>`}
    <label>Nom<input name="name" value="${esc(p ? p.name : '')}" placeholder="Ex : Rap FR récent"></label>
    <div class="two"><label>Genre<select name="genre"><option value="">Tous</option>${genres.map(g => `<option${r.genre === g ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select></label><label>Artiste contient<input name="artist" value="${esc(r.artist || '')}"></label></div>
    <div class="two"><label>Année min<input name="y1" inputmode="numeric" value="${r.y1 || ''}"></label><label>Année max<input name="y2" inputmode="numeric" value="${r.y2 || ''}"></label></div>
    <div class="two"><label>Écoutes<select name="plays">${opts({ any: 'Peu importe', never: 'Jamais écoutés', some: 'Déjà écoutés', ten: '10 écoutes ou plus' }, r.plays || 'any')}</select></label><label>Ajoutés depuis<select name="days">${opts({ 0: 'Peu importe', 7: '7 jours', 30: '30 jours', 90: '3 mois', 365: '1 an' }, String(r.days || 0))}</select></label></div>
    <div class="two"><label>Tri<select name="sort">${opts({ random: 'Aléatoire', plays: 'Plus écoutés', recent: 'Ajouts récents', year: 'Plus récents (année)', title: 'Titre A-Z' }, r.sort)}</select></label><label>Nombre max<select name="limit">${opts({ 25: '25', 50: '50', 100: '100', 0: 'Tous' }, String(r.limit ?? 50))}</select></label></div>
    <label class="ck"><input type="checkbox" name="liked"${r.liked ? ' checked' : ''}> Seulement mes titres likés</label>
    <label class="ck"><input type="checkbox" name="noInter"${r.noInter !== false ? ' checked' : ''}> Sans intros ni interludes</label>
    <div class="t2" id="smartCount"></div>
    <div class="tools"><button class="btn alt" data-a="0">Annuler</button><button class="btn" data-a="1">Enregistrer</button></div></div>`;
  md.hidden = false; md.onkeydown = null;
  const f = n => md.querySelector(`[name="${n}"]`);
  const read = () => ({ genre: f('genre').value || undefined, artist: f('artist').value.trim() || undefined, y1: parseInt(f('y1').value, 10) || undefined, y2: parseInt(f('y2').value, 10) || undefined, plays: f('plays').value === 'any' ? undefined : f('plays').value, days: +f('days').value || undefined, sort: f('sort').value, limit: +f('limit').value, liked: f('liked').checked || undefined, noInter: f('noInter').checked });
  const count = () => { const n = evalSmart(read()).length; $('#smartCount').textContent = `${n} titre${n > 1 ? 's' : ''} correspondent pour l’instant`; };
  md.oninput = md.onchange = count; count();
  md.onclick = e => {
    const pr = e.target.closest('[data-pre]');
    if (pr) {
      const [n, rr] = PRESETS[pr.dataset.pre];
      f('name').value = n; f('genre').value = ''; f('artist').value = ''; f('y1').value = ''; f('y2').value = '';
      f('plays').value = rr.plays || 'any'; f('days').value = String(rr.days || 0); f('sort').value = rr.sort; f('limit').value = String(rr.limit);
      f('liked').checked = !!rr.liked; f('noInter').checked = true; count(); return;
    }
    const b = e.target.closest('[data-a]');
    if (!b) { if (e.target === md) md.hidden = true; return; }
    md.hidden = true; if (b.dataset.a === '0') return;
    const name = f('name').value.trim() || 'Playlist intelligente', rules = read();
    let pl = p;
    if (pl) { pl.name = name; pl.smart = rules; }
    else { pl = { id: uid(), name, tracks: [], pinned: false, created: Date.now(), smart: rules }; PL.push(pl); }
    refreshSmart(); savePL(); go('playlist', pl.id, !p);
  };
}
function vPlaylists(m) {
  refreshSmart();
  const list = [...PL].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.created - a.created);
  m.innerHTML = head('Playlists', PL.length + ' playlist' + (PL.length > 1 ? 's' : ''), `<button class="btn" id="newPl">+ Nouvelle playlist</button><button class="btn alt" id="newSmart">${ic('spark')} Playlist intelligente</button>`)
    + (list.length ? `<div class="grid">${list.map(p => `<div class="card" data-pl="${p.id}">${plCover(p)}<div class="t1">${p.pinned ? ic('pin') + ' ' : ''}${p.smart ? ic('spark') + ' ' : ''}${esc(p.name)}</div><div class="t2">${p.smart ? 'Intelligente · ' : ''}${p.tracks.length} titre${p.tracks.length > 1 ? 's' : ''}</div></div>`).join('')}</div>` : `<p class="t2">Aucune playlist. Crée-en une, ou fais un clic droit sur un morceau.</p>`);
  $('#newPl').onclick = async () => { const n = await ask('Nom de la playlist'); if (n) { PL.push({ id: uid(), name: n, tracks: [], pinned: false, created: Date.now() }); savePL(); go('playlists', null, false); } };
  $('#newSmart').onclick = () => smartEdit(null);
}
function vPlaylist(m, id) {
  const p = PL.find(x => x.id === id); if (!p) return go('playlists', null, false);
  if (p.smart) p.tracks = evalSmart(p.smart).map(t => t.id);
  const tr = p.tracks.map(x => L.byId.get(x)).filter(Boolean); view.list = tr;
  const dur = tr.reduce((s, t) => s + (t.duration || 0), 0);
  m.innerHTML = `<button class="back">‹ Retour</button><section class="hero">${plCover(p)}<div><div class="kind">${p.smart ? 'Playlist intelligente' : 'Playlist'}</div><h1>${esc(p.name)}</h1><div class="sub">${tr.length} titre${tr.length > 1 ? 's' : ''} · ${Math.round(dur / 60)} min${p.smart ? ' · se met à jour toute seule' : ''}</div><div class="tools">${tr.length ? playBtns : ''}${p.smart ? `<button class="btn alt" id="plRules">${ic('spark')} Modifier les règles</button>` : ''}<button class="btn alt" id="plPin">${ic('pin')} ${p.pinned ? 'Désépingler' : 'Épingler'}</button>${p.smart ? '' : '<button class="btn alt" id="plRen">Renommer</button>'}<button class="btn alt" id="plDel">Supprimer</button></div></div></section>`
    + (tr.length ? `<div class="list">${tr.map((t, i) => rowHTML(t, i)).join('')}</div>` : `<p class="t2">${p.smart ? 'Aucun titre ne correspond aux règles pour l’instant.' : 'Playlist vide : fais un clic droit sur un morceau > Ajouter à une playlist.'}</p>`);
  if (p.smart) $('#plRules').onclick = () => smartEdit(p);
  $('#plPin').onclick = () => { p.pinned = !p.pinned; savePL(); go('playlist', id, false); };
  if (!p.smart) $('#plRen').onclick = async () => { const n = await ask('Nouveau nom', p.name); if (n) { p.name = n; savePL(); go('playlist', id, false); } };
  $('#plDel').onclick = async () => { if (await ask(`Supprimer la playlist « ${p.name} » ? (les morceaux restent dans ta bibliothèque)`, null, true)) { PL = PL.filter(x => x !== p); savePL(); hist = []; go('playlists', null, false); } };
}
const _homeBase10 = VIEWS.home;
VIEWS.home = (m, a) => { refreshSmart(); _homeBase10(m, a); };

/* Menu clic droit (avec Supprimer) */
function openMenu(t, x, y) {
  if (!t) return;
  const mn = $('#menu'), curPl = view.name === 'playlist' ? PL.find(q => q.id === view.arg) : null;
  mn.innerHTML = `<button data-m="next">Lire ensuite</button><button data-m="queue">Ajouter à la file d’attente</button><button data-m="like">${likes.has(t.id) ? 'Retirer des titres likés' : 'Ajouter aux titres likés'}</button><hr><div class="mt">Ajouter à une playlist</div><button data-m="newpl">+ Nouvelle playlist…</button>${PL.filter(p => !p.smart).map(p => `<button data-m="pl" data-pl-id="${p.id}">${esc(p.name)}</button>`).join('')}${curPl && !curPl.smart ? '<hr><button data-m="unpl">Retirer de cette playlist</button>' : ''}<hr>${t.albumKey ? '<button data-m="album">Aller à l’album</button>' : ''}<button data-m="artist">Aller à l’artiste</button><hr><button data-m="edit">Modifier les infos…</button><button data-m="hide">Masquer</button><button data-m="del" class="danger">Supprimer…</button>`;
  mn.style.left = x + 'px'; mn.style.top = y + 'px'; mn.hidden = false;
  const r = mn.getBoundingClientRect();
  mn.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  mn.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  mn.onclick = async e => {
    const b = e.target.closest('[data-m]'); if (!b) return; mn.hidden = true;
    switch (b.dataset.m) {
      case 'next': addNext(t); break;
      case 'queue': addQueue(t); break;
      case 'like': toggleLike(t.id); break;
      case 'newpl': { const n = await ask('Nom de la playlist'); if (n) { PL.push({ id: uid(), name: n, tracks: [t.id], pinned: false, created: Date.now() }); savePL(); toast(`Ajouté à « ${n} »`); } break; }
      case 'pl': { const p = PL.find(q => q.id === b.dataset.plId); if (p) { if (!p.tracks.includes(t.id)) p.tracks.push(t.id); savePL(); toast(`Ajouté à « ${p.name} »`); } break; }
      case 'unpl': { if (curPl) { curPl.tracks = curPl.tracks.filter(q => q !== t.id); savePL(); go('playlist', curPl.id, false); } break; }
      case 'album': go('album', t.albumKey); break;
      case 'artist': go('artist', norm(t.artist)); break;
      case 'edit': editTrack(t); break;
      case 'hide': await setFlags([[t.id, 'hidden', true]]); toast('Morceau masqué (Réglages > Réparateur > Masqués)'); break;
      case 'del': deleteTracks([t]); break;
    }
  };
}

/* Mode concentration */
$('#bSleep').insertAdjacentHTML('beforebegin', `<button id="bFocus" class="icon" title="Mode concentration">${ic('focus')}</button>`);
document.body.insertAdjacentHTML('beforeend', `<div id="focus" hidden><div class="fbg"></div><div class="fclock" id="fClock"></div><div class="fdate" id="fDate"></div><img id="fCover" alt=""><div class="ft" id="fTitle"></div><div class="fa" id="fArtist"></div><div class="fbar"><div id="fFill"></div></div><div class="fctr"><button class="icon" id="fPrev">${ic('prev')}</button><button class="icon big" id="fPlay"></button><button class="icon" id="fNext">${ic('next')}</button></div><button class="icon" id="fClose" title="Quitter (Échap)">${ic('close')}</button></div>`);
let clockIv = 0;
function fUpd() {
  const t = P.queue[P.i];
  $('#fTitle').textContent = t ? t.title : 'Rien en lecture'; $('#fArtist').textContent = t ? t.artists.join(', ') : '';
  const c = $('#fCover'); c.src = t && t.coverUrl ? t.coverUrl : ''; c.style.visibility = t && t.coverUrl ? '' : 'hidden';
  $('#fPlay').innerHTML = ic(audio.paused ? 'play' : 'pause');
}
function fClock() { const d = new Date(); $('#fClock').textContent = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); $('#fDate').textContent = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); }
function toggleFocus(on) {
  const f = $('#focus'); f.hidden = !on;
  clearInterval(clockIv);
  if (on) { fUpd(); fClock(); clockIv = setInterval(fClock, 1000); toggleLyrics(false); toggleQueue(false); }
}
$('#bFocus').onclick = () => toggleFocus(true);
$('#fClose').onclick = () => toggleFocus(false);
$('#fPlay').onclick = () => $('#bPlay').click();
$('#fPrev').onclick = () => prev();
$('#fNext').onclick = () => next(false);
['play', 'pause', 'loadstart'].forEach(ev => audio.addEventListener(ev, () => { if (!$('#focus').hidden) { fUpd(); popEl($('#fPlay')); } }));
audio.addEventListener('timeupdate', () => { if (!$('#focus').hidden && audio.duration) $('#fFill').style.width = (audio.currentTime / audio.duration * 100) + '%'; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#focus').hidden) toggleFocus(false); });

/* Fenetre translucide (Mica) */
const applyMica = () => document.body.classList.toggle('mica', !!CFG.mica);
const _setBase10 = VIEWS.settings;
VIEWS.settings = (m, a) => { _setBase10(m, a); const th = m.querySelector('[data-go="themes"]'); if (th) th.insertAdjacentHTML('afterend', tog('mica', 'Fenêtre translucide (effet Windows 11)')); };
$('#main').addEventListener('change', e => { if (e.target.dataset.cfg === 'mica') applyMica(); });
applyMica();
/* ========== BLOC 9 : lecture douce, ajout de musique, historique ========== */
ICON.plus = 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z';
let playTok = 0;
function rampVol(to, ms) {
  return new Promise(res => {
    const from = audio.volume, t0 = Date.now();
    const step = () => { const k = Math.min(1, (Date.now() - t0) / ms); audio.volume = Math.max(0, Math.min(1, from + (to - from) * (1 - Math.pow(1 - k, 2)))); if (k < 1) setTimeout(step, 16); else res(); };
    step();
  });
}
$('#bPlay').onclick = async () => {
  if (!audio.getAttribute('src')) { if (L.tracks.length) playList(L.tracks, 0, true); return; }
  const tok = ++playTok, v = vol(), soft = !document.hidden && !X.fading;
  if (audio.paused) {
    if (soft) audio.volume = 0;
    try { await audio.play(); } catch { }
    if (soft && tok === playTok) await rampVol(v, 380);
    if (tok === playTok) audio.volume = v;
  } else {
    if (soft) await rampVol(0, 240);
    if (tok !== playTok) return;
    audio.pause(); audio.volume = v;
  }
};
try {
  navigator.mediaSession.setActionHandler('play', () => { if (audio.paused) $('#bPlay').click(); });
  navigator.mediaSession.setActionHandler('pause', () => { if (!audio.paused) $('#bPlay').click(); });
} catch { }

$('#pinned').insertAdjacentHTML('beforebegin', `<button id="addMusic" class="addbtn" title="Ajouter de la musique">${ic('plus')}<span>Ajouter de la musique</span></button>`);
$('#addMusic').onclick = e => {
  e.stopPropagation();
  const mn = $('#menu'), r = e.currentTarget.getBoundingClientRect();
  mn.innerHTML = `<button data-add="folder"><b>Importer un dossier entier</b></button><button data-add="files">Choisir quelques fichiers…</button><hr><div class="mt">Astuce</div><div class="hint">Après un téléchargement, choisis « Importer un dossier entier » et prends le dossier où ton logiciel enregistre : seuls les nouveaux sons sont ajoutés.</div>`;
  mn.style.left = Math.max(8, r.left) + 'px'; mn.style.top = (r.bottom + 6) + 'px'; mn.hidden = false;
  const mr = mn.getBoundingClientRect(); if (mr.bottom > innerHeight - 8) mn.style.top = Math.max(8, r.top - mr.height - 6) + 'px';
  mn.onclick = ev => { const b = ev.target.closest('[data-add]'); if (!b) return; mn.hidden = true; addMusic(b.dataset.add === 'folder'); };
};
async function addMusic(folder) {
  let added = [];
  try { added = await T.core.invoke('add_music', { folder }); } catch (e) { return toast('Erreur : ' + e); }
  if (!added.length) return toast(folder ? 'Aucun nouveau MP3 dans ce dossier' : 'Aucun son ajouté');
  const n = added.length;
  toast(`${n} son${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''} : pochettes et paroles en cours…`);
  try { store.set('mstamp2', await T.core.invoke('music_stamp_all')); } catch { }
  runIndexer();
}
setInterval(() => { const b = $('#addMusic'); if (b) b.classList.toggle('busy', indexing); }, 800);

async function watchTick() {
  if (!CFG.watch || indexing) return;
  try {
    const s = await T.core.invoke('music_stamp_all'), old = store.get('mstamp2', null);
    if (old === null) { store.set('mstamp2', s); return; }
    if (s !== old) { store.set('mstamp2', s); toast('Nouveaux sons détectés, référencement…'); runIndexer(); }
  } catch { }
}

const ago = at => {
  const s = (Date.now() - at) / 1000;
  if (s < 60) return 'à l’instant'; if (s < 3600) return `il y a ${Math.floor(s / 60)} min`; if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return new Date(at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' à ' + new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
};
function vHistory(m) {
  const items = HIST.slice(0, 300).map(h => [L.byId.get(h.id), h.at]).filter(z => z[0] && !z[0].trashed);
  view.list = items.map(z => z[0]);
  m.innerHTML = `<button class="back">‹ Retour</button>` + head('Historique', items.length + ' dernières écoutes')
    + (items.length ? `<div class="list">${items.map(([t, at], i) => rowHTML(t, i).replace('<div class="alb">', `<div class="alb">${ago(at)} · `)).join('')}</div>` : '<p class="t2">Rien pour l’instant, lance un son 🎧</p>');
}
VIEWS.history = vHistory; TOP.history = 'home';
const _homeBase9 = VIEWS.home;
VIEWS.home = (m, a) => {
  _homeBase9(m, a);
  const h2 = [...m.querySelectorAll('.shelf h2')].find(h => h.textContent.startsWith('Écoutés récemment'));
  if (h2) h2.insertAdjacentHTML('beforeend', `<button class="seeall" data-go="history">Tout voir</button>`);
};
/* ========== BLOC 11 : fluidite ========== */
/* Lecture / pause : reaction immediate, fondu court */
$('#bPlay').onclick = async () => {
  if (!audio.getAttribute('src')) { if (L.tracks.length) playList(L.tracks, 0, true); return; }
  const tok = ++playTok, v = vol(), soft = !document.hidden && !X.fading, toPlay = audio.paused;
  $('#bPlay').innerHTML = ic(toPlay ? 'pause' : 'play');
  document.body.classList.toggle('is-paused', !toPlay);
  if (toPlay) {
    if (soft) audio.volume = 0;
    try { await audio.play(); } catch { }
    if (soft && tok === playTok) await rampVol(v, 180);
    if (tok === playTok) audio.volume = v;
  } else {
    if (soft) await rampVol(0, 90);
    if (tok !== playTok) return;
    audio.pause(); audio.volume = v;
  }
};

/* Barre de progression fluide (a chaque image) */
(function smooth() {
  if (!audio.paused && !document.hidden && audio.duration) {
    const pct = audio.currentTime / audio.duration;
    if (!seeking) { const s = $('#seek'); s.value = Math.round(pct * 1000); s.style.setProperty('--pct', (pct * 100) + '%'); }
    const tc = $('#tCur'), txt = fmt(audio.currentTime); if (tc.textContent !== txt) tc.textContent = txt;
    if (!$('#focus').hidden) $('#fFill').style.transform = `scaleX(${pct})`;
  }
  requestAnimationFrame(smooth);
})();
/* ========== BLOC 12 : nouveau rangement des albums ========== */
KIND.collection = 'Singles et titres';
const cleanAlb = s => String(s || '')
  .replace(/\s*[\(\[][^\)\]]*(deluxe|édition|edition|version|remaster|expanded|bonus|explicit|réédition|reissue|anniversary|collector)[^\)\]]*[\)\]]/gi, '')
  .replace(/\s+-\s+(deluxe|edition|édition|remaster(ed)?|ep|single)\b.*$/i, '').trim();

async function loadLibrary() {
  const data = await (await fetch(src(LIB + 'library.json'), { cache: 'no-store' })).json();
  OV = { tracks: {} };
  try { const r = await fetch(src(LIB + 'overrides.json'), { cache: 'no-store' }); if (r.ok) OV = await r.json(); } catch { }
  OV.tracks = OV.tracks || {};
  L.updated = data.updated;
  for (const t of data.tracks) {
    t.artists = Array.isArray(t.artists) && t.artists.length ? t.artists : [t.artist];
    const o = OV.tracks[t.id];
    t.hidden = false; t.trashed = false;
    if (o) {
      if (o.title) t.title = o.title;
      if (Array.isArray(o.artists) && o.artists.length) { t.artists = o.artists; t.artist = o.artists[0]; }
      if (o.album) { t.album = o.album; t.albumArtist = t.artist; }
      if (o.year) t.year = o.year;
      if (o.genre) t.genre = o.genre; if (o.track) t.track = +o.track;
      if (o.dup !== undefined) t.dup = o.dup;
      t.hidden = !!o.hidden; t.trashed = !!o.trashed;
    }
    t.coverUrl = t.cover ? src(LIB + 'covers\\' + t.cover) : '';
    t.n = norm(t.title + ' ' + t.artists.join(' ') + ' ' + (t.album || ''));
    t.albumKey = undefined; t.solo = false;
  }
  L.all = data.tracks;
  const tracks = L.all.filter(t => !t.hidden && !t.trashed && !(CFG.hideDups && t.dup));

  const ar = new Map();
  for (const t of tracks) {
    const ak = norm(t.artist); let x = ar.get(ak);
    if (!x) ar.set(ak, x = { key: ak, name: t.artist, photo: '', tracks: [], albums: new Set() });
    x.tracks.push(t);
    if (t.artistId && !x.photo) x.photo = src(LIB + 'artists\\' + t.artistId + '.jpg');
  }

  const al = new Map();
  for (const t of tracks) {
    if (!t.album) continue;
    const title = cleanAlb(t.album) || t.album, k = norm(title) + '|' + norm(t.albumArtist || t.artist);
    let a = al.get(k);
    if (!a) al.set(k, a = { key: k, title, artist: t.albumArtist || t.artist, year: t.year, kind: t.kind, genre: t.genre, coverUrl: t.coverUrl, tracks: [] });
    a.tracks.push(t); t.albumKey = k;
    if (!a.coverUrl && t.coverUrl) a.coverUrl = t.coverUrl;
  }
  for (const [k, a] of [...al]) if (a.tracks.length < 2) { al.delete(k); a.tracks[0].albumKey = undefined; }

  for (const t of tracks) {
    if (t.albumKey) continue;
    const x = ar.get(norm(t.artist));
    if (!x || x.tracks.length < 2) { t.solo = true; continue; }
    const vk = 'v|' + x.key; let a = al.get(vk);
    if (!a) al.set(vk, a = { key: vk, title: x.name + ' · Singles et titres', artist: x.name, year: 0, kind: 'collection', genre: t.genre, coverUrl: '', tracks: [], virtual: true });
    a.tracks.push(t); t.albumKey = vk;
    a.year = Math.max(a.year || 0, t.year || 0);
    if (!a.coverUrl && t.coverUrl) a.coverUrl = t.coverUrl;
  }
  for (const a of al.values()) {
    if (a.virtual) a.tracks.sort((x, y) => (y.year || 0) - (x.year || 0) || norm(x.title).localeCompare(norm(y.title)));
    else a.tracks.sort((x, y) => (x.track || 99) - (y.track || 99));
  }
  for (const t of tracks) if (t.albumKey) { const x = ar.get(norm(t.artist)); if (x) x.albums.add(t.albumKey); }

  L.tracks = tracks; L.byId = new Map(L.all.map(t => [t.id, t]));
  L.albums = [...al.values()]; L.albumMap = al;
  L.artists = [...ar.values()].sort((a, b) => norm(a.name).localeCompare(norm(b.name))); L.artistMap = ar;
}

function loneTracks() { return L.tracks.filter(t => t.solo); }
function vAlbums(m) {
  const real = L.albums, lone = loneTracks();
  m.innerHTML = head('Albums', real.length + ' albums', `<select id="asort">${opts({ artist: 'Par artiste', title: 'Titre A-Z', year: 'Plus récents' }, CFG.albumSort)}</select>`) + `<div id="albBody"></div>`;
  const draw = () => {
    const s = CFG.albumSort;
    const group = lone.length ? `<div class="card group" data-go="singles">${gcover(lone.filter(t => t.coverUrl).map(t => t.coverUrl), lone.length)}<div class="t1">Artistes à un seul titre</div><div class="t2">${lone.length} titres regroupés</div></div>` : '';
    if (s === 'year') { $('#albBody').innerHTML = `<div class="grid">${group}${[...real].sort((x, y) => (y.year || 0) - (x.year || 0)).map(cardAlbum).join('')}</div>`; return; }
    const byTitle = s === 'title';
    const a = [...real].sort(byTitle
      ? (x, y) => norm(x.title).localeCompare(norm(y.title))
      : (x, y) => norm(x.artist).localeCompare(norm(y.artist)) || (x.virtual ? 1 : 0) - (y.virtual ? 1 : 0) || (x.year || 0) - (y.year || 0));
    $('#albBody').innerHTML = (group ? `<div class="grid">${group}</div>` : '') + letterSections(a, byTitle ? (x => x.title) : (x => x.artist), cardAlbum);
  };
  $('#asort').onchange = e => { CFG.albumSort = e.target.value; saveCfg(); draw(); };
  draw();
}
function vSingles(m) {
  const tr = loneTracks().sort((a, b) => norm(a.artist).localeCompare(norm(b.artist)) || norm(a.title).localeCompare(norm(b.title)));
  view.list = tr;
  m.innerHTML = `<button class="back">‹ Retour</button><section class="hero">${gcover(tr.filter(t => t.coverUrl).map(t => t.coverUrl), tr.length).replace('class="gcover"', 'class="gcover big"')}<div><div class="kind">Regroupement</div><h1>Artistes à un seul titre</h1><div class="sub">Les artistes dont tu n’as qu’un son · ${tr.length} titres</div><div class="tools">${playBtns}</div></div></section><div class="list">${tr.map((t, i) => rowHTML(t, i)).join('')}</div>`;
}
VIEWS.singles = vSingles;
/* ========== BLOC 13 : recherche, menu range, lecteur adaptable, stats a zero, logiciel ========== */
Object.assign(ICON, {
  search: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  dl: 'M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z'
});

/* Menu de gauche range */
(() => {
  const side = $('#side'), nav = Object.fromEntries($$('.nav[data-view]').map(b => [b.dataset.view, b]));
  const sbox = document.createElement('div'); sbox.className = 'sbox'; sbox.innerHTML = `${ic('search')}<input id="gq" type="search" placeholder="Rechercher" autocomplete="off">`;
  const sec = t => { const d = document.createElement('div'); d.className = 'sec'; d.textContent = t; return d; };
  const order = [$('.brand'), sbox, nav.home, sec('Bibliothèque'), nav.songs, nav.albums, nav.artists, nav.playlists, nav.likes, $('#addMusic'), sec('Pour toi'), nav.mixes, nav.stats, $('#pinned'), nav.settings];
  for (const el of order) if (el) side.appendChild(el);
})();

/* Recherche globale */
function vSearch(m, q) {
  q = (q || '').trim();
  const w = norm(q).split(/\s+/).filter(Boolean);
  if (!w.length) { view.list = []; m.innerHTML = head('Rechercher', '') + `<p class="t2">Tape un titre, un artiste, un album ou une playlist dans la barre en haut à gauche (raccourci Ctrl+F).</p>`; return; }
  const has = s => { const n = norm(s); return w.every(x => n.includes(x)); };
  const tr = L.tracks.filter(t => w.every(x => t.n.includes(x)));
  const ars = L.artists.filter(x => has(x.name)).sort((a, b) => b.tracks.length - a.tracks.length);
  const als = L.albums.filter(a => has(a.title + ' ' + a.artist));
  const pls = PL.filter(p => has(p.name));
  view.list = tr;
  const nq = norm(q);
  let best = '';
  if (ars[0] && norm(ars[0].name).startsWith(nq)) best = `<div class="best" data-artist="${esc(ars[0].key)}">${avatar(ars[0])}<div><b>${esc(ars[0].name)}</b><span class="tag">Artiste</span><i>${ars[0].tracks.length} titres</i></div></div>`;
  else if (als[0] && norm(als[0].title).startsWith(nq)) best = `<div class="best" data-album="${esc(als[0].key)}"><img src="${als[0].coverUrl}" alt=""><div><b>${esc(als[0].title)}</b><span class="tag">Album</span><i>${esc(als[0].artist)}</i></div></div>`;
  else if (tr[0]) best = `<div class="best row-like" data-bi="0"><img src="${tr[0].coverUrl}" alt=""><div><b>${esc(tr[0].title)}</b><span class="tag">Titre</span><i>${esc(tr[0].artists.join(', '))}</i></div></div>`;
  const nothing = !tr.length && !ars.length && !als.length && !pls.length;
  m.innerHTML = head(`Résultats pour « ${q} »`, nothing ? 'Aucun résultat' : `${tr.length} titres · ${ars.length} artistes · ${als.length} albums`)
    + (nothing ? '<p class="t2">Rien trouvé. Vérifie l’orthographe, ou essaie « Dans les paroles » dans Morceaux.</p>' : '')
    + (best ? `<div class="sgrid"><div><h2>Meilleur résultat</h2>${best}</div>${tr.length ? `<div><h2>Titres</h2><div class="list">${tr.slice(0, 5).map((t, i) => rowHTML(t, i)).join('')}</div></div>` : ''}</div>` : '')
    + (tr.length > 5 ? `<h2>Tous les titres</h2><div class="list">${tr.slice(5, 40).map((t, i) => rowHTML(t, i + 5)).join('')}</div>` : '')
    + (ars.length ? `<h2>Artistes</h2><div class="grid">${ars.slice(0, 12).map(x => `<div class="card art" data-artist="${esc(x.key)}">${avatar(x)}<div class="t1">${esc(x.name)}</div><div class="t2">Artiste</div></div>`).join('')}</div>` : '')
    + (als.length ? `<h2>Albums</h2><div class="grid">${als.slice(0, 12).map(cardAlbum).join('')}</div>` : '')
    + (pls.length ? `<h2>Playlists</h2><div class="grid">${pls.map(p => `<div class="card" data-pl="${p.id}">${plCover(p)}<div class="t1">${esc(p.name)}</div><div class="t2">${p.tracks.length} titres</div></div>`).join('')}</div>` : '');
}
VIEWS.search = vSearch; TOP.search = 'none';
let sTimer = 0;
$('#gq').addEventListener('input', e => {
  clearTimeout(sTimer);
  sTimer = setTimeout(() => {
    const q = e.target.value;
    if (view.name === 'search') { view.arg = q; vSearch($('#main'), q); markPlaying(); } else go('search', q);
  }, 110);
});
$('#gq').addEventListener('keydown', e => { if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); if (view.name === 'search') back(); } });
document.addEventListener('keydown', e => { if (e.ctrlKey && (e.key === 'f' || e.key === 'k')) { e.preventDefault(); $('#gq').focus(); $('#gq').select(); } });
$('#main').addEventListener('click', e => { const b = e.target.closest('[data-bi]'); if (b) { e.stopImmediatePropagation(); playList(view.list, +b.dataset.bi); } }, true);

/* Lecteur adaptable : boutons secondaires dans "..." quand la fenetre est etroite */
document.body.insertAdjacentHTML('beforeend', `<div id="morePop" hidden></div>`);
$('.right').insertAdjacentHTML('afterbegin', `<button id="bMore" class="icon" title="Plus d’options">${ic('more')}</button>`);
const EXTRA = ['bFx', 'bLyr', 'bQueue', 'bFocus', 'bSleep', 'bMini'];
const narrow = matchMedia('(max-width: 1150px)');
function layoutPlayer() {
  const pop = $('#morePop'), right = $('.right');
  for (const id of EXTRA) { const b = document.getElementById(id); if (!b) continue; if (narrow.matches) pop.appendChild(b); else right.insertBefore(b, $('#bMute')); }
  $('#bMore').hidden = !narrow.matches; if (!narrow.matches) pop.hidden = true;
}
narrow.addEventListener('change', layoutPlayer); layoutPlayer();
$('#bMore').onclick = e => { e.stopPropagation(); $('#morePop').hidden = !$('#morePop').hidden; };
document.addEventListener('click', e => { if (!e.target.closest('#morePop,#bMore,#fxPop,#sleepPop')) $('#morePop').hidden = true; });

/* Pause nette : couper l'echo de la reverb et le fondu en cours */
audio.addEventListener('pause', () => {
  if (X.fading && performance.now() - X.t0 < 500) return;
  if (X.prepared || X.fading) { X.prepared = X.fading = false; X.ghost.pause(); }
  if (FX.ctx && FX.wet) { FX.wet.gain.cancelScheduledValues(FX.ctx.currentTime); FX.wet.gain.setTargetAtTime(0, FX.ctx.currentTime, 0.03); }
});
audio.addEventListener('play', () => { if (FX.ctx && FX.wet) { FX.wet.gain.cancelScheduledValues(FX.ctx.currentTime); FX.wet.gain.setValueAtTime(CFG.rev * 0.9, FX.ctx.currentTime); } });

/* Remise a zero des stats */
async function resetStats() {
  if (!await ask('Remettre toutes les stats à zéro ? (écoutes, historique, temps d’écoute, succès, skips). Tes likes et playlists sont gardés.', null, true)) return;
  await backupNow(true);
  for (const o of [plays, secs, dsecs, skips]) for (const k of Object.keys(o)) delete o[k];
  HIST.length = 0; ach.clear();
  ['plays', 'secs', 'dsecs', 'skips'].forEach(k => store.set(k, {})); store.set('hist', []); store.set('ach', []);
  toast('Stats remises à zéro (une sauvegarde a été faite juste avant)');
  go(view.name, view.arg, false);
}

/* Logiciel de telechargement */
const dlName = () => CFG.dlApp ? CFG.dlApp.split('\\').pop().replace(/\.(exe|lnk)$/i, '') : '';
function drawDl() {
  let b = $('#dlBtn');
  if (!CFG.dlApp) { if (b) b.remove(); return; }
  if (!b) { $('#addMusic').insertAdjacentHTML('afterend', `<button id="dlBtn" class="addbtn alt2"></button>`); b = $('#dlBtn'); b.onclick = () => T.core.invoke('launch_exe', { path: CFG.dlApp }).catch(e => toast('Impossible d’ouvrir : ' + e)); }
  b.innerHTML = `${ic('dl')}<span>Ouvrir ${esc(dlName())}</span>`;
}
const _setBase13 = VIEWS.settings;
VIEWS.settings = (m, a) => {
  _setBase13(m, a);
  m.querySelector('.set').insertAdjacentHTML('beforeend', `<h2>Logiciel de téléchargement</h2>
    <div class="item"><span>${CFG.dlApp ? esc(dlName()) : 'Aucun programme choisi'}</span><span class="rl"><button class="btn sm alt" id="dlPick">Choisir…</button>${CFG.dlApp ? '<button class="btn sm alt" id="dlClear">Retirer</button>' : ''}</span></div>
    <p class="t2" style="margin:0 4px 10px">Un bouton apparaît dans le menu de gauche pour l’ouvrir. Règle-le pour enregistrer dans ton dossier musique : tout s’ajoutera tout seul.</p>
    <h2>Statistiques</h2><button class="item" id="resetStats"><span>Remettre les stats à zéro</span><span class="t2">Écoutes, historique, temps, succès</span></button>`);
  $('#dlPick').onclick = async () => { const pth = await T.core.invoke('pick_exe').catch(() => null); if (pth) { CFG.dlApp = pth; saveCfg(); drawDl(); go('settings', null, false); } };
  const c = $('#dlClear'); if (c) c.onclick = () => { CFG.dlApp = ''; saveCfg(); drawDl(); go('settings', null, false); };
  $('#resetStats').onclick = resetStats;
};
drawDl();
/* ========== BLOC 14 : discographie, artistes suivis, lecture auto ========== */
if (!('autoplay' in CFG)) CFG.autoplay = true;
let FOLLOWS = store.get('follows', []);
let DISCO = store.get('disco', {});
const saveFollows = () => store.set('follows', FOLLOWS);
const isFollowed = id => FOLLOWS.some(f => String(f.id) === String(id));
const tkey = s => key2(cleanT(s));
async function dz(path) { return JSON.parse(await T.core.invoke('deezer', { path })); }
async function findArtist(name) { const r = await dz('/search/artist?limit=1&q=' + encodeURIComponent(name)); return r && r.data && r.data[0] ? r.data[0] : null; }
function dzIdOf(x) { for (const t of x.tracks) if (t.artistId && t.artistId.startsWith('dz') && norm(t.artist) === x.key) return t.artistId.slice(2); return null; }
function toggleFollow(a) {
  if (isFollowed(a.id)) { FOLLOWS = FOLLOWS.filter(f => String(f.id) !== String(a.id)); toast('Tu ne suis plus ' + a.name); }
  else { FOLLOWS.push({ id: String(a.id), name: a.name, pic: a.pic || '' }); toast('Tu suis ' + a.name); }
  saveFollows();
}
async function loadDisco(id, force, prog) {
  const c = DISCO[id]; if (c && !force && Date.now() - c.at < 7 * DAY) return c;
  const art = await dz('/artist/' + id);
  if (art.error) throw new Error('artiste introuvable');
  const al = await dz('/artist/' + id + '/albums?limit=200'), list = al.data || [], rel = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; if (prog) prog(i + 1, list.length);
    let tr = [];
    try { const r = await dz('/album/' + a.id + '/tracks?limit=200'); tr = (r.data || []).map(x => x.title_short || x.title); } catch { }
    rel.push({ id: a.id, title: a.title, type: a.record_type || 'album', year: (a.release_date || '').slice(0, 4), cover: a.cover_medium, tracks: tr });
    await new Promise(r => setTimeout(r, 120));
  }
  const d = { at: Date.now(), artist: { id: String(id), name: art.name, pic: art.picture_medium }, rel };
  DISCO[id] = d; store.set('disco', DISCO);
  const f = FOLLOWS.find(x => String(x.id) === String(id)); if (f && !f.pic) { f.pic = art.picture_medium; saveFollows(); }
  return d;
}
function copyMissing(rels, name) {
  const lines = rels.flatMap(r => r.miss.map(x => `${name} - ${x}`));
  if (!lines.length) return toast('Rien ne manque 👌');
  navigator.clipboard.writeText([...new Set(lines)].join('\n')).then(() => toast(`${lines.length} titre${lines.length > 1 ? 's' : ''} copié${lines.length > 1 ? 's' : ''}`)).catch(() => toast('Copie impossible'));
}
function vDisco(m, id) {
  id = String(id);
  const f = FOLLOWS.find(x => String(x.id) === id), c = DISCO[id], name = (c && c.artist.name) || (f && f.name) || 'cet artiste';
  m.innerHTML = `<button class="back">‹ Retour</button><div id="dz"><p class="t2">Chargement de la discographie de ${esc(name)}…</p></div>`;
  loadDisco(id, false, (i, n) => { const el = $('#dz'); if (el && view.name === 'disco') el.innerHTML = `<p class="t2">Chargement de la discographie de ${esc(name)}… ${i}/${n}</p>`; })
    .then(d => { if (view.name === 'disco' && String(view.arg) === id) renderDisco(d, view.filter || 'all'); })
    .catch(e => { const el = $('#dz'); if (el) el.innerHTML = `<p class="t2">Impossible de charger la discographie (${esc(String(e.message || e))}). Vérifie ta connexion.</p>`; });
}
function renderDisco(d, filter) {
  const el = $('#dz'); if (!el || !d) return;
  const k = norm(d.artist.name), id = String(d.artist.id);
  const mine = L.all.filter(t => !t.trashed && (t.artists.some(a => norm(a) === k) || t.artistId === 'dz' + id));
  const have = new Set(mine.map(t => tkey(t.title)));
  const seen = new Map();
  for (const r of d.rel) { const kk = r.type + '|' + key2(cleanAlb(r.title)); const o = seen.get(kk); if (!o || r.tracks.length > o.tracks.length) seen.set(kk, r); }
  const rel = [...seen.values()].map(r => {
    const got = r.tracks.filter(x => have.has(tkey(x))).length;
    return { ...r, got, miss: r.tracks.filter(x => !have.has(tkey(x))), st: !r.tracks.length ? 'unk' : got === r.tracks.length ? 'full' : got ? 'part' : 'none' };
  }).sort((a, b) => (b.year || '').localeCompare(a.year || ''));
  view.rel = rel; view.dzName = d.artist.name;
  const albums = rel.filter(r => r.type !== 'single');
  const allT = new Set(rel.flatMap(r => r.tracks.map(tkey))), gotT = [...allT].filter(x => have.has(x)).length;
  const full = albums.filter(r => r.st === 'full').length, dups = mine.filter(t => t.dup).length, fol = isFollowed(id), libX = L.artistMap.get(k);
  DISCO[id].sum = `${full}/${albums.length} albums complets`; store.set('disco', DISCO);
  const FL = { all: 'Tout', part: 'Incomplets', none: 'Absents', full: 'Complets' };
  const GN = { album: 'Albums', ep: 'EP', single: 'Singles', compile: 'Compilations' };
  const shown = rel.filter(r => filter === 'all' || r.st === filter);
  el.innerHTML = `<section class="hero"><img class="dzpic" src="${d.artist.pic || ''}" alt=""><div><div class="kind">Discographie</div><h1>${esc(d.artist.name)}</h1>
    <div class="sub">${full}/${albums.length} albums et EP complets · ${gotT}/${allT.size} titres différents · ${mine.length} sons chez toi${dups ? ` · <a id="dzDups">${dups} doublon${dups > 1 ? 's' : ''} à nettoyer</a>` : ''}</div>
    <div class="tools"><button class="btn${fol ? ' alt' : ''}" id="dzFollow">${fol ? '✓ Suivi' : '+ Suivre'}</button>${libX ? `<button class="btn alt" data-artist="${esc(libX.key)}">Dans ma bibliothèque</button>` : ''}<button class="btn alt" id="dzCopyAll">Copier tous les manquants</button><button class="btn alt" id="dzRefresh">Actualiser</button></div></div></section>
    <div class="chips" style="margin-bottom:6px">${Object.entries(FL).map(([kk, l]) => `<button class="chip${filter === kk ? ' on' : ''}" data-dzf="${kk}">${l} (${kk === 'all' ? rel.length : rel.filter(r => r.st === kk).length})</button>`).join('')}</div>
    ${Object.entries(GN).map(([ty, label]) => {
      const g = shown.filter(r => r.type === ty); if (!g.length) return '';
      return `<h2>${label}</h2><div class="dlist">${g.map(r => { const i = rel.indexOf(r); return `<div class="drel ${r.st}" data-dx="${i}"><div class="dhead"><img src="${r.cover || ''}" alt="" loading="lazy"><div class="meta"><div class="t1">${esc(r.title)}</div><div class="t2">${r.year || ''}${r.tracks.length ? ' · ' + r.tracks.length + ' titre' + (r.tracks.length > 1 ? 's' : '') : ''}</div><div class="pg"><i style="width:${r.tracks.length ? r.got / r.tracks.length * 100 : 0}%"></i></div></div><span class="st">${r.st === 'full' ? '✓ Complet' : r.st === 'part' ? r.got + '/' + r.tracks.length : r.st === 'none' ? 'Absent' : '?'}</span></div><div class="dtr">${r.tracks.map(x => { const ok = have.has(tkey(x)); return `<div class="${ok ? 'ok' : 'ko'}">${ok ? '✓' : '✗'} ${esc(x)}</div>`; }).join('')}${r.miss.length ? `<button class="btn sm alt" data-dzcopy="${i}">Copier les ${r.miss.length} manquants</button>` : ''}</div></div>`; }).join('')}</div>`;
    }).join('')}`;
  $('#dzFollow').onclick = () => { toggleFollow({ id, name: d.artist.name, pic: d.artist.pic }); renderDisco(d, filter); };
  $('#dzRefresh').onclick = () => { delete DISCO[id]; vDisco($('#main'), id); };
  $('#dzCopyAll').onclick = () => copyMissing(rel.filter(r => r.type !== 'single' || r.miss.length), d.artist.name);
  const dd = $('#dzDups'); if (dd) dd.onclick = () => go('repair', 'dups');
}
VIEWS.disco = vDisco; TOP.disco = 'artists';
$('#main').addEventListener('click', e => {
  const d = e.target.closest('[data-disco]'); if (d) { e.stopImmediatePropagation(); return go('disco', d.dataset.disco); }
  const f = e.target.closest('[data-dzf]'); if (f) { e.stopImmediatePropagation(); view.filter = f.dataset.dzf; return renderDisco(DISCO[view.arg], view.filter); }
  const cp = e.target.closest('[data-dzcopy]'); if (cp) { e.stopImmediatePropagation(); return copyMissing([view.rel[+cp.dataset.dzcopy]], view.dzName); }
  const x = e.target.closest('[data-dx]'); if (x && !e.target.closest('button,a,input')) { e.stopImmediatePropagation(); x.classList.toggle('open'); }
}, true);

/* Boutons sur la fiche artiste */
const _artBase14 = VIEWS.artist;
VIEWS.artist = (m, key) => {
  _artBase14(m, key);
  const x = L.artistMap.get(key), tl = m.querySelector('.hero .tools'); if (!x || !tl) return;
  const id = dzIdOf(x);
  tl.insertAdjacentHTML('beforeend', `<button class="btn alt" id="artDisco">${ic('disc')} Ma discographie</button><button class="btn alt" id="artFollow">${id && isFollowed(id) ? '✓ Suivi' : '+ Suivre'}</button>`);
  const resolve = async () => { if (id) return { id, name: x.name, pic: '' }; const a = await findArtist(x.name).catch(() => null); return a ? { id: String(a.id), name: a.name, pic: a.picture_medium } : null; };
  $('#artDisco').onclick = async () => { const a = await resolve(); if (a) go('disco', a.id); else toast('Artiste introuvable sur Deezer'); };
  $('#artFollow').onclick = async () => { const a = await resolve(); if (!a) return toast('Artiste introuvable'); toggleFollow(a); go('artist', key, false); };
};

/* Artistes suivis + verifier un artiste */
const followCard = f => `<div class="card art" data-disco="${f.id}"><div class="avatar"><span>${esc(((f.name || '?')[0] || '?').toUpperCase())}</span>${f.pic ? `<img src="${f.pic}" alt="" onerror="this.remove()">` : ''}</div><div class="t1">${esc(f.name)}</div><div class="t2">${DISCO[f.id] && DISCO[f.id].sum ? DISCO[f.id].sum : 'Voir la discographie'}</div></div>`;
const _arsBase14 = VIEWS.artists;
VIEWS.artists = (m, a) => {
  _arsBase14(m, a);
  const body = m.querySelector('#arBody'); if (!body) return;
  body.insertAdjacentHTML('beforebegin', `<div class="discover"><input id="dq" type="search" placeholder="Vérifier la discographie d’un artiste, même s’il n’est pas encore chez toi…"><button class="btn" id="dgo">Chercher</button></div>`
    + (FOLLOWS.length ? `<h2>Artistes suivis</h2><div class="grid">${FOLLOWS.map(followCard).join('')}</div><h2>Toute ta bibliothèque</h2>` : ''));
  const run = async () => { const q = $('#dq').value.trim(); if (!q) return; const r = await findArtist(q).catch(() => null); if (!r) return toast('Artiste introuvable'); go('disco', String(r.id)); };
  $('#dgo').onclick = run; $('#dq').onkeydown = e => { if (e.key === 'Enter') run(); };
};
const _homeBase14 = VIEWS.home;
VIEWS.home = (m, a) => {
  _homeBase14(m, a);
  if (FOLLOWS.length) { const q = m.querySelector('.quick'); if (q) q.insertAdjacentHTML('afterend', `<section class="shelf"><h2>Artistes suivis</h2><div class="srow">${FOLLOWS.map(followCard).join('')}</div></section>`); }
};

/* Lecture auto a la fin de la file */
function next(auto) {
  if (auto && SLEEP.eot) { SLEEP.eot = false; updSleep(); audio.pause(); toast('Bonne nuit 🌙'); return; }
  if (auto && P.repeat === 'one') { audio.currentTime = 0; audio.play(); return; }
  if (P.i + 1 < P.queue.length) return playAt(P.i + 1);
  if (P.repeat === 'all') { P.queue = (P.shuffle && !P.albumMode) ? smartShuffle(P.base) : P.base.slice(); P.added = 0; P.i = -1; return playAt(0); }
  const cur = P.queue[P.i];
  if (CFG.autoplay && cur) {
    const mx = buildRadio(norm(cur.artist)), recent = new Set(P.queue.slice(-60).map(t => t.id));
    const more = mx ? mx.list.filter(t => !recent.has(t.id)).slice(0, 25) : [];
    if (more.length) { P.queue.push(...more); P.base = P.queue.slice(); P.albumMode = false; toast('Lecture auto : des sons proches de « ' + cur.title + ' »'); return playAt(P.i + 1); }
  }
  if (!auto) { P.queue = P.base.slice(); P.added = 0; P.i = -1; playAt(0); }
}
const _setBase14 = VIEWS.settings;
VIEWS.settings = (m, a) => { _setBase14(m, a); const it = m.querySelector('[data-cfg="shuffleNoInterludes"]'); if (it) it.closest('.item').insertAdjacentHTML('beforebegin', tog('autoplay', 'Lecture auto : continuer avec des sons proches quand la file est finie')); };
/* ========== BLOC 15 : Ma collection (analyse de toutes les discographies) ========== */
if (!('colSingles' in CFG)) CFG.colSingles = false;
ICON.list = 'M3 5h2v2H3zm4 0h14v2H7zm-4 6h2v2H3zm4 0h14v2H7zm-4 6h2v2H3zm4 0h14v2H7z';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ARTID = store.get('artid', {});

/* Discographies gardees dans un fichier (pas dans la memoire de l'appli) */
let discoT = 0;
function saveDiscoFile() { clearTimeout(discoT); discoT = setTimeout(() => { try { T.core.invoke('save_lib_json', { name: 'disco.json', json: JSON.stringify(DISCO) }).catch(() => { }); } catch { } }, 1500); }
const _storeSet = store.set;
store.set = (k, v) => k === 'disco' ? saveDiscoFile() : _storeSet(k, v);
fetch(src(LIB + 'disco.json'), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => {
  if (d) DISCO = Object.assign(d, DISCO);
  if (Object.keys(DISCO).length) saveDiscoFile();
  try { localStorage.removeItem('disco'); } catch { }
}).catch(() => { });

async function loadDisco(id, force, prog, lite) {
  const c = DISCO[id]; if (c && !force && Date.now() - c.at < 7 * DAY) return c;
  const art = await dz('/artist/' + id);
  if (art.error) throw new Error('artiste introuvable');
  const al = await dz('/artist/' + id + '/albums?limit=200'), list = al.data || [], rel = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; if (prog) prog(i + 1, list.length);
    let tr = [];
    if (lite && a.record_type === 'single') tr = [a.title];
    else { try { const r = await dz('/album/' + a.id + '/tracks?limit=200'); tr = (r.data || []).map(x => x.title_short || x.title); } catch { } await sleep(120); }
    rel.push({ id: a.id, title: a.title, type: a.record_type || 'album', year: (a.release_date || '').slice(0, 4), cover: a.cover_medium, tracks: tr });
  }
  const d = { at: Date.now(), artist: { id: String(id), name: art.name, pic: art.picture_medium }, rel };
  DISCO[id] = d; saveDiscoFile();
  const f = FOLLOWS.find(x => String(x.id) === String(id)); if (f && !f.pic) { f.pic = art.picture_medium; saveFollows(); }
  return d;
}
function discoCompute(d, withSingles) {
  const k = norm(d.artist.name), id = String(d.artist.id);
  const mine = L.all.filter(t => !t.trashed && (t.artists.some(a => norm(a) === k) || t.artistId === 'dz' + id));
  const have = new Set(mine.map(t => tkey(t.title)));
  const seen = new Map();
  for (const r of d.rel) { const kk = r.type + '|' + key2(cleanAlb(r.title)); const o = seen.get(kk); if (!o || r.tracks.length > o.tracks.length) seen.set(kk, r); }
  const order = { album: 0, ep: 1, compile: 2, single: 3 };
  const rel = [...seen.values()].sort((a, b) => (order[a.type] ?? 4) - (order[b.type] ?? 4) || (a.year || '').localeCompare(b.year || ''));
  const albums = rel.filter(r => r.type !== 'single' && r.tracks.length);
  const full = albums.filter(r => r.tracks.every(x => have.has(tkey(x)))).length;
  const miss = new Map();
  for (const r of rel) { if (r.type === 'single' && !withSingles) continue; for (const x of r.tracks) { const kx = tkey(x); if (!have.has(kx) && !miss.has(kx)) miss.set(kx, { t: x, r }); } }
  return { full, total: albums.length, missing: [...miss.values()], dups: mine.filter(t => t.dup).length, mine: mine.length };
}

/* Analyse de tous les artistes */
function colTargets() {
  const t = L.artists.filter(x => x.tracks.length >= 2).map(x => ({ key: x.key, name: x.name, id: dzIdOf(x) || ARTID[x.key] || null, pic: x.photo, followed: false }));
  for (const f of FOLLOWS) {
    const k = norm(f.name), z = t.find(z => z.key === k || String(z.id) === String(f.id));
    if (z) { z.id = z.id || String(f.id); z.followed = true; } else t.push({ key: 'f:' + f.id, name: f.name, id: String(f.id), pic: f.pic, followed: true });
  }
  return t;
}
const SCAN = { running: false, i: 0, n: 0, cur: '' };
function updScan() {
  const el = $('#scanState'); if (!el) return;
  if (SCAN.running) el.innerHTML = `Analyse : ${SCAN.i}/${SCAN.n} · ${esc(SCAN.cur)}<div class="pg"><i style="width:${SCAN.n ? SCAN.i / SCAN.n * 100 : 0}%"></i></div>`;
  else { const ls = store.get('lastScan', 0); el.textContent = ls ? 'Dernière analyse complète : ' + new Date(ls).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'Aucune analyse complète pour l’instant.'; }
  const b = $('#scanBtn'); if (b) b.textContent = SCAN.running ? 'Analyse en cours…' : 'Analyser maintenant';
}
async function scanAll(force) {
  if (SCAN.running) return;
  SCAN.running = true;
  const targets = colTargets(); SCAN.n = targets.length; SCAN.i = 0; updScan();
  let last = 0;
  for (const tg of targets) {
    SCAN.i++; SCAN.cur = tg.name; updScan();
    try {
      let id = tg.id;
      if (!id) { const a = await findArtist(tg.name); await sleep(120); id = a ? String(a.id) : null; if (id && !tg.key.startsWith('f:')) { ARTID[tg.key] = id; store.set('artid', ARTID); } }
      if (id) await loadDisco(id, force, null, true);
    } catch { }
    if (view.name === 'collection' && Date.now() - last > 4000) { last = Date.now(); const s = $('#main').scrollTop; go('collection', view.arg, false); $('#main').scrollTop = s; }
  }
  SCAN.running = false; store.set('lastScan', Date.now()); updScan();
  if (view.name === 'collection') go('collection', view.arg, false);
  toast('Analyse des discographies terminée');
}
setTimeout(() => { if (Date.now() - store.get('lastScan', 0) > 7 * DAY) scanAll(false); }, 45000);

/* Page Ma collection */
const COLSEL = new Set();
function vCollection(m, filter) {
  filter = filter || 'inc';
  const T2 = colTargets().map(z => { const d = z.id && DISCO[z.id]; return { ...z, s: d ? discoCompute(d, CFG.colSingles) : null }; });
  const done = T2.filter(z => z.s).length, dupsAll = L.all.filter(t => t.dup && !t.trashed).length;
  const FL = { inc: 'Incomplets', full: 'Complets', todo: 'Pas encore analysés', fol: 'Suivis', all: 'Tous' };
  const test = { inc: z => z.s && z.s.missing.length, full: z => z.s && !z.s.missing.length, todo: z => !z.s, fol: z => z.followed, all: () => true };
  const rows = T2.filter(test[filter]).sort((a, b) => (b.s ? b.s.missing.length : -1) - (a.s ? a.s.missing.length : -1) || norm(a.name).localeCompare(norm(b.name)));
  view.colAll = T2;
  m.innerHTML = head('Ma collection', `${done}/${T2.length} artistes analysés`, `<button class="btn" id="scanBtn"></button>${dupsAll ? `<button class="btn alt" id="colDups">Nettoyer les doublons (${dupsAll})</button>` : ''}`)
    + `<div class="scanbar" id="scanState"></div>`
    + `<p class="t2" style="margin:0 0 12px">Compare ta bibliothèque avec la discographie complète de tes artistes (ceux qui ont au moins 2 sons chez toi, plus ceux que tu suis). Coche des artistes, puis crée la liste des titres qui te manquent.</p>`
    + `<div class="chips">${Object.entries(FL).map(([k, l]) => `<button class="chip${filter === k ? ' on' : ''}" data-colf="${k}">${l} (${T2.filter(test[k]).length})</button>`).join('')}</div>`
    + `<label class="item" style="margin-top:12px"><span>Inclure les singles dans la liste</span><input type="checkbox" class="sw" data-cfg="colSingles"${CFG.colSingles ? ' checked' : ''}></label>`
    + `<div class="clist">${rows.map(z => `<div class="crow${z.s && !z.s.missing.length ? ' full' : ''}"><input type="checkbox" class="cbox" data-cs="${esc(z.key)}"${COLSEL.has(z.key) ? ' checked' : ''}${z.s && z.s.missing.length ? '' : ' disabled'}><div class="avatar sm"><span>${esc(((z.name || '?')[0] || '?').toUpperCase())}</span>${z.pic ? `<img src="${z.pic}" alt="" onerror="this.remove()">` : ''}</div><div class="meta"${z.id ? ` data-disco="${z.id}"` : ''}><div class="t1">${esc(z.name)}${z.followed ? '<span class="fol">Suivi</span>' : ''}</div><div class="t2">${z.s ? `${z.s.full}/${z.s.total} albums complets · ${z.s.missing.length ? z.s.missing.length + ' titre' + (z.s.missing.length > 1 ? 's' : '') + ' manquant' + (z.s.missing.length > 1 ? 's' : '') : 'rien ne manque 👌'}${z.s.dups ? ' · ' + z.s.dups + ' doublon' + (z.s.dups > 1 ? 's' : '') : ''}` : 'Pas encore analysé'}</div>${z.s ? `<div class="pg"><i style="width:${z.s.total ? z.s.full / z.s.total * 100 : 100}%"></i></div>` : ''}</div></div>`).join('') || '<p class="t2">Rien dans cette catégorie.</p>'}</div>`
    + `<div class="selbar"><span id="selInfo"></span><button class="btn alt sm" id="selInc">Cocher tous les incomplets</button><button class="btn alt sm" id="selNone">Tout décocher</button><button class="btn" id="mkList">Créer la liste à télécharger</button></div>`;
  updScan(); updSel2();
  $('#scanBtn').onclick = () => { if (!SCAN.running) scanAll(false); };
  const cd = $('#colDups'); if (cd) cd.onclick = () => go('repair', 'dups');
  $('#selInc').onclick = () => { for (const z of T2) if (z.s && z.s.missing.length) COLSEL.add(z.key); go('collection', filter, false); };
  $('#selNone').onclick = () => { COLSEL.clear(); go('collection', filter, false); };
  $('#mkList').onclick = makeList;
}
function updSel2() {
  const el = $('#selInfo'); if (!el) return;
  const sel = (view.colAll || []).filter(z => COLSEL.has(z.key) && z.s);
  const n = sel.reduce((s, z) => s + z.s.missing.length, 0);
  el.textContent = sel.length ? `${sel.length} artiste${sel.length > 1 ? 's' : ''} coché${sel.length > 1 ? 's' : ''} · ${n} titre${n > 1 ? 's' : ''} à télécharger` : 'Coche les artistes à compléter';
}
async function makeList() {
  const sel = colTargets().filter(z => COLSEL.has(z.key));
  const lines = []; let nArt = 0;
  for (const z of sel) {
    const d = z.id && DISCO[z.id]; if (!d) continue;
    const s = discoCompute(d, CFG.colSingles); if (!s.missing.length) continue;
    nArt++; for (const mm of s.missing) lines.push(`${d.artist.name} - ${mm.t}`);
  }
  const uniq = [...new Set(lines)];
  if (!uniq.length) return toast('Rien à télécharger pour cette sélection');
  const dt = new Date(), name = `a-telecharger-${ymd(dt)}_${p2(dt.getHours())}${p2(dt.getMinutes())}.txt`;
  try { await navigator.clipboard.writeText(uniq.join('\n')); } catch { }
  try { await T.core.invoke('save_text', { name, content: uniq.join('\r\n') }); toast(`${uniq.length} titres de ${nArt} artiste${nArt > 1 ? 's' : ''} : liste ouverte dans le Bloc-notes et copiée`); }
  catch (e) { toast('Erreur : ' + e); }
}
VIEWS.collection = vCollection;
$('#main').addEventListener('click', e => {
  const f = e.target.closest('[data-colf]'); if (f) { e.stopImmediatePropagation(); go('collection', f.dataset.colf, false); }
}, true);
$('#main').addEventListener('change', e => {
  const cs = e.target.dataset.cs; if (cs) { e.target.checked ? COLSEL.add(cs) : COLSEL.delete(cs); updSel2(); }
  if (e.target.dataset.cfg === 'colSingles' && view.name === 'collection') go('collection', view.arg, false);
});
$('.nav[data-view="stats"]').insertAdjacentHTML('afterend', `<button class="nav" data-view="collection">${ic('list')}<span>Ma collection</span></button>`);
$('.nav[data-view="collection"]').onclick = () => { hist = []; go('collection', null, false); };
/* ========== BLOC 16 : choix des albums + liste optimisee ========== */
if (!('colAlbumLines' in CFG)) CFG.colAlbumLines = true;
let RSEL = new Set(store.get('rsel', []));
const saveRsel = () => store.set('rsel', [...RSEL]);
const COLOPEN = new Set();
const TYPEN = { album: 'Album', ep: 'EP', single: 'Single', compile: 'Compilation' };

function discoCompute(d, withSingles) {
  const k = norm(d.artist.name), id = String(d.artist.id);
  const mine = L.all.filter(t => !t.trashed && (t.artists.some(a => norm(a) === k) || t.artistId === 'dz' + id));
  const have = new Set(mine.map(t => tkey(t.title)));
  const seen = new Map();
  for (const r of d.rel) { const kk = r.type + '|' + key2(cleanAlb(r.title)); const o = seen.get(kk); if (!o || r.tracks.length > o.tracks.length) seen.set(kk, r); }
  const order = { album: 0, ep: 1, compile: 2, single: 3 };
  const rels = [...seen.values()].sort((a, b) => (order[a.type] ?? 4) - (order[b.type] ?? 4) || (b.year || '').localeCompare(a.year || ''))
    .map(r => ({ r, key: id + ':' + r.id, miss: r.tracks.filter(x => !have.has(tkey(x))) }));
  const albums = rels.filter(z => z.r.type !== 'single' && z.r.tracks.length);
  const full = albums.filter(z => !z.miss.length).length;
  const pick = rels.filter(z => z.miss.length && (withSingles || z.r.type !== 'single'));
  const miss = new Map();
  for (const z of pick) for (const x of z.miss) { const kx = tkey(x); if (!miss.has(kx)) miss.set(kx, { t: x, r: z.r }); }
  return { full, total: albums.length, missing: [...miss.values()], rels, pick, dups: mine.filter(t => t.dup).length, mine: mine.length };
}

const reCol = () => { const s = $('#main').scrollTop; go('collection', view.arg, false); $('#main').scrollTop = s; };
function vCollection(m, filter) {
  filter = filter || 'inc';
  const T2 = colTargets().map(z => { const d = z.id && DISCO[z.id]; return { ...z, s: d ? discoCompute(d, CFG.colSingles) : null }; });
  const done = T2.filter(z => z.s).length, dupsAll = L.all.filter(t => t.dup && !t.trashed).length;
  const FL = { inc: 'Incomplets', full: 'Complets', todo: 'Pas encore analysés', fol: 'Suivis', all: 'Tous' };
  const test = { inc: z => z.s && z.s.missing.length, full: z => z.s && !z.s.missing.length, todo: z => !z.s, fol: z => z.followed, all: () => true };
  const rows = T2.filter(test[filter]).sort((a, b) => (b.s ? b.s.missing.length : -1) - (a.s ? a.s.missing.length : -1) || norm(a.name).localeCompare(norm(b.name)));
  view.colAll = T2;
  const rowH = z => {
    const can = z.s && z.s.pick.length, sel = can ? z.s.pick.filter(p => RSEL.has(p.key)).length : 0, open = z.id && COLOPEN.has(z.id);
    const choosable = z.s ? z.s.rels.filter(r => r.miss.length) : [];
    return `<div class="crow2${z.s && !z.s.missing.length ? ' full' : ''}"><div class="crow">
      <input type="checkbox" class="cbox" data-ca="${z.id || ''}"${can && sel === z.s.pick.length ? ' checked' : ''}${can ? '' : ' disabled'} data-ind="${can && sel && sel < z.s.pick.length ? 1 : 0}">
      <div class="avatar sm"><span>${esc(((z.name || '?')[0] || '?').toUpperCase())}</span>${z.pic ? `<img src="${z.pic}" alt="" onerror="this.remove()">` : ''}</div>
      <div class="meta"${z.id ? ` data-disco="${z.id}"` : ''}><div class="t1">${esc(z.name)}${z.followed ? '<span class="fol">Suivi</span>' : ''}</div><div class="t2">${z.s ? `${z.s.full}/${z.s.total} albums complets · ${z.s.missing.length ? z.s.missing.length + ' titre' + (z.s.missing.length > 1 ? 's' : '') + ' manquant' + (z.s.missing.length > 1 ? 's' : '') : 'rien ne manque 👌'}${z.s.dups ? ' · ' + z.s.dups + ' doublon' + (z.s.dups > 1 ? 's' : '') : ''}` : 'Pas encore analysé'}</div>${z.s ? `<div class="pg"><i style="width:${z.s.total ? z.s.full / z.s.total * 100 : 100}%"></i></div>` : ''}</div>
      ${choosable.length ? `<button class="btn sm alt" data-cx="${z.id}">${open ? 'Fermer' : 'Choisir les sorties'}${sel ? ` · ${sel} choisi${sel > 1 ? 's' : ''}` : ''}</button>` : ''}
    </div>${open ? `<div class="calb"><div class="cq"><button class="chip" data-cq="${z.id}|all">Tout</button><button class="chip" data-cq="${z.id}|albums">Albums et EP</button><button class="chip" data-cq="${z.id}|singles">Singles</button><button class="chip" data-cq="${z.id}|none">Aucun</button></div>${choosable.map((r, i) => (i === 0 || choosable[i - 1].r.type !== r.r.type ? `<div class="cah">${({ album: 'Albums', ep: 'EP', compile: 'Compilations', single: 'Singles' })[r.r.type] || 'Autres'}</div>` : '') + `<label class="ca"><input type="checkbox" class="cbox" data-rs="${r.key}"${RSEL.has(r.key) ? ' checked' : ''}><img src="${r.r.cover || ''}" alt="" loading="lazy"><div class="meta"><div class="t1">${esc(r.r.title)}</div><div class="t2">${TYPEN[r.r.type] || 'Album'}${r.r.year ? ' · ' + r.r.year : ''} · ${r.miss.length === r.r.tracks.length ? 'tout manque (' + r.miss.length + ')' : r.miss.length + '/' + r.r.tracks.length + ' manquants'}</div></div></label>`).join('')}</div>` : ''}</div>`;
  };
  m.innerHTML = head('Ma collection', `${done}/${T2.length} artistes analysés`, `<button class="btn" id="scanBtn"></button>${dupsAll ? `<button class="btn alt" id="colDups">Nettoyer les doublons (${dupsAll})</button>` : ''}`)
    + `<div class="scanbar" id="scanState"></div>`
    + `<p class="t2" style="margin:0 0 12px">Coche un artiste pour prendre toutes ses sorties incomplètes, ou clique sur « Choisir les albums » pour choisir une par une.</p>`
    + `<div class="chips">${Object.entries(FL).map(([k, l]) => `<button class="chip${filter === k ? ' on' : ''}" data-colf="${k}">${l} (${T2.filter(test[k]).length})</button>`).join('')}</div>`
    + `<label class="item" style="margin-top:12px"><span>Inclure les singles quand je coche un artiste entier</span><input type="checkbox" class="sw" data-cfg="colSingles"${CFG.colSingles ? ' checked' : ''}></label>`
    + `<label class="item"><span>Albums entiers sur une seule ligne (plus rapide à télécharger)</span><input type="checkbox" class="sw" data-cfg="colAlbumLines"${CFG.colAlbumLines ? ' checked' : ''}></label>`
    + `<div class="clist">${rows.map(rowH).join('') || '<p class="t2">Rien dans cette catégorie.</p>'}</div>`
    + `<div class="selbar"><span id="selInfo"></span><button class="btn alt sm" id="selInc">Tout cocher (incomplets)</button><button class="btn alt sm" id="selNone">Tout décocher</button><button class="btn" id="mkList">Créer la liste à télécharger</button></div>`;
  $$('[data-ind="1"]').forEach(c => { c.indeterminate = true; });
  updScan(); updSel2();
  $('#scanBtn').onclick = () => { if (!SCAN.running) scanAll(false); };
  const cd = $('#colDups'); if (cd) cd.onclick = () => go('repair', 'dups');
  $('#selInc').onclick = () => { for (const z of T2) if (z.s) for (const p of z.s.pick) RSEL.add(p.key); saveRsel(); reCol(); };
  $('#selNone').onclick = () => { RSEL.clear(); saveRsel(); reCol(); };
  $('#mkList').onclick = makeList;
}
function selCounts() {
  const byArt = new Map();
  for (const k of RSEL) { const [aid, rid] = k.split(':'); if (!byArt.has(aid)) byArt.set(aid, new Set()); byArt.get(aid).add(rid); }
  let nRel = 0, nT = 0;
  for (const [aid, rids] of byArt) {
    const d = DISCO[aid]; if (!d) continue;
    const s = discoCompute(d, true), seenT = new Set();
    for (const z of s.rels) if (rids.has(String(z.r.id)) && z.miss.length) { nRel++; for (const x of z.miss) seenT.add(tkey(x)); }
    nT += seenT.size;
  }
  return { byArt, nRel, nT };
}
function updSel2() {
  const el = $('#selInfo'); if (!el) return;
  const { nRel, nT } = selCounts();
  el.textContent = nRel ? `${nRel} sortie${nRel > 1 ? 's' : ''} choisie${nRel > 1 ? 's' : ''} · ${nT} titre${nT > 1 ? 's' : ''} à télécharger` : 'Coche les albums à compléter';
}
async function makeList() {
  const { byArt } = selCounts(), albLines = [], trLines = [];
  for (const [aid, rids] of byArt) {
    const d = DISCO[aid]; if (!d) continue;
    const s = discoCompute(d, true), chosen = s.rels.filter(z => rids.has(String(z.r.id)) && z.miss.length), done = new Set();
    if (CFG.colAlbumLines) for (const z of chosen) if (z.r.type !== 'single' && z.miss.length === z.r.tracks.length && z.r.tracks.length > 1) { albLines.push(`${d.artist.name} - ${z.r.title}`); z.miss.forEach(x => done.add(tkey(x))); z.whole = true; }
    for (const z of chosen) { if (z.whole) continue; for (const x of z.miss) { const kx = tkey(x); if (done.has(kx)) continue; done.add(kx); trLines.push(`${d.artist.name} - ${x}`); } }
  }
  if (!albLines.length && !trLines.length) return toast('Coche d’abord les albums à télécharger');
  const dt = new Date(), stamp = `${ymd(dt)}_${p2(dt.getHours())}${p2(dt.getMinutes())}`;
  try {
    if (albLines.length) await T.core.invoke('save_text', { name: `albums-${stamp}.txt`, content: albLines.join('\r\n') });
    if (trLines.length) await T.core.invoke('save_text', { name: `titres-${stamp}.txt`, content: trLines.join('\r\n') });
    toast(`${albLines.length ? albLines.length + ' album' + (albLines.length > 1 ? 's' : '') + ' entier' + (albLines.length > 1 ? 's' : '') : ''}${albLines.length && trLines.length ? ' + ' : ''}${trLines.length ? trLines.length + ' titre' + (trLines.length > 1 ? 's' : '') : ''} : ouvert dans le Bloc-notes`);
  } catch (e) { toast('Erreur : ' + e); }
}
$('#main').addEventListener('click', e => {
  const cx = e.target.closest('[data-cx]'); if (!cx) return;
  e.stopImmediatePropagation(); const id = cx.dataset.cx; COLOPEN.has(id) ? COLOPEN.delete(id) : COLOPEN.add(id); reCol();
}, true);
$('#main').addEventListener('change', e => {
  const ca = e.target.dataset.ca;
  if (ca) {
    const d = DISCO[ca]; if (!d) return;
    const pick = discoCompute(d, CFG.colSingles).pick.map(p => p.key), all = pick.every(k => RSEL.has(k));
    pick.forEach(k => all ? RSEL.delete(k) : RSEL.add(k)); saveRsel(); reCol(); return;
  }
  const rs = e.target.dataset.rs;
  if (rs) {
    e.target.checked ? RSEL.add(rs) : RSEL.delete(rs); saveRsel();
    if (view.name === 'collection') reCol();
    else { const { nRel } = selCounts(); toast(`${nRel} sortie${nRel > 1 ? 's' : ''} dans ta liste (crée-la depuis Ma collection)`); }
    return;
  }
  if (e.target.dataset.cfg === 'colAlbumLines' && view.name === 'collection') reCol();
});
/* ========== BLOC 17 : selection rapide (tout / albums / singles / aucun) ========== */
$('#main').addEventListener('click', e => {
  const q = e.target.closest('[data-cq]'); if (!q) return;
  e.stopImmediatePropagation();
  const [id, mode] = q.dataset.cq.split('|'), d = DISCO[id]; if (!d) return;
  const rels = discoCompute(d, true).rels.filter(r => r.miss.length);
  for (const r of rels) {
    const isSingle = r.r.type === 'single';
    const on = mode === 'all' || (mode === 'albums' && !isSingle) || (mode === 'singles' && isSingle);
    on ? RSEL.add(r.key) : RSEL.delete(r.key);
  }
  saveRsel(); reCol();
}, true);
/* ========== BLOC 18 : nettoyage automatique des doublons ========== */
const dupKey = t => key2(cleanT(t.title)) + '|' + key2(t.artist);
async function autoDedupe() {
  const dups = L.all.filter(t => t.dup && !t.trashed && !(OV.tracks[t.id] && OV.tracks[t.id].dup === false));
  if (!dups.length) return toast('Aucun doublon à nettoyer 👌');
  if (!await ask(`Supprimer ${dups.length} doublon${dups.length > 1 ? 's' : ''} ? La meilleure version de chaque son est gardée, avec tes likes, playlists et écoutes. Les autres partent dans la corbeille Windows.`, null, true)) return;
  const keepers = new Map();
  for (const t of L.all) if (!t.dup && !t.trashed) { const k = dupKey(t); if (!keepers.has(k)) keepers.set(k, t); }
  for (const d of dups) {
    const k = keepers.get(dupKey(d)); if (!k) continue;
    if (likes.has(d.id)) likes.add(k.id);
    if (plays[d.id]) plays[k.id] = (plays[k.id] || 0) + plays[d.id];
    for (const pl of PL) if (!pl.smart && pl.tracks.includes(d.id)) pl.tracks = [...new Set(pl.tracks.map(x => x === d.id ? k.id : x))];
    for (const h of HIST) if (h.id === d.id) h.id = k.id;
  }
  saveLikes(); savePL(); store.set('plays', plays); store.set('hist', HIST);
  await deleteTracks(dups, true);
}
async function deleteTracks(list, noAsk) {
  list = list.filter(Boolean); if (!list.length) return;
  if (!noAsk) {
    const msg = list.length === 1 ? `Supprimer « ${list[0].title} » ?` : `Supprimer ces ${list.length} morceaux ?`;
    if (!await ask(msg + ' Les fichiers partent dans la corbeille Windows et disparaissent de l’appli, de tes likes et playlists (et du cloud quand il sera branché).', null, true)) return;
  }
  const ids = new Set(list.map(t => t.id)), cur = P.queue[P.i];
  if (cur && ids.has(cur.id)) {
    const nx = P.queue.slice(P.i + 1).find(t => !ids.has(t.id));
    audio.pause(); audio.removeAttribute('src'); audio.load();
    P.queue = P.queue.filter(t => !ids.has(t.id)); P.base = P.base.filter(t => !ids.has(t.id)); P.i = -1;
    if (nx) playAt(P.queue.indexOf(nx));
  } else if (cur) { P.queue = P.queue.filter(t => !ids.has(t.id)); P.base = P.base.filter(t => !ids.has(t.id)); P.i = P.queue.indexOf(cur); }
  await new Promise(r => setTimeout(r, 300));
  let n = 0;
  for (let i = 0; i < list.length; i += 200) {
    try { n += await T.core.invoke('delete_tracks', { files: list.slice(i, i + 200).map(t => t.file) }); } catch (e) { toast('Erreur : ' + e); }
  }
  for (const id of ids) { likes.delete(id); const o = OV.tracks[id] = OV.tracks[id] || {}; o.trashed = true; o.deleted = true; }
  saveLikes(); PL.forEach(p => { if (!p.smart) p.tracks = p.tracks.filter(id => !ids.has(id)); }); savePL();
  OV.deleted = [...new Set([...(OV.deleted || []), ...ids])];
  await saveOV(); await reload();
  toast(`${n} morceau${n > 1 ? 'x' : ''} supprimé${n > 1 ? 's' : ''}`);
  try { store.set('mstamp2', await T.core.invoke('music_stamp_all')); } catch { }
  runIndexer();
}
const _repBase18 = VIEWS.repair;
VIEWS.repair = (m, tab) => {
  _repBase18(m, tab);
  if ((tab || 'missing') === 'dups') { const l = m.querySelector('.list'); if (l) l.insertAdjacentHTML('afterbegin', `<div class="tools" style="margin-bottom:12px"><button class="btn" id="autoDup">Tout nettoyer automatiquement</button><span class="t2">Garde la meilleure qualité de chaque son, avec tes likes, playlists et écoutes.</span></div>`); const b = $('#autoDup'); if (b) b.onclick = autoDedupe; }
};
const _colBase18 = VIEWS.collection;
VIEWS.collection = (m, a) => { _colBase18(m, a); const b = $('#colDups'); if (b) b.onclick = autoDedupe; };
/* ========== BLOC 19 : importer un dossier entier ========== */
async function addMusic(folder) {
  if (folder) {
    let r = '';
    try { r = await T.core.invoke('import_folder'); } catch (e) { return toast('Erreur : ' + e); }
    const [k, a, b] = r.split('|');
    if (k === 'ANNULE') return;
    if (k === 'VERS') return ask('Choisis le dossier qui contient directement tes sons, pas un dossier plus haut (comme Téléchargements).', null, true);
    if (k === 'VIDE') return ask(`Aucun son reconnu dans ce dossier. Il contient ${a} fichier(s) : ${b}. Envoie-moi cette liste et j’ajoute ces formats.`, null, true);
    if (k === 'DEJA') { toast(`Ce dossier est déjà dans ta bibliothèque (${a} sons) : référencement lancé`); runIndexer(); return; }
    const mins = Math.max(1, Math.round(+a * 1.5 / 60));
    await ask(`${a} sons ajoutés à ta bibliothèque (dossier « ${b} »). Pochettes, albums et paroles arrivent automatiquement, compte environ ${mins} min. Tu peux continuer à utiliser l’appli pendant ce temps.`, null, true);
    try { store.set('mstamp2', await T.core.invoke('music_stamp_all')); } catch { }
    runIndexer();
    return;
  }
  let added = [];
  try { added = await T.core.invoke('add_music', { folder: false }); } catch (e) { return toast('Erreur : ' + e); }
  if (!added.length) return toast('Aucun son ajouté (déjà dans ta bibliothèque ?)');
  const n = added.length;
  toast(`${n} son${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''} : pochettes et paroles en cours…`);
  try { store.set('mstamp2', await T.core.invoke('music_stamp_all')); } catch { }
  runIndexer();
}
/* ========== BLOC 24 : progression des ajouts ========== */
if (!('showProg' in CFG)) CFG.showProg = true;
document.body.insertAdjacentHTML('beforeend', `<div id="ixBar" hidden><div class="ixt"><span id="ixTxt"></span><button class="icon sm" id="ixHide" title="Masquer (réaffichable dans Réglages)">${ic('close')}</button></div><div class="pg"><i id="ixFill"></i></div></div>`);
let ixWas = false, ixLastReload = 0;
async function ixRefresh() {
  const before = L.tracks.length;
  await loadLibrary();
  const typing = document.activeElement && document.activeElement.matches('input,textarea');
  if (L.tracks.length !== before && !typing && ['songs', 'albums', 'artists', 'home', 'collection'].includes(view.name)) { const s = $('#main').scrollTop; go(view.name, view.arg, false); $('#main').scrollTop = s; }
}
async function ixPoll() {
  let pr = null;
  try { const r = await fetch(src(LIB + 'progress.json'), { cache: 'no-store' }); if (r.ok) pr = await r.json(); } catch { }
  const running = !!(pr && !pr.done && Date.now() - pr.at < 120000);
  $('#ixBar').hidden = !(running && CFG.showProg);
  if (running) {
    $('#ixTxt').textContent = `${pr.kind === 'paroles' ? 'Recherche des paroles' : 'Ajout en cours'} : ${pr.i} / ${pr.n} sons · ${pr.cur || ''}`;
    $('#ixFill').style.width = (pr.n ? pr.i / pr.n * 100 : 0) + '%';
    if (Date.now() - ixLastReload > 30000) { ixLastReload = Date.now(); ixRefresh(); }
  } else if (ixWas) { await ixRefresh(); toast('Ajout terminé : bibliothèque à jour'); }
  ixWas = running;
  const b = $('#addMusic'); if (b) b.classList.toggle('busy', running || indexing);
}
setInterval(ixPoll, 2000); ixPoll();
$('#ixHide').onclick = () => { CFG.showProg = false; saveCfg(); $('#ixBar').hidden = true; toast('Barre masquée : réaffiche-la dans Réglages > Bibliothèque'); };
const _setBase24 = VIEWS.settings;
VIEWS.settings = (m, a) => { _setBase24(m, a); const hd = m.querySelector('[data-cfg="hideDups"]'); if (hd) hd.closest('.item').insertAdjacentHTML('afterend', tog('showProg', 'Afficher la barre de progression des ajouts')); };
$('#main').addEventListener('change', e => { if (e.target.dataset.cfg === 'showProg') ixPoll(); });
/* ========== BLOC 25 : import au choix, suppressions, reglages refaits, lecteur allege ========== */
if (!('autoBackup' in CFG)) CFG.autoBackup = true;

/* Import : copier ou deplacer */
function chooseMode() {
  return new Promise(res => {
    const md = $('#modal');
    md.innerHTML = `<div class="box"><div class="t1">Comment ajouter ces sons ?</div>
      <button class="opt" data-m="copy"><strong>Copier</strong><small>Tes fichiers restent où ils sont. Ça prend de la place en plus sur ton disque.</small></button>
      <button class="opt" data-m="move"><strong>Déplacer</strong><small>Tes fichiers quittent leur dossier et passent dans l’appli. Aucune place en plus.</small></button>
      <div class="tools"><button class="btn alt" data-m="">Annuler</button></div></div>`;
    md.hidden = false; md.onkeydown = null;
    md.onclick = e => { const b = e.target.closest('[data-m]'); if (!b && e.target !== md) return; md.hidden = true; res(b ? b.dataset.m : ''); };
  });
}
async function addMusic(folder) {
  const mode = await chooseMode(); if (!mode) return;
  toast(folder ? 'Choisis ton dossier : l’ajout démarre ensuite (plusieurs minutes si tu as beaucoup de sons)' : 'Choisis tes fichiers (Ctrl+A pour tout sélectionner)');
  if (folder) {
    let r = '';
    try { r = await T.core.invoke('import_folder3', { mode }); } catch (e) { return toast('Erreur : ' + e); }
    const [k, a, b, c] = r.split('|');
    if (k === 'ANNULE') return;
    if (k === 'VERS') return ask('Ce dossier contient la bibliothèque de l’appli : choisis plutôt le dossier où sont tes sons.', null, true);
    if (k === 'DEJA') return ask('Ce dossier fait déjà partie de la bibliothèque de l’appli.', null, true);
    if (k === 'VIDE') return ask(`Aucun son reconnu dans ce dossier. Il contient ${a} fichier(s) : ${b}. Envoie-moi cette liste et j’ajoute ces formats.`, null, true);
    const n = +a, skipped = +c || 0;
    if (!n) return ask(`Aucun nouveau son : les ${skipped} sons de « ${b} » sont déjà dans ta bibliothèque.`, null, true);
    ask(`${n} son${n > 1 ? 's' : ''} ${mode === 'copy' ? 'copié' : 'déplacé'}${n > 1 ? 's' : ''} depuis « ${b} »${skipped ? ` (${skipped} déjà présents)` : ''}. Pochettes, albums et paroles arrivent automatiquement, compte environ ${Math.max(1, Math.round(n * 1.5 / 60))} min. Tu peux utiliser l’appli pendant ce temps.`, null, true);
  } else {
    let added = [];
    try { added = await T.core.invoke('add_music2', { mode }); } catch (e) { return toast('Erreur : ' + e); }
    if (!added.length) return toast('Aucun son ajouté (déjà dans ta bibliothèque ?)');
    toast(`${added.length} son${added.length > 1 ? 's' : ''} ajouté${added.length > 1 ? 's' : ''} : pochettes et paroles en cours…`);
  }
  try { store.set('mstamp2', await T.core.invoke('music_stamp_all')); } catch { }
  runIndexer();
}

/* Sauvegardes : supprimer */
async function drawBk2() {
  const el = $('#bkList'); if (!el) return;
  let v = []; try { v = await T.core.invoke('list_backups'); } catch { }
  el.innerHTML = v.length ? v.map(n => `<div class="setrow"><div><strong>${esc(bkLabel(n))}</strong></div><div class="setr"><button class="btn sm alt" data-bk="${esc(n)}">Restaurer</button><button class="btn sm alt danger" data-bkdel="${esc(n)}">Supprimer</button></div></div>`).join('') : '<p class="t2" style="padding:8px 4px">Aucune sauvegarde.</p>';
  const all = $('#bkAll'); if (all) all.hidden = !v.length;
}
$('#main').addEventListener('click', async e => {
  const d = e.target.closest('[data-bkdel]');
  if (d) {
    e.stopImmediatePropagation();
    if (await ask('Supprimer cette sauvegarde ?', null, true)) { try { await T.core.invoke('delete_backup', { name: d.dataset.bkdel }); toast('Sauvegarde supprimée'); } catch (err) { toast('Erreur : ' + err); } drawBk2(); }
    return;
  }
  if (e.target.closest('#bkAll')) {
    e.stopImmediatePropagation();
    if (await ask('Supprimer TOUTES les sauvegardes ?', null, true)) { try { const n = await T.core.invoke('delete_all_backups'); toast(n + ' sauvegarde(s) supprimée(s)'); } catch (err) { toast('Erreur : ' + err); } drawBk2(); }
    return;
  }
  const t = e.target.closest('[data-stab]');
  if (t) { e.stopImmediatePropagation(); go('settings', t.dataset.stab, false); }
}, true);

/* Tout supprimer */
async function wipeAll() {
  let nf = 0; try { nf = +String(await T.core.invoke('music_stamp_all')).split('-')[0] || 0; } catch { }
  const t = await ask(`Tu vas supprimer DÉFINITIVEMENT les ${nf} sons enregistrés dans l’appli, avec pochettes, paroles, albums, likes, playlists et écoutes. Pas de corbeille. Si tu les as importés en « Déplacer », ce sont tes seules copies. Tape SUPPRIMER pour confirmer.`, '');
  if (t === null) return;
  if (t.toUpperCase() !== 'SUPPRIMER') return toast('Mot incorrect : rien n’a été supprimé');
  audio.pause(); audio.removeAttribute('src'); audio.load();
  P.queue = []; P.base = []; P.i = -1;
  $('#npTitle').textContent = 'Rien en lecture'; $('#npArtist').textContent = ''; $('#npCover').style.visibility = 'hidden';
  await new Promise(r => setTimeout(r, 400));
  try { await T.core.invoke('wipe_library'); } catch (e) { return toast('Erreur : ' + e); }
  likes.clear(); saveLikes(); PL.forEach(p => { if (!p.smart) p.tracks = []; }); savePL();
  for (const o of [plays, skips]) for (const k of Object.keys(o)) delete o[k];
  HIST.length = 0; store.set('plays', {}); store.set('skips', {}); store.set('hist', []); store.set('last', null); store.set('rsel', []);
  RSEL.clear(); DISCO = {}; ARTID = {}; store.set('artid', {}); OV = { tracks: {} };
  await reload(); go('settings', 'danger', false);
  toast('Toutes les musiques ont été supprimées');
}

/* Reglages refaits */
const SETTABS = [['look', 'Apparence', 'spark'], ['play', 'Lecture et son', 'vol'], ['lib', 'Bibliothèque', 'disc'], ['live', 'Streaming', 'mini'], ['save', 'Sauvegardes', 'dl'], ['danger', 'Suppression', 'close']];
const trow = (k, t, d) => `<label class="setrow"><div><strong>${t}</strong>${d ? `<small>${d}</small>` : ''}</div><input type="checkbox" class="sw" data-cfg="${k}"${CFG[k] ? ' checked' : ''}></label>`;
const lrow = (t, d, right, cls) => `<div class="setrow${cls ? ' ' + cls : ''}"><div><strong>${t}</strong>${d ? `<small>${d}</small>` : ''}</div><div class="setr">${right}</div></div>`;
const grow = (go2, t, d, right) => `<button class="setrow" data-go="${go2}"><div><strong>${t}</strong>${d ? `<small>${d}</small>` : ''}</div><div class="setr">${right} ›</div></button>`;
VIEWS.settings = (m, tab) => {
  tab = SETTABS.some(z => z[0] === tab) ? tab : 'look';
  const nFix = (L.all || []).filter(t => !t.ok && !t.trashed).length;
  const body = {
    look: `<h2>Apparence</h2>${grow('themes', 'Thèmes', '21 thèmes : classiques, colorés et glass', esc((THEMES[CFG.theme] || [''])[0]))}
      ${trow('dynColor', 'Couleurs selon la pochette', 'Les boutons prennent la couleur du morceau en cours')}
      ${trow('viz', 'Visualiseur audio', 'Barres animées sur l’écran En cours')}
      ${trow('mica', 'Fenêtre translucide', 'Effet Windows 11 : le bureau transparaît derrière l’appli')}`,
    play: `<h2>Lecture</h2>${trow('xfade', 'Fondu enchaîné', 'Les morceaux se mélangent à la fin')}
      ${lrow('Durée du fondu', '', `<input type="range" min="1" max="12" step="1" value="${CFG.xfadeDur}" data-range="xfadeDur"><i class="ro">${CFG.xfadeDur} s</i>`)}
      ${trow('xfadeNoAlbum', 'Pas de fondu à l’intérieur d’un album', '')}
      ${trow('gapless', 'Lecture sans blanc', 'Enchaîne sans silence entre les morceaux')}
      ${trow('shuffleNoInterludes', 'Sans intros ni interludes en aléatoire', '')}
      ${trow('autoplay', 'Lecture auto', 'Continue avec des sons proches quand la file est finie')}
      ${trow('skipLearn', 'Apprentissage des skips', 'Les sons souvent passés sortent moins en aléatoire')}
      <h2>Son</h2>${trow('norm', 'Volume harmonisé', 'Évite les écarts de volume entre morceaux')}
      ${grow('eq', 'Égaliseur', '10 bandes et préréglages', esc(EQN[CFG.eq] || 'Plat'))}`,
    lib: `<h2>Bibliothèque</h2>${lrow(`${L.tracks.length} titres`, `${L.albums.length} albums · ${L.artists.length} artistes`, '<button class="btn sm alt" id="reload">Recharger</button>')}
      ${grow('repair', 'Réparateur de bibliothèque', nFix ? nFix + ' à corriger' : 'Non trouvés, doublons, masqués, corbeille', '')}
      ${trow('hideDups', 'Masquer les doublons', '')}
      ${trow('showProg', 'Barre de progression des ajouts', 'S’affiche en haut à droite pendant un import')}
      ${lrow('Relancer le référencement', 'Retraite les sons sans pochette ni infos', '<button class="btn sm alt" id="reindex">Lancer</button>')}
      <h2>Logiciel de téléchargement</h2>${lrow(CFG.dlApp ? esc(dlName()) : 'Aucun programme choisi', 'Un bouton dans le menu de gauche pour l’ouvrir', `<button class="btn sm alt" id="dlPick">Choisir…</button>${CFG.dlApp ? '<button class="btn sm alt" id="dlClear">Retirer</button>' : ''}`)}
      <h2>Statistiques</h2>${lrow('Remettre les stats à zéro', 'Écoutes, historique, temps, succès', '<button class="btn sm alt danger" id="resetStats">Remettre à zéro</button>')}`,
    live: `<h2>Mode streamer</h2>${trow('streamer', 'Overlay OBS et commande !song', 'Publie le son en cours sur ton réseau')}
      ${lrow('Overlay OBS', 'Source navigateur, 600 × 160 · clic pour copier', '<code class="cp" id="ovUrl">…</code>', 'col')}
      ${lrow('Lien pour !song', 'Pour ton bot de chat · clic pour copier', '<code class="cp" id="songUrl">…</code>', 'col')}`,
    save: `<h2>Sauvegardes</h2>${trow('autoBackup', 'Sauvegarde automatique chaque jour', '')}
      ${lrow('Sauvegarder maintenant', 'Likes, playlists, stats, réglages, corrections', '<button class="btn sm" id="bkNow">Sauvegarder</button>')}
      <div id="bkList"></div><button class="btn alt danger" id="bkAll" hidden style="margin-top:8px">Supprimer toutes les sauvegardes</button>`,
    danger: `<h2>Suppression</h2>${lrow('Supprimer toutes les musiques enregistrées', 'Vide complètement la bibliothèque de l’appli : sons, pochettes, paroles, albums, likes, playlists. Irréversible.', '<button class="btn sm danger2" id="wipeAll">Tout supprimer</button>', 'danger')}`
  }[tab];
  m.innerHTML = head('Réglages', '') + `<div class="sett"><nav class="stabs">${SETTABS.map(([k, l, i]) => `<button class="stab${k === tab ? ' on' : ''}" data-stab="${k}">${ic(i)}<span>${l}</span></button>`).join('')}</nav><div class="spanel">${body}</div></div>`;
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('reload', () => reload().then(() => toast('Bibliothèque rechargée')));
  on('reindex', () => runIndexer());
  on('resetStats', resetStats);
  on('dlPick', async () => { const pth = await T.core.invoke('pick_exe').catch(() => null); if (pth) { CFG.dlApp = pth; saveCfg(); drawDl(); go('settings', 'lib', false); } });
  on('dlClear', () => { CFG.dlApp = ''; saveCfg(); drawDl(); go('settings', 'lib', false); });
  on('bkNow', async () => { await backupNow(false); drawBk2(); });
  on('wipeAll', wipeAll);
  if (tab === 'save') drawBk2();
  if (tab === 'live') T.core.invoke('local_ip').then(ip => { if ($('#ovUrl')) { $('#ovUrl').textContent = `http://${ip}:8787/`; $('#songUrl').textContent = `http://${ip}:8787/song`; } }).catch(() => { });
};

/* Lecteur allege : l'essentiel visible, le reste dans le menu ... */
function layoutPlayer() {
  const pop = $('#morePop'), right = $('.right');
  for (const id of ['bFx', 'bLyr', 'bQueue', 'bFocus', 'bSleep', 'bMini']) {
    const b = document.getElementById(id); if (!b) continue;
    if (id === 'bLyr' || id === 'bQueue') right.insertBefore(b, $('#bMore')); else pop.appendChild(b);
  }
  $('#bMore').hidden = false;
}
layoutPlayer();
/* ========== BLOC 26 : recherche des paroles manquantes ========== */
async function runLyrics() {
  if (indexing || await indexerRunning()) return toast('Une recherche est déjà en cours');
  const before = await readDone();
  try { await T.core.invoke('run_lyrics'); } catch (e) { return toast('Impossible de lancer la recherche : ' + e); }
  indexing = true; toast('Recherche des paroles manquantes en cours…');
  let n = 0;
  const iv = setInterval(async () => {
    n++;
    if ((await readDone()) !== before) { clearInterval(iv); indexing = false; await reload(); toast('Paroles mises à jour'); }
    else if (n > 2400) { clearInterval(iv); indexing = false; }
  }, 5000);
}
const _repBase26 = VIEWS.repair;
VIEWS.repair = (m, tab) => {
  _repBase26(m, tab);
  if ((tab || 'missing') === 'lyrics') {
    const b = m.querySelector('[data-act="research"]');
    if (b) { b.textContent = 'Chercher les paroles manquantes'; b.insertAdjacentHTML('afterend', '<span class="t2">Plusieurs écritures du titre et plusieurs sources sont essayées. Compte quelques minutes pour quelques centaines de sons.</span>'); }
  }
};
const _setBase26 = VIEWS.settings;
VIEWS.settings = (m, tab) => {
  _setBase26(m, tab);
  const r = m.querySelector('#reindex');
  if (r) { r.closest('.setrow').insertAdjacentHTML('afterend', lrow('Chercher les paroles manquantes', 'Réessaie avec d’autres écritures du titre et d’autres sources', '<button class="btn sm alt" id="lyrRun">Chercher</button>')); $('#lyrRun').onclick = runLyrics; }
};
/* ========== BLOC 27 : barre de titre, recherche, souris, artiste, volume, concentration ========== */
for (const [k, v] of Object.entries({ fFont: 'moderne', fSize: 1, fSec: false, fDate: true, artMiss: false })) if (!(k in CFG)) CFG[k] = v;

/* Barre de titre */
const APPWIN = (T && T.window && T.window.getCurrentWindow) ? T.window.getCurrentWindow() : null;
document.body.insertAdjacentHTML('afterbegin', `<header id="tb" data-tauri-drag-region>
  <div class="tbl" data-tauri-drag-region>${ic('note')}<span data-tauri-drag-region>Ma Musique</span></div>
  <div class="tbc" id="tbc"></div>
  <div class="tbr" data-tauri-drag-region>
    <button id="tbMin" title="Réduire"><svg viewBox="0 0 12 12"><path d="M1 6h10"/></svg></button>
    <button id="tbMax" title="Agrandir"><svg viewBox="0 0 12 12"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5"/></svg></button>
    <button id="tbX" class="x" title="Fermer"><svg viewBox="0 0 12 12"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9"/></svg></button>
  </div></header>`);
$('#tbMin').onclick = () => APPWIN && APPWIN.minimize();
$('#tbMax').onclick = () => APPWIN && APPWIN.toggleMaximize();
$('#tbX').onclick = () => APPWIN && APPWIN.close();

/* Barre de recherche refaite, placee dans la barre du haut */
(() => {
  const sb = $('.sbox'), gq = $('#gq'); if (!sb || !gq) return;
  $('#tbc').appendChild(sb);
  gq.type = 'text'; gq.placeholder = 'Rechercher un titre, un artiste, un album…'; gq.spellcheck = false; gq.autocomplete = 'off';
  sb.insertAdjacentHTML('beforeend', `<button class="sclear" id="gqClear" hidden title="Effacer">${ic('close')}</button>`);
  const upd = () => { $('#gqClear').hidden = !gq.value; };
  gq.addEventListener('input', upd); gq.addEventListener('keydown', () => setTimeout(upd, 0));
  $('#gqClear').onclick = () => { gq.value = ''; gq.dispatchEvent(new Event('input')); gq.focus(); };
})();

/* Navigation : boutons de la souris, Alt+fleches */
var FWD = [];
function go(name, arg, push = true) {
  if (push && view.name) { hist.push({ name: view.name, arg: view.arg, scroll: $('#main').scrollTop }); FWD.length = 0; }
  view = { name, arg, list: [] };
  const top = TOP[name] || name;
  $$('.nav').forEach(b => b.classList.toggle('on', b.dataset.view === top || (name === 'playlist' && b.dataset.pin === arg)));
  const m = $('#main'); VIEWS[name](m, arg); m.scrollTop = 0; markPlaying();
}
function back() {
  const h = hist.pop(); if (!h) return;
  FWD.push({ name: view.name, arg: view.arg, scroll: $('#main').scrollTop });
  go(h.name, h.arg, false); $('#main').scrollTop = h.scroll;
}
function goForward() {
  const f = FWD.pop(); if (!f) return;
  hist.push({ name: view.name, arg: view.arg, scroll: $('#main').scrollTop });
  go(f.name, f.arg, false); $('#main').scrollTop = f.scroll;
}
addEventListener('mousedown', e => { if (e.button === 3 || e.button === 4) e.preventDefault(); }, true);
addEventListener('mouseup', e => { if (e.button === 3) { e.preventDefault(); back(); } else if (e.button === 4) { e.preventDefault(); goForward(); } }, true);
addEventListener('keydown', e => { if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); back(); } else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); goForward(); } });

/* Nom d'artiste cliquable */
function artistLinks(t) {
  return t.artists.map(a => { const k = norm(a); return L.artistMap.has(k) ? `<a class="al" data-artist="${esc(k)}">${esc(a)}</a>` : esc(a); }).join(', ');
}

/* Page artiste : ce qu'il me manque */
var MISSX = null;
async function showMissing(x, box, filter) {
  filter = filter || 'all'; MISSX = x;
  box.innerHTML = '<p class="t2">Chargement de la discographie…</p>';
  try {
    let id = dzIdOf(x) || ARTID[x.key];
    if (!id) { const a = await findArtist(x.name); if (a) { id = String(a.id); ARTID[x.key] = id; store.set('artid', ARTID); } }
    if (!id) { box.innerHTML = '<p class="t2">Artiste introuvable sur Deezer.</p>'; return; }
    const d = await loadDisco(id, false, (i, n) => { if ($('#artMissBox') === box) box.innerHTML = `<p class="t2">Chargement de la discographie… ${i}/${n}</p>`; });
    if ($('#artMissBox') !== box || !$('#artMiss') || !$('#artMiss').checked) return;
    const s = discoCompute(d, true), rels = s.rels.filter(z => z.miss.length);
    const albs = rels.filter(z => z.r.type !== 'single'), sing = rels.filter(z => z.r.type === 'single');
    const shown = filter === 'albums' ? albs : filter === 'singles' ? sing : rels;
    box.innerHTML = `<div class="chips" style="margin:6px 0 10px">${[['all', `Tout (${rels.length})`], ['albums', `Albums et EP (${albs.length})`], ['singles', `Singles (${sing.length})`]].map(([k, l]) => `<button class="chip${filter === k ? ' on' : ''}" data-mf="${k}">${l}</button>`).join('')}<button class="chip" id="mfCopy">Copier la liste</button></div>`
      + (shown.length ? shown.map(z => `<details class="mrel"><summary><img src="${z.r.cover || ''}" alt="" loading="lazy"><span class="meta"><b>${esc(z.r.title)}</b><i>${TYPEN[z.r.type] || 'Album'}${z.r.year ? ' · ' + z.r.year : ''} · ${z.miss.length === z.r.tracks.length ? 'absent' : z.miss.length + ' manquant' + (z.miss.length > 1 ? 's' : '')}</i></span></summary><div class="mtr">${z.miss.map(t => `<div>✗ ${esc(t)}</div>`).join('')}</div></details>`).join('') : '<p class="t2">Rien ne te manque 👌</p>');
    $('#mfCopy').onclick = () => {
      const lines = [...new Set(shown.flatMap(z => z.miss.map(t => `${d.artist.name} - ${t}`)))];
      if (!lines.length) return toast('Rien à copier');
      navigator.clipboard.writeText(lines.join('\n')).then(() => toast(`${lines.length} titre${lines.length > 1 ? 's' : ''} copié${lines.length > 1 ? 's' : ''}`)).catch(() => toast('Copie impossible'));
    };
  } catch (e) { box.innerHTML = `<p class="t2">Impossible de charger la discographie (${esc(String(e.message || e))}).</p>`; }
}
const _artBase27 = VIEWS.artist;
VIEWS.artist = (m, key) => {
  _artBase27(m, key);
  const x = L.artistMap.get(key), hero = m.querySelector('.hero'); if (!x || !hero) return;
  hero.insertAdjacentHTML('afterend', `<label class="setrow miss"><div><strong>Afficher ce qu’il me manque</strong><small>Albums, EP et singles de ${esc(x.name)} que tu n’as pas encore</small></div><input type="checkbox" class="sw" id="artMiss"${CFG.artMiss ? ' checked' : ''}></label><div id="artMissBox"></div>`);
  const run = () => { const box = $('#artMissBox'); if (!box) return; if ($('#artMiss').checked) showMissing(x, box); else box.innerHTML = ''; };
  $('#artMiss').onchange = () => { CFG.artMiss = $('#artMiss').checked; saveCfg(); run(); };
  if (CFG.artMiss) run();
};
$('#main').addEventListener('click', e => {
  const f = e.target.closest('[data-mf]'); if (!f) return;
  e.stopImmediatePropagation(); if (MISSX) showMissing(MISSX, $('#artMissBox'), f.dataset.mf);
}, true);

/* Volume : fleches et molette */
document.body.insertAdjacentHTML('beforeend', `<div id="volHud" hidden><span id="vhI"></span><div class="vhb"><i id="vhF"></i></div><b id="vhP"></b></div>`);
var hudT = 0;
function setVolume(v) {
  v = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
  const el = $('#vol'); el.value = v; audio.volume = v; store.set('vol', v); fillRange(el); updMute();
  $('#vhI').innerHTML = ic(v === 0 ? 'mute' : 'vol'); $('#vhF').style.width = (v * 100) + '%'; $('#vhP').textContent = Math.round(v * 100) + ' %';
  const h = $('#volHud'); h.hidden = false; clearTimeout(hudT); hudT = setTimeout(() => { h.hidden = true; }, 1100);
}
const wheelVol = e => { e.preventDefault(); setVolume(vol() + (e.deltaY < 0 ? 0.05 : -0.05)); };
for (const sel of ['#vol', '#bMute', '#focus']) $(sel).addEventListener('wheel', wheelVol, { passive: false });
document.addEventListener('keydown', e => {
  if ((e.target.matches && e.target.matches('input,select,textarea')) || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === 'ArrowUp') { e.preventDefault(); setVolume(vol() + 0.05); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); setVolume(vol() - 0.05); }
  else if (e.key === 'ArrowRight' && audio.duration) { e.preventDefault(); audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); }
  else if (e.key === 'ArrowLeft' && audio.duration) { e.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime - 5); }
});

/* Mode concentration : polices, temps de lecture */
const FFONTS = {
  moderne: ['Moderne', '"Segoe UI Variable Display","Segoe UI",sans-serif', 300],
  industrielle: ['Industrielle', 'Bahnschrift,"Segoe UI",sans-serif', 300],
  mono: ['Mono', '"Cascadia Mono",Consolas,monospace', 300],
  classique: ['Classique', 'Georgia,"Times New Roman",serif', 400],
  elegante: ['Élégante', '"Palatino Linotype",Palatino,serif', 400],
  epaisse: ['Épaisse', '"Arial Black","Segoe UI Black",sans-serif', 900],
  manuscrite: ['Manuscrite', '"Segoe Script","Segoe Print",cursive', 400],
  retro: ['Rétro', '"Courier New",monospace', 700]
};
function applyFocus() {
  const f = FFONTS[CFG.fFont] || FFONTS.moderne, el = $('#focus');
  el.style.setProperty('--ff', f[1]); el.style.setProperty('--fw', f[2]); el.style.setProperty('--fs', CFG.fSize);
  $('#fDate').style.display = CFG.fDate ? '' : 'none';
  fClock();
}
function fClock() {
  const d = new Date();
  $('#fClock').textContent = d.toLocaleTimeString('fr-FR', CFG.fSec ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
  $('#fDate').textContent = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
(() => {
  const fb = $('#focus .fbar'); if (!fb) return;
  const row = document.createElement('div'); row.className = 'frow';
  fb.parentNode.insertBefore(row, fb);
  row.innerHTML = '<span id="fCur">0:00</span>'; row.appendChild(fb); row.insertAdjacentHTML('beforeend', '<span id="fDur">0:00</span>');
  fb.addEventListener('click', e => { const r = fb.getBoundingClientRect(); if (audio.duration) audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * audio.duration; });
})();
function updFT() { $('#fCur').textContent = fmt(audio.currentTime); $('#fDur').textContent = fmt(audio.duration); }
['timeupdate', 'loadedmetadata', 'seeked'].forEach(ev => audio.addEventListener(ev, () => { if (!$('#focus').hidden) updFT(); }));
$('#focus').insertAdjacentHTML('beforeend', `<button class="icon fset" id="fSetBtn" title="Personnaliser l’affichage"><b>Aa</b></button><div id="fPop" hidden></div>`);
function drawFPop() {
  $('#fPop').innerHTML = `<div class="mt">Police</div><div class="chips">${Object.entries(FFONTS).map(([k, v]) => `<button class="chip${CFG.fFont === k ? ' on' : ''}" data-ff="${k}" style="font-family:${v[1]};font-weight:${v[2] > 500 ? 700 : 400}">${v[0]}</button>`).join('')}</div>
    <div class="mt">Taille de l’heure</div><div class="chips">${[['Petite', 0.7], ['Normale', 1], ['Grande', 1.3], ['Géante', 1.6]].map(([l, v]) => `<button class="chip${CFG.fSize === v ? ' on' : ''}" data-fs="${v}">${l}</button>`).join('')}</div>
    <div class="mt">Affichage</div><div class="chips"><button class="chip${CFG.fSec ? ' on' : ''}" data-ft="fSec">Secondes</button><button class="chip${CFG.fDate ? ' on' : ''}" data-ft="fDate">Date</button></div>`;
}
$('#fPop').onclick = e => {
  const a = e.target.closest('[data-ff],[data-fs],[data-ft]'); if (!a) return;
  if (a.dataset.ff) CFG.fFont = a.dataset.ff;
  if (a.dataset.fs) CFG.fSize = +a.dataset.fs;
  if (a.dataset.ft) CFG[a.dataset.ft] = !CFG[a.dataset.ft];
  saveCfg(); applyFocus(); drawFPop();
};
$('#fSetBtn').onclick = e => { e.stopPropagation(); const p = $('#fPop'); p.hidden = !p.hidden; if (!p.hidden) drawFPop(); };
$('#focus').addEventListener('click', e => { if (!e.target.closest('#fPop,#fSetBtn')) $('#fPop').hidden = true; });
function toggleFocus(on) {
  const f = $('#focus'); f.hidden = !on;
  clearInterval(clockIv); $('#fPop').hidden = true;
  if (on) { fUpd(); applyFocus(); clockIv = setInterval(fClock, 1000); updFT(); toggleLyrics(false); toggleQueue(false); }
}
applyFocus();
/* ========== BLOC 28 : cloud, selection multiple, import rapide ========== */
for (const [k, v] of Object.entries({ cloudDelete: true, dlDir: '', dlMode: 'move' })) if (!(k in CFG)) CFG[k] = v;
Object.assign(ICON, { cloud: 'M19.35 10.04A7.49 7.49 0 0012 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 000 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z' });

/* --- Cloud : etat, lancement, progression --- */
var CLOUDST = null, ixKind = '';
async function cloudStatusLoad() { try { const r = await fetch(src(LIB + 'cloud-status.json'), { cache: 'no-store' }); CLOUDST = r.ok ? await r.json() : null; } catch { CLOUDST = null; } }
cloudStatusLoad();
async function runCloud(mode, silent) {
  if (indexing) { if (!silent) toast('Une autre opération est en cours, réessaie dans un moment'); return; }
  try { await T.core.invoke('run_cloud', { mode }); if (!silent) toast(mode === 'replace' ? 'Remplacement du cloud lancé…' : 'Envoi vers le cloud lancé…'); }
  catch (e) { if (!silent) toast('Impossible de lancer : ' + e); }
}
const cloudStateText = () => {
  const s = CLOUDST; if (!s || !s.at) return 'Aucune synchronisation enregistrée pour l’instant';
  const when = new Date(s.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return s.ok ? `Dernière synchronisation : ${when} · ${s.sons} sons sur le cloud` : `Dernière synchronisation : ${when} · ${s.message || 'incomplète'}`;
};
async function ixPoll() {
  let pr = null;
  try { const r = await fetch(src(LIB + 'progress.json'), { cache: 'no-store' }); if (r.ok) pr = await r.json(); } catch { }
  const running = !!(pr && !pr.done && Date.now() - pr.at < 120000);
  $('#ixBar').hidden = !(running && CFG.showProg);
  if (running) {
    ixKind = pr.kind || '';
    $('#ixTxt').textContent = ixKind === 'cloud' ? `Cloud · ${pr.cur || ''} : ${pr.i} / ${pr.n}` : `${ixKind === 'paroles' ? 'Recherche des paroles' : 'Ajout en cours'} : ${pr.i} / ${pr.n} sons · ${pr.cur || ''}`;
    $('#ixFill').style.width = (pr.n ? pr.i / pr.n * 100 : 0) + '%';
    if (ixKind !== 'cloud' && Date.now() - ixLastReload > 30000) { ixLastReload = Date.now(); ixRefresh(); }
  } else if (ixWas) {
    if (ixKind === 'cloud') { await cloudStatusLoad(); toast(CLOUDST && CLOUDST.ok ? 'Cloud à jour 👌' : 'Synchronisation terminée avec des manques : voir Réglages > Cloud'); }
    else { await ixRefresh(); toast('Ajout terminé : bibliothèque à jour'); }
    const st = $('#cloudStateTxt'); if (st) st.textContent = cloudStateText();
  }
  ixWas = running;
  const cloudRun = running && ixKind === 'cloud', box = $('#cloudPg');
  if (box) {
    box.hidden = !cloudRun;
    if (cloudRun) { $('#cloudPgTxt').textContent = `${pr.cur || ''} : ${pr.i} / ${pr.n}`; $('#cloudPgFill').style.width = (pr.n ? pr.i / pr.n * 100 : 0) + '%'; }
    $$('#cloudSync,#cloudReplace').forEach(b => { b.disabled = cloudRun; });
  }
  const ab = $('#addMusic'); if (ab) ab.classList.toggle('busy', running || indexing);
}

/* --- Onglet Cloud des reglages + import rapide --- */
if (!SETTABS.some(z => z[0] === 'cloud')) SETTABS.splice(SETTABS.length - 1, 0, ['cloud', 'Cloud', 'cloud']);
const dirName = () => CFG.dlDir ? CFG.dlDir.replace(/[\\/]+$/, '').split(/[\\/]/).pop() : '';
const cloudPanel = () => `<h2>Cloud (pour l’iPhone)</h2>
  ${lrow('État du cloud', '<span id="cloudStateTxt"></span>', '')}
  ${trow('cloudDelete', 'Supprimer aussi du cloud quand je supprime un son', 'Automatique, quelques secondes après chaque suppression sur le PC')}
  ${lrow('Envoyer les nouveaux sons', 'Convertit et envoie seulement ce qui n’est pas encore sur le cloud, et retire du cloud ce que tu as supprimé.', '<button class="btn sm" id="cloudSync">Envoyer</button>')}
  <div id="cloudPg" class="setrow col" hidden><div class="t2" id="cloudPgTxt"></div><div class="pg" style="width:100%"><i id="cloudPgFill"></i></div></div>
  ${lrow('Tout remplacer', 'Supprime tout le cloud puis renvoie tout. Long : à n’utiliser qu’en cas de problème.', '<button class="btn sm danger2" id="cloudReplace">Tout remplacer</button>')}
  <p class="t2" style="padding:6px 4px">L’envoi tourne en arrière-plan, même si tu fermes l’appli. La progression s’affiche ici et en haut à droite.</p>`;
function bindCloud() {
  const st = $('#cloudStateTxt'); if (st) st.textContent = cloudStateText();
  $('#cloudSync').onclick = () => runCloud('sync');
  $('#cloudReplace').onclick = async () => { if (await ask('Supprimer tout le contenu du cloud puis tout renvoyer ? Ça peut prendre plus d’une heure. Tes fichiers du PC ne sont pas touchés.', null, true)) runCloud('replace'); };
  cloudStatusLoad().then(() => { const s2 = $('#cloudStateTxt'); if (s2) s2.textContent = cloudStateText(); });
  ixPoll();
}
const _setBase28 = VIEWS.settings;
VIEWS.settings = (m, tab) => {
  _setBase28(m, tab);
  const pn = m.querySelector('.spanel'); if (!pn) return;
  if (tab === 'cloud') { pn.innerHTML = cloudPanel(); bindCloud(); return; }
  if (tab === 'lib') {
    const h = [...pn.querySelectorAll('h2')].find(x => x.textContent.trim() === 'Statistiques'); if (!h) return;
    h.insertAdjacentHTML('beforebegin', `<h2>Import rapide</h2>${lrow(CFG.dlDir ? esc(dirName()) : 'Aucun dossier choisi', 'Le dossier où ton logiciel enregistre les sons. Un bouton « Importer » apparaît dans le menu de gauche.', `<button class="btn sm alt" id="dlDirPick">Choisir…</button>${CFG.dlDir ? '<button class="btn sm alt" id="dlDirClear">Retirer</button>' : ''}`)}${lrow('Après l’import', 'Déplacer vide le dossier, Copier le laisse intact', `<div class="chips"><button class="chip${CFG.dlMode === 'move' ? ' on' : ''}" data-dm="move">Déplacer</button><button class="chip${CFG.dlMode === 'copy' ? ' on' : ''}" data-dm="copy">Copier</button></div>`)}`);
    $('#dlDirPick').onclick = async () => { const d = await T.core.invoke('pick_dir').catch(() => null); if (d) { CFG.dlDir = d; saveCfg(); drawImp(); go('settings', 'lib', false); } };
    const c = $('#dlDirClear'); if (c) c.onclick = () => { CFG.dlDir = ''; saveCfg(); drawImp(); go('settings', 'lib', false); };
  }
};
$('#main').addEventListener('click', e => { const d = e.target.closest('[data-dm]'); if (!d) return; e.stopImmediatePropagation(); CFG.dlMode = d.dataset.dm; saveCfg(); go('settings', 'lib', false); }, true);
function drawImp() {
  let b = $('#impBtn');
  if (!CFG.dlDir) { if (b) b.remove(); return; }
  if (!b) { $('#addMusic').insertAdjacentHTML('afterend', `<button id="impBtn" class="addbtn alt2"></button>`); b = $('#impBtn'); b.onclick = importHabitual; }
  b.innerHTML = `${ic('dl')}<span>Importer « ${esc(dirName())} »</span>`;
}
async function importHabitual() {
  if (!CFG.dlDir) return;
  toast(`Import de « ${dirName()} » en cours…`);
  let r = ''; try { r = await T.core.invoke('import_folder3', { mode: CFG.dlMode, dir: CFG.dlDir }); } catch (e) { return toast('Erreur : ' + e); }
  const [k, a, b, c] = r.split('|');
  if (k === 'VIDE') return toast('Aucun son dans ce dossier');
  if (k === 'VERS' || k === 'DEJA') return toast('Dossier invalide : choisis un dossier hors de la bibliothèque');
  if (k !== 'OK') return;
  const n = +a, sk = +c || 0;
  if (!n) return toast(sk ? `Aucun nouveau son (${sk} déjà présents)` : 'Aucun son à importer');
  ask(`${n} son${n > 1 ? 's' : ''} ${CFG.dlMode === 'copy' ? 'copié' : 'déplacé'}${n > 1 ? 's' : ''} depuis « ${b} ». Pochettes, albums et paroles arrivent automatiquement. Ensuite, Réglages > Cloud > Envoyer.`, null, true);
  try { store.set('mstamp2', await T.core.invoke('music_stamp_all')); } catch { }
  runIndexer();
}
drawImp();

/* --- Suppression sur le PC => suppression sur le cloud --- */
var cdT = 0;
try {
  const _inv = T.core.invoke.bind(T.core);
  T.core.invoke = (cmd, args) => {
    const p = _inv(cmd, args);
    if (cmd === 'delete_tracks' || cmd === 'empty_trash2') p.then(() => { clearTimeout(cdT); cdT = setTimeout(() => { if (CFG.cloudDelete) runCloud('delete', true); }, 7000); }).catch(() => { });
    return p;
  };
} catch { }

/* --- Selection multiple --- */
const SEL = new Set(); var selAnchor = null;
document.body.insertAdjacentHTML('beforeend', `<div id="selBar" hidden><span id="selN"></span><button class="btn sm" data-sa="play">Lire</button><button class="btn sm alt" data-sa="next">Lire ensuite</button><button class="btn sm alt" data-sa="queue">Ajouter à la file</button><button class="btn sm alt" data-sa="pl">Playlist…</button><button class="btn sm alt" data-sa="like">Liker</button><button class="btn sm alt danger" data-sa="del">Supprimer</button><button class="btn sm alt" data-sa="all">Tout</button><button class="btn sm alt" data-sa="clear" title="Désélectionner (Échap)">✕</button></div>`);
function selTracks() {
  const order = [...new Set($$('.row[data-id]').map(r => r.dataset.id))];
  const ids = [...order.filter(id => SEL.has(id)), ...[...SEL].filter(id => !order.includes(id))];
  return ids.map(id => L.byId.get(id)).filter(Boolean);
}
function updSelBar() {
  const bar = $('#selBar'); if (!bar) return;
  bar.hidden = SEL.size === 0;
  $('#selN').textContent = SEL.size + (SEL.size > 1 ? ' sélectionnés' : ' sélectionné');
}
function markSel() {
  $$('.row[data-id]').forEach(r => { const on = SEL.has(r.dataset.id); r.classList.toggle('sel', on); const c = r.querySelector('.rsel'); if (c) c.classList.toggle('on', on); });
  document.body.classList.toggle('selmode', SEL.size > 0);
  updSelBar();
}
function markPlaying() {
  const cur = P.queue[P.i];
  $$('.row.playing').forEach(r => r.classList.remove('playing'));
  if (cur) $$(`.row[data-id="${cur.id}"]`).forEach(r => r.classList.add('playing'));
  markSel();
}
function toggleSel(id) { SEL.has(id) ? SEL.delete(id) : SEL.add(id); selAnchor = id; markSel(); }
function rangeSel(id) {
  const ids = $$('.row[data-id]').map(r => r.dataset.id), a = ids.indexOf(selAnchor), b = ids.indexOf(id);
  if (a < 0 || b < 0) return toggleSel(id);
  const [s, e] = a < b ? [a, b] : [b, a]; for (let i = s; i <= e; i++) SEL.add(ids[i]); markSel();
}
$('#main').addEventListener('click', e => {
  const row = e.target.closest('.row[data-id]'); if (!row) return;
  const box = e.target.closest('[data-sel]'), skip = e.target.closest('[data-like],[data-more],.al,a,button');
  if (box) { e.stopImmediatePropagation(); if (e.shiftKey && selAnchor) rangeSel(row.dataset.id); else toggleSel(row.dataset.id); return; }
  if (skip) return;
  if (e.shiftKey && selAnchor) { e.stopImmediatePropagation(); rangeSel(row.dataset.id); return; }
  if (e.ctrlKey || e.metaKey || SEL.size > 0) { e.stopImmediatePropagation(); toggleSel(row.dataset.id); }
}, true);
$('#selBar').onclick = async e => {
  const b = e.target.closest('[data-sa]'); if (!b) return;
  const a = b.dataset.sa, list = selTracks();
  if (a === 'clear') { SEL.clear(); return markSel(); }
  if (a === 'all') { $$('.row[data-id]').forEach(r => SEL.add(r.dataset.id)); return markSel(); }
  if (!list.length) return;
  const done = () => { SEL.clear(); markSel(); };
  if (a === 'play') { playList(list, 0); return done(); }
  if (a === 'next') {
    if (P.i < 0 || !P.queue.length) playList(list, 0); else { P.queue.splice(P.i + 1, 0, ...list); P.added += list.length; drawQueue(); toast(`${list.length} titres lus ensuite`); }
    return done();
  }
  if (a === 'queue') {
    if (P.i < 0 || !P.queue.length) playList(list, 0); else { P.queue.splice(P.i + 1 + P.added, 0, ...list); P.added += list.length; drawQueue(); toast(`${list.length} titres ajoutés à la file`); }
    return done();
  }
  if (a === 'like') {
    const all = list.every(t => likes.has(t.id)); list.forEach(t => all ? likes.delete(t.id) : likes.add(t.id)); saveLikes();
    $$('[data-like]').forEach(btn => { const on = likes.has(btn.dataset.like); btn.classList.toggle('on', on); btn.innerHTML = ic(on ? 'heart' : 'heartO'); });
    updLike(); toast(all ? 'Retirés des titres likés' : 'Ajoutés aux titres likés'); return done();
  }
  if (a === 'del') { await deleteTracks(list); SEL.clear(); return markSel(); }
  if (a === 'pl') {
    const mn = $('#menu'), r = b.getBoundingClientRect();
    mn.innerHTML = `<div class="mt">Ajouter ${list.length} titre${list.length > 1 ? 's' : ''} à…</div><button data-pm="new">+ Nouvelle playlist…</button>${PL.filter(p => !p.smart).map(p => `<button data-pm="${p.id}">${esc(p.name)}</button>`).join('')}`;
    mn.style.left = Math.max(8, Math.min(r.left, innerWidth - 260)) + 'px'; mn.style.top = '8px'; mn.hidden = false;
    const mr = mn.getBoundingClientRect(); mn.style.top = Math.max(8, r.top - mr.height - 8) + 'px';
    mn.onclick = async ev => {
      const x = ev.target.closest('[data-pm]'); if (!x) return; mn.hidden = true;
      const ids = list.map(t => t.id);
      if (x.dataset.pm === 'new') { const n = await ask('Nom de la playlist'); if (!n) return; PL.push({ id: uid(), name: n, tracks: ids, pinned: false, created: Date.now() }); savePL(); toast(`Ajoutés à « ${n} »`); }
      else { const pl = PL.find(q => q.id === x.dataset.pm); if (!pl) return; pl.tracks = [...new Set([...pl.tracks, ...ids])]; savePL(); toast(`Ajoutés à « ${pl.name} »`); }
      done();
    };
  }
};
document.addEventListener('keydown', e => {
  const inField = e.target.matches && e.target.matches('input,textarea,select');
  if (e.ctrlKey && e.key.toLowerCase() === 'a' && !inField && $$('.row[data-id]').length) { e.preventDefault(); $$('.row[data-id]').forEach(r => SEL.add(r.dataset.id)); markSel(); }
  else if (e.key === 'Escape' && SEL.size) { SEL.clear(); markSel(); }
});
markSel();
/* ========== BLOC 29 : artiste et album cliquables dans le lecteur ========== */
function fillLinks(el) {
  const t = P.queue[P.i]; if (!t) return;
  el._obs.disconnect();
  el.innerHTML = artistLinks(t);
  el._obs.observe(el, { childList: true, characterData: true, subtree: true });
}
for (const sel of ['#npArtist', '#nfArtist']) {
  const el = $(sel); if (!el) continue;
  el._obs = new MutationObserver(() => fillLinks(el));
  el._obs.observe(el, { childList: true, characterData: true, subtree: true });
}
function leaveOverlays() { toggleLyrics(false); toggleQueue(false); if (!$('#focus').hidden) toggleFocus(false); }
document.addEventListener('click', e => {
  const a = e.target.closest('#npArtist a.al, #nfArtist a.al');
  if (a) { e.stopPropagation(); e.preventDefault(); leaveOverlays(); go('artist', a.dataset.artist); return; }
  if (e.target.closest('#npTitle, #nfTitle')) {
    const t = P.queue[P.i];
    if (t && t.albumKey && L.albumMap.has(t.albumKey)) { e.stopPropagation(); leaveOverlays(); go('album', t.albumKey); }
  }
}, true);
$('#main').addEventListener('click', e => {
  const alb = e.target.closest('.row .alb'); if (!alb) return;
  const row = alb.closest('.row'), t = row && L.byId.get(row.dataset.id);
  if (t && t.albumKey && L.albumMap.has(t.albumKey) && view.name !== 'album') { e.stopImmediatePropagation(); go('album', t.albumKey); }
}, true);
(() => { const t = P.queue[P.i]; if (t) { for (const sel of ['#npArtist', '#nfArtist']) { const el = $(sel); if (el && el._obs) fillLinks(el); } } })();
/* ========== BLOC 30 : epingles, glisser-deposer, menu du lecteur ========== */

/* --- Epingles : artistes et albums, avec les playlists --- */
var PINS = store.get('pins', []);
const isPinned = (t, k) => Array.isArray(PINS) && PINS.some(p => p.t === t && p.k === k);
function togglePin(t, k) {
  PINS = isPinned(t, k) ? PINS.filter(p => !(p.t === t && p.k === k)) : [...PINS, { t, k }];
  store.set('pins', PINS); drawPinned();
}
function drawPinned() {
  const el = $('#pinned'); if (!el) return;
  const items = [];
  for (const p of PL.filter(q => q.pinned)) items.push(`<button class="nav pin" data-pin="${p.id}">${ic('pin')}<span>${esc(p.name)}</span></button>`);
  const pins = Array.isArray(PINS) ? PINS : [];
  for (const q of pins) {
    if (q.t === 'artist') {
      const x = L.artistMap.get(q.k);
      if (x) items.push(`<button class="nav pin" data-pinart="${esc(q.k)}"><span class="pav">${x.photo ? `<img src="${x.photo}" alt="" onerror="this.remove()">` : ''}<b>${esc(((x.name || '?')[0] || '?').toUpperCase())}</b></span><span>${esc(x.name)}</span></button>`);
    } else if (q.t === 'album') {
      const a = L.albumMap.get(q.k);
      if (a) items.push(`<button class="nav pin" data-pinalb="${esc(q.k)}"><span class="pav sq">${a.coverUrl ? `<img src="${a.coverUrl}" alt="" onerror="this.remove()">` : ''}</span><span>${esc(a.title)}</span></button>`);
    }
  }
  el.innerHTML = items.length ? `<div class="sec">Mes favoris</div>${items.join('')}` : '';
}
$('#pinned').onclick = e => {
  const b = e.target.closest('[data-pin],[data-pinart],[data-pinalb]'); if (!b) return;
  hist = [];
  if (b.dataset.pin) go('playlist', b.dataset.pin, false);
  else if (b.dataset.pinart) go('artist', b.dataset.pinart, false);
  else go('album', b.dataset.pinalb, false);
};
$('#pinned').addEventListener('contextmenu', e => {
  const b = e.target.closest('[data-pin],[data-pinart],[data-pinalb]'); if (!b) return;
  e.preventDefault();
  const mn = $('#menu'); mn.innerHTML = '<button data-up="1">Désépingler</button>';
  mn.style.left = e.clientX + 'px'; mn.style.top = e.clientY + 'px'; mn.hidden = false;
  const r = mn.getBoundingClientRect();
  mn.style.top = Math.max(8, Math.min(e.clientY, innerHeight - r.height - 8)) + 'px';
  mn.onclick = () => {
    mn.hidden = true;
    if (b.dataset.pin) { const pl = PL.find(q => q.id === b.dataset.pin); if (pl) { pl.pinned = false; savePL(); } }
    else if (b.dataset.pinart) togglePin('artist', b.dataset.pinart);
    else togglePin('album', b.dataset.pinalb);
  };
});
function go(name, arg, push = true) {
  if (push && view.name) { hist.push({ name: view.name, arg: view.arg, scroll: $('#main').scrollTop }); FWD.length = 0; }
  view = { name, arg, list: [] };
  const top = TOP[name] || name;
  drawPinned();
  const hit = b => (name === 'playlist' && b.dataset.pin === arg) || (name === 'artist' && b.dataset.pinart === arg) || (name === 'album' && b.dataset.pinalb === arg);
  const anyPin = $$('.nav.pin').some(hit);
  $$('.nav').forEach(b => b.classList.toggle('on', b.classList.contains('pin') ? hit(b) : (!anyPin && b.dataset.view === top)));
  const m = $('#main'); VIEWS[name](m, arg); m.scrollTop = 0; markPlaying();
}
const _artBase30 = VIEWS.artist;
VIEWS.artist = (m, key) => {
  _artBase30(m, key);
  const tl = m.querySelector('.hero .tools'); if (!tl || !L.artistMap.has(key)) return;
  const label = () => `${ic('pin')} ${isPinned('artist', key) ? 'Désépingler' : 'Épingler'}`;
  tl.insertAdjacentHTML('beforeend', `<button class="btn alt" id="pinArt">${label()}</button>`);
  $('#pinArt').onclick = () => { togglePin('artist', key); $('#pinArt').innerHTML = label(); toast(isPinned('artist', key) ? 'Artiste épinglé dans le menu' : 'Artiste désépinglé'); };
};
const _albBase30 = VIEWS.album;
VIEWS.album = (m, key) => {
  _albBase30(m, key);
  const tl = m.querySelector('.hero .tools'); if (!tl || !L.albumMap.has(key)) return;
  const label = () => `${ic('pin')} ${isPinned('album', key) ? 'Désépingler' : 'Épingler'}`;
  tl.insertAdjacentHTML('beforeend', `<button class="btn alt" id="pinAlb">${label()}</button>`);
  $('#pinAlb').onclick = () => { togglePin('album', key); $('#pinAlb').innerHTML = label(); toast(isPinned('album', key) ? 'Album épinglé dans le menu' : 'Album désépinglé'); };
};
/* "Epingler" aussi dans le clic droit sur un son */
const _openMenu30 = openMenu;
openMenu = function (t, x, y) {
  _openMenu30(t, x, y);
  const mn = $('#menu'); if (!t || mn.hidden) return;
  const al = t.albumKey && L.albumMap.has(t.albumKey) ? t.albumKey : null, ak = norm(t.artist), hasA = L.artistMap.has(ak);
  if (!hasA && !al) return;
  mn.insertAdjacentHTML('beforeend', `<hr>${hasA ? `<button data-m2="pinart">${isPinned('artist', ak) ? 'Désépingler' : 'Épingler'} l’artiste</button>` : ''}${al ? `<button data-m2="pinalb">${isPinned('album', al) ? 'Désépingler' : 'Épingler'} l’album</button>` : ''}`);
  const prev = mn.onclick;
  mn.onclick = ev => {
    const b = ev.target.closest('[data-m2]'); if (!b) return prev && prev(ev);
    mn.hidden = true;
    if (b.dataset.m2 === 'pinart') { togglePin('artist', ak); toast(isPinned('artist', ak) ? 'Artiste épinglé' : 'Artiste désépinglé'); }
    else { togglePin('album', al); toast(isPinned('album', al) ? 'Album épinglé' : 'Album désépinglé'); }
  };
  const r = mn.getBoundingClientRect(); mn.style.top = Math.max(8, Math.min(parseFloat(mn.style.top) || 8, innerHeight - r.height - 8)) + 'px';
};
drawPinned();

/* --- Clic droit sur le lecteur --- */
function leaveOverlays() { toggleLyrics(false); toggleQueue(false); if (!$('#focus').hidden) toggleFocus(false); }
function openPlayerMenu(x, y) {
  const t = P.queue[P.i]; if (!t) return;
  const mn = $('#menu'), arts = t.artists.filter(a => L.artistMap.has(norm(a)));
  const al = t.albumKey && L.albumMap.has(t.albumKey) ? t.albumKey : null;
  mn.innerHTML = `<div class="mt">${esc(t.title)}</div>
    <button data-pm2="like">${likes.has(t.id) ? 'Retirer des titres likés' : 'Ajouter aux titres likés'}</button><hr>
    <div class="mt">Ajouter à une playlist</div><button data-pm2="newpl">+ Nouvelle playlist…</button>${PL.filter(p => !p.smart).map(p => `<button data-pm2="pl" data-plid="${p.id}">${p.tracks.includes(t.id) ? '✓ ' : ''}${esc(p.name)}</button>`).join('')}
    ${al || arts.length ? '<hr>' : ''}${al ? '<button data-pm2="album">Aller à l’album</button>' : ''}${arts.map(a => `<button data-pm2="artist" data-k="${esc(norm(a))}">Aller à l’artiste : ${esc(a)}</button>`).join('')}
    ${al || arts.length ? '<hr>' : ''}${arts.length ? `<button data-pm2="pinart" data-k="${esc(norm(arts[0]))}">${isPinned('artist', norm(arts[0])) ? 'Désépingler' : 'Épingler'} l’artiste</button>` : ''}${al ? `<button data-pm2="pinalb">${isPinned('album', al) ? 'Désépingler' : 'Épingler'} l’album</button>` : ''}`;
  mn.style.left = x + 'px'; mn.style.top = y + 'px'; mn.hidden = false;
  const r = mn.getBoundingClientRect();
  mn.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  mn.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  mn.onclick = async ev => {
    const b = ev.target.closest('[data-pm2]'); if (!b) return; mn.hidden = true;
    switch (b.dataset.pm2) {
      case 'like': toggleLike(t.id); break;
      case 'newpl': { const n = await ask('Nom de la playlist'); if (n) { PL.push({ id: uid(), name: n, tracks: [t.id], pinned: false, created: Date.now() }); savePL(); toast(`Ajouté à « ${n} »`); } break; }
      case 'pl': { const pl = PL.find(q => q.id === b.dataset.plid); if (pl) { if (!pl.tracks.includes(t.id)) pl.tracks.push(t.id); savePL(); toast(`Ajouté à « ${pl.name} »`); } break; }
      case 'album': leaveOverlays(); go('album', al); break;
      case 'artist': leaveOverlays(); go('artist', b.dataset.k); break;
      case 'pinart': togglePin('artist', b.dataset.k); toast(isPinned('artist', b.dataset.k) ? 'Artiste épinglé' : 'Artiste désépinglé'); break;
      case 'pinalb': togglePin('album', al); toast(isPinned('album', al) ? 'Album épinglé' : 'Album désépinglé'); break;
    }
  };
}
for (const sel of ['#player', '#nf']) { const el = $(sel); if (el) el.addEventListener('contextmenu', e => { e.preventDefault(); openPlayerMenu(e.clientX, e.clientY); }); }
document.addEventListener('contextmenu', e => { if (!(e.target.closest && e.target.closest('input,textarea'))) e.preventDefault(); });

/* --- File d'attente : deplacement a la souris (le glisser-deposer natif est remplace) --- */
(() => {
  const qb = $('#qBody'); let drag = null;
  qb.addEventListener('dragstart', e => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  qb.addEventListener('pointerdown', e => {
    const g = e.target.closest('.grip'); if (!g || e.button !== 0) return;
    const row = g.closest('.qrow'); if (!row) return;
    e.preventDefault();
    drag = { from: +row.dataset.qi, to: +row.dataset.qi, row };
    row.classList.add('dragging'); try { qb.setPointerCapture(e.pointerId); } catch { }
  });
  qb.addEventListener('pointermove', e => {
    if (!drag) return;
    const el = document.elementFromPoint(e.clientX, e.clientY), r = el && el.closest('.qrow:not(.cur)');
    $$('.qrow.over').forEach(x => x.classList.remove('over'));
    if (r && qb.contains(r)) { r.classList.add('over'); drag.to = +r.dataset.qi; }
  });
  const end = e => {
    if (!drag) return;
    const d = drag; drag = null;
    d.row.classList.remove('dragging'); $$('.qrow.over').forEach(x => x.classList.remove('over'));
    if (e.type === 'pointerup' && d.to !== d.from && d.to > P.i) { const [t] = P.queue.splice(d.from, 1); P.queue.splice(d.to, 0, t); drawQueue(); }
  };
  qb.addEventListener('pointerup', end); qb.addEventListener('pointercancel', end);
})();

/* --- Glisser-deposer de fichiers et de dossiers --- */
document.body.insertAdjacentHTML('beforeend', `<div id="dropZone" hidden><div class="dz">Dépose tes sons ou ton dossier ici<small>Fichiers audio ou dossier entier : pochettes, albums et paroles se font tout seuls</small></div></div>`);
async function importDropped(paths) {
  if (!paths || !paths.length) return;
  const mode = await chooseMode(); if (!mode) return;
  toast('Import en cours…');
  let r = ''; try { r = await T.core.invoke('import_paths', { mode, paths }); } catch (e) { return toast('Erreur : ' + e); }
  const [, a, , c, d] = r.split('|'), n = +a, sk = +c || 0, other = +d || 0;
  if (!n) return ask(sk ? `Aucun nouveau son : ${sk} déjà dans ta bibliothèque.` : other ? `Aucun son reconnu (${other} fichier(s) d’un autre type).` : 'Rien à importer.', null, true);
  toast(`${n} son${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''} : pochettes, albums et paroles en cours…`);
  try { store.set('mstamp2', await T.core.invoke('music_stamp_all')); } catch { }
  runIndexer();
}
(() => {
  const show = on => { $('#dropZone').hidden = !on; };
  const h = ev => {
    const p = (ev && ev.payload) || {}, t = p.type || '';
    if (t === 'enter' || t === 'over') show(true);
    else if (t === 'leave') show(false);
    else if (t === 'drop') { show(false); importDropped(p.paths); }
  };
  try { if (T.webview && T.webview.getCurrentWebview) { T.webview.getCurrentWebview().onDragDropEvent(h).catch(() => { }); return; } } catch { }
  try {
    T.event.listen('tauri://drag-enter', () => show(true)); T.event.listen('tauri://drag-over', () => show(true));
    T.event.listen('tauri://drag-leave', () => show(false));
    T.event.listen('tauri://drag-drop', e => { show(false); importDropped((e.payload || {}).paths); });
  } catch { }
})();
/* ========== BLOC 31 : mode economie en arriere-plan ========== */
if (!('eco' in CFG)) CFG.eco = true;
const _rafNative = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = cb => document.body.classList.contains('eco') ? setTimeout(() => cb(performance.now()), 250) : _rafNative(cb);
function updEco() { document.body.classList.toggle('eco', !!CFG.eco && (document.hidden || !document.hasFocus())); }
addEventListener('blur', updEco); addEventListener('focus', updEco); document.addEventListener('visibilitychange', updEco);
updEco();
const _setBase31 = VIEWS.settings;
VIEWS.settings = (m, tab) => {
  _setBase31(m, tab);
  const mica = m.querySelector('[data-cfg="mica"]'); if (!mica) return;
  mica.closest('.setrow').insertAdjacentHTML('afterend', trow('eco', 'Mode économie en arrière-plan', 'Coupe animations et flous quand l’appli n’est pas au premier plan : moins de charge pendant tes jeux'));
};
$('#main').addEventListener('change', e => { if (e.target.dataset.cfg === 'eco') updEco(); });
/* ========== BLOC 32 : corbeille fiable, menu range, n° de piste ========== */
async function indexerRunning() {
  try { const r = await fetch(src(LIB + 'progress.json'), { cache: 'no-store' }); if (r.ok) { const pr = await r.json(); return !pr.done && pr.kind !== 'cloud' && Date.now() - pr.at < 120000; } } catch { }
  return false;
}
async function runIndexer() {
  if (await indexerRunning()) return toast('Une mise à jour est déjà en cours : la barre en haut à droite montre où elle en est');
  if (indexing) return toast('Une recherche est déjà en cours');
  const before = await readDone();
  try { await T.core.invoke('run_indexer'); } catch (e) { return toast('Impossible de lancer la recherche : ' + e); }
  indexing = true; toast('Mise à jour de la bibliothèque en cours…');
  let n = 0;
  const iv = setInterval(async () => {
    n++;
    if ((await readDone()) !== before) { clearInterval(iv); indexing = false; await reload(); toast('Bibliothèque mise à jour'); }
    else if (n > 360) { clearInterval(iv); indexing = false; }
  }, 5000);
}

/* Retire de la bibliotheque les sons dont le fichier a disparu, sans relancer de referencement */
async function pruneNow(quiet) {
  let n = 0; try { n = await T.core.invoke('prune_library'); } catch { }
  if (n || !quiet) await loadLibrary();
  let ch = false;
  for (const [id, o] of Object.entries(OV.tracks || {})) {
    if (o.trashed && !L.byId.has(id)) { delete o.trashed; delete o.deleted; ch = true; if (!Object.keys(o).length) delete OV.tracks[id]; }
  }
  if (ch) await saveOV();
  if (n || ch || !quiet) go(view.name, view.arg, false);
  return n;
}
async function deleteTracks(list, noAsk) {
  list = list.filter(Boolean); if (!list.length) return;
  if (!noAsk) {
    const msg = list.length === 1 ? `Supprimer « ${list[0].title} » ?` : `Supprimer ces ${list.length} morceaux ?`;
    if (!await ask(msg + ' Les fichiers partent dans la corbeille Windows et disparaissent de l’appli, de tes likes et playlists, puis du cloud quelques secondes après.', null, true)) return;
  }
  const ids = new Set(list.map(t => t.id)), cur = P.queue[P.i];
  if (cur && ids.has(cur.id)) {
    const nx = P.queue.slice(P.i + 1).find(t => !ids.has(t.id));
    audio.pause(); audio.removeAttribute('src'); audio.load();
    P.queue = P.queue.filter(t => !ids.has(t.id)); P.base = P.base.filter(t => !ids.has(t.id)); P.i = -1;
    if (nx) playAt(P.queue.indexOf(nx));
  } else if (cur) { P.queue = P.queue.filter(t => !ids.has(t.id)); P.base = P.base.filter(t => !ids.has(t.id)); P.i = P.queue.indexOf(cur); }
  await new Promise(r => setTimeout(r, 300));
  let n = 0;
  for (let i = 0; i < list.length; i += 200) {
    try { n += await T.core.invoke('delete_tracks', { files: list.slice(i, i + 200).map(t => t.file) }); } catch (e) { toast('Erreur : ' + e); }
  }
  for (const id of ids) { likes.delete(id); const o = OV.tracks[id] = OV.tracks[id] || {}; o.trashed = true; o.deleted = true; }
  saveLikes(); PL.forEach(p => { if (!p.smart) p.tracks = p.tracks.filter(id => !ids.has(id)); }); savePL();
  OV.deleted = [...new Set([...(OV.deleted || []), ...ids])];
  await saveOV(); await pruneNow();
  toast(`${n} morceau${n > 1 ? 'x' : ''} supprimé${n > 1 ? 's' : ''}`);
}
async function emptyTrashNew() {
  const items = L.all.filter(x => x.trashed);
  if (!items.length) return toast('La corbeille est vide');
  if (!await ask(`Déplacer ${items.length} fichier(s) dans le dossier « supprimes » ? Rien n’est effacé définitivement, et ces sons seront aussi retirés du cloud.`, null, true)) return;
  let n = 0;
  try { n = await T.core.invoke('empty_trash2', { files: items.map(x => x.file) }); } catch (e) { return toast('Erreur : ' + e); }
  const pruned = await pruneNow();
  toast(`${n} fichier(s) déplacé(s) dans « supprimes », ${pruned} entrée(s) retirée(s) de la bibliothèque`);
}
const _repBase32 = VIEWS.repair;
VIEWS.repair = (m, tab) => {
  _repBase32(m, tab);
  const b = m.querySelector('[data-act="empty"]'); if (b) { b.removeAttribute('data-act'); b.onclick = emptyTrashNew; }
};

/* Modifier les infos : avec le n° de piste */
function editTrack(t) {
  if (!t) return;
  const md = $('#modal');
  md.innerHTML = `<div class="box form"><div class="t1">Modifier les infos</div><div class="file">${esc(t.file)}</div>
    <label>Titre<input name="title" value="${esc(t.title)}"></label>
    <label>Artiste(s), séparés par des virgules<input name="artists" value="${esc(t.artists.join(', '))}"></label>
    <label>Album<input name="album" value="${esc(t.album || '')}"></label>
    <div class="two"><label>Année<input name="year" value="${t.year || ''}" inputmode="numeric"></label><label>N° de piste<input name="track" value="${t.track || ''}" inputmode="numeric"></label></div>
    <label>Genre<input name="genre" value="${esc(t.genre || '')}"></label>
    <label class="ck"><input type="checkbox" name="research"${t.ok ? '' : ' checked'}> Rechercher à nouveau la pochette et les paroles</label>
    <div class="tools"><button class="btn alt" data-a="0">Annuler</button><button class="btn" data-a="1">Enregistrer</button></div></div>`;
  md.hidden = false; md.onkeydown = null;
  md.querySelector('[name="title"]').focus();
  md.onclick = async e => {
    const b = e.target.closest('[data-a]');
    if (!b) { if (e.target === md) md.hidden = true; return; }
    if (b.dataset.a === '0') { md.hidden = true; return; }
    const f = n => md.querySelector(`[name="${n}"]`);
    const o = OV.tracks[t.id] = OV.tracks[t.id] || {};
    o.title = f('title').value.trim() || t.title;
    const ar = f('artists').value.split(',').map(s => s.trim()).filter(Boolean); if (ar.length) o.artists = ar;
    const alb = f('album').value.trim(); if (alb) o.album = alb;
    const y = parseInt(f('year').value, 10); if (y) o.year = y;
    const tn = parseInt(f('track').value, 10); if (tn) o.track = tn;
    const g = f('genre').value.trim(); if (g) o.genre = g;
    const re = f('research').checked; if (re) o.research = true;
    md.hidden = true;
    if (await saveOV()) { await reload(); if (re) runIndexer(); else toast('Infos enregistrées'); }
  };
}

/* Menu de gauche range */
(() => {
  const side = $('#side'), nav = n => side.querySelector(`.nav[data-view="${n}"]`);
  for (const n of ['mixes', 'collection']) { const b = nav(n); if (b) b.remove(); }
  $$('.sec', side).forEach(s => { if (s.textContent.trim() === 'Pour toi') s.remove(); });
  const stats = nav('stats'), lk = nav('likes'); if (stats && lk) lk.after(stats);
  const st = nav('settings'), sc = document.createElement('div'); sc.id = 'sideScroll';
  [...side.children].forEach(c => { if (c !== st) sc.appendChild(c); });
  side.appendChild(sc);
  if (st) { const dv = document.createElement('div'); dv.className = 'sdiv'; side.appendChild(dv); side.appendChild(st); }
})();
TOP.mixes = 'playlists'; TOP.mix = 'playlists'; TOP.collection = 'settings';
const _plsBase32 = VIEWS.playlists;
VIEWS.playlists = (m, a) => {
  _plsBase32(m, a);
  const tl = m.querySelector('.head .tools'); if (!tl) return;
  tl.insertAdjacentHTML('beforeend', `<button class="btn alt" id="goMix">${ic('shuffle')} Mix</button>`);
  $('#goMix').onclick = () => go('mixes');
};
const _setBase32 = VIEWS.settings;
VIEWS.settings = (m, tab) => {
  _setBase32(m, tab);
  const rep = m.querySelector('[data-go="repair"]');
  if (rep) rep.insertAdjacentHTML('afterend', grow('collection', 'Ma collection', 'Ce qu’il te manque chez tes artistes, listes à télécharger', ''));
};
setTimeout(() => pruneNow(true), 4000);
/* ========== BLOC 33 : synchro PC <-> iPhone par le cloud ========== */
(() => {
  const API = 'https://mamusique.henry-frfg.workers.dev', PHONE = !!window.__MM_PHONE;
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
  const getKey = () => localStorage.getItem('mm-key') || '';
  let DEV = lsGet('dev', null);
  if (!DEV) { DEV = (PHONE ? 'ph' : 'pc') + Math.random().toString(36).slice(2, 8); lsSet('dev', DEV); }
  const mod = lsGet('syncmod', {}), ser = {}, STATS = ['plays', 'hist', 'secs', 'dsecs', 'skips', 'ach'];
  let applying = false, busy = false, timer = 0, nextAt = 0, lastSync = 0, info = '';
  let lastAct = lsGet('lastAct', 0), lastCued = lsGet('lastCued', 0), lastNow = 0;
  const normPL = a => (a || []).map(p => p.smart ? { ...p, tracks: [] } : p);
  const cur = { likes: () => [...likes], playlists: () => normPL(PL), pins: () => PINS, follows: () => FOLLOWS };
  for (const k of Object.keys(cur)) ser[k] = JSON.stringify(cur[k]());

  const plan = ms => { const at = Date.now() + ms; if (timer && nextAt <= at) return; clearTimeout(timer); nextAt = at; timer = setTimeout(() => { timer = 0; sync(); }, ms); };
  const _set = store.set;
  store.set = (k, v) => {
    _set(k, v);
    if (applying) return;
    if (k in cur) { const s = JSON.stringify(k === 'playlists' ? normPL(v) : v); if (s !== ser[k]) { ser[k] = s; mod[k] = Date.now(); lsSet('syncmod', mod); plan(4000); } }
    else if (STATS.includes(k)) plan(60000);
  };

  const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function getJ(n) {
    const r = await fetch(`${API}/c/${n}?k=${encodeURIComponent(getKey())}&t=${Date.now()}`, { cache: 'no-store' });
    if (r.status === 404) return null;
    if (r.status === 401) { if (!PHONE) { localStorage.removeItem('mm-key'); lsSet('syncAsked', false); } throw new Error('mot de passe incorrect'); }
    if (!r.ok) throw new Error('cloud ' + r.status);
    return r.json();
  }
  async function putJ(n, obj) {
    const body = JSON.stringify(obj);
    const r = await fetch(`${API}/c/${n}?k=${encodeURIComponent(getKey())}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Amz-Content-Sha256': await sha(body) }, body });
    if (r.status === 401) throw new Error('mot de passe incorrect');
    if (!r.ok) throw new Error('cloud ' + r.status);
  }
  async function ensureKey(manual) {
    const k = getKey(); if (k) return k;
    if (PHONE) return '';
    if (!manual && lsGet('syncAsked', false)) return '';
    lsSet('syncAsked', true);
    const v = await ask('Mot de passe du cloud (le même que sur l’iPhone), pour synchroniser likes, playlists, favoris, stats et lecture en cours.', '');
    if (v) { localStorage.setItem('mm-key', v.trim()); return v.trim(); }
    return '';
  }

  /* stats : fusion sans perte */
  const canon = o => JSON.stringify(Object.keys(o || {}).sort().map(k => [k, o[k]]));
  const hk = h => h.id + '|' + h.at;
  const statSig = s => { s = s || {}; const h = s.hist || []; return [canon(s.plays), canon(s.secs), canon(s.dsecs), canon(s.skips), JSON.stringify([...(s.ach || [])].sort()), h.length, h[0] ? hk(h[0]) : '', h.length ? hk(h[h.length - 1]) : ''].join('#'); };
  const statPayload = () => ({ plays, secs, dsecs, skips, ach: [...ach].sort(), hist: HIST.slice(0, 5000) });
  const saveStats = () => { lsSet('plays', plays); lsSet('secs', secs); lsSet('dsecs', dsecs); lsSet('skips', skips); lsSet('hist', HIST.slice(0, 20000)); lsSet('ach', [...ach]); };
  const wipeStats = () => { for (const o of [plays, secs, dsecs, skips]) for (const k of Object.keys(o)) delete o[k]; HIST = []; ach.clear(); saveStats(); };
  function mergeStats(rs) {
    rs = rs || {};
    for (const [name, obj] of [['plays', plays], ['secs', secs], ['dsecs', dsecs], ['skips', skips]])
      for (const [k, v] of Object.entries(rs[name] || {})) if ((obj[k] || 0) < v) obj[k] = v;
    for (const a of rs.ach || []) ach.add(a);
    const seen = new Set(HIST.map(hk)), add = (rs.hist || []).filter(h => !seen.has(hk(h)));
    if (add.length) HIST = [...HIST, ...add].sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1)).slice(0, 20000);
    saveStats();
  }
  function applyState(k, v) {
    if (k === 'likes') { likes.clear(); (v || []).forEach(x => likes.add(x)); lsSet('likes', [...likes]); updLike(); }
    else if (k === 'playlists') { PL = v || []; refreshSmart(); lsSet('playlists', PL); }
    else if (k === 'pins') { PINS = v || []; lsSet('pins', PINS); }
    else if (k === 'follows') { FOLLOWS = v || []; lsSet('follows', FOLLOWS); }
    ser[k] = JSON.stringify(cur[k]());
  }
  function refreshUI() {
    try {
      drawPinned(); updLike();
      const typing = document.activeElement && document.activeElement.matches('input,textarea');
      if (view && view.name && !typing && !document.querySelector('#modal:not([hidden])')) { const s = $('#main').scrollTop; go(view.name, view.arg, false); $('#main').scrollTop = s; }
    } catch { }
  }

  async function sync(manual) {
    if (busy) return;
    if (!manual && Date.now() - lastSync < 25000) return;
    busy = true;
    try {
      const key = await ensureKey(manual); if (!key) return;
      lastSync = Date.now();
      const remote = (await getJ('mmsync')) || {}, rd = remote.d || {}, rm = remote.mod || {};
      let push = false, changed = false;
      applying = true;
      for (const k of Object.keys(cur)) {
        const has = rd[k] !== undefined, lm = mod[k] || 0, rt = rm[k] || 0;
        if (!has) { if (cur[k]().length) { if (!lm) mod[k] = Date.now(); push = true; } }
        else if (rt > lm) { applyState(k, rd[k]); mod[k] = rt; changed = true; }
        else if (lm > rt) push = true;
      }
      lsSet('syncmod', mod);
      let le = lsGet('statsEpoch', 0); const re = rd.statsEpoch || 0;
      if (re > le) { wipeStats(); le = re; lsSet('statsEpoch', le); }
      if (re >= le) mergeStats(rd.stats);
      const mine = statPayload();
      if (re < le || statSig(mine) !== statSig(rd.stats)) push = true;
      applying = false;
      if (push) await putJ('mmsync', { v: 1, at: Date.now(), dev: DEV, mod, d: { likes: cur.likes(), playlists: cur.playlists(), pins: cur.pins(), follows: cur.follows(), stats: mine, statsEpoch: le } });
      info = 'Dernière synchro à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      if (changed) refreshUI();
    } catch (e) { info = 'Erreur de synchro : ' + (e && e.message ? e.message : e); if (manual) toast(info); }
    finally { applying = false; busy = false; }
  }

  /* lecture en cours */
  const nowObj = () => { const t = P.queue[P.i]; return t ? { id: t.id, pos: audio.currentTime || 0, playing: !audio.paused, at: Date.now(), dev: DEV, list: P.queue.slice(P.i, P.i + 150).map(x => x.id) } : null; };
  async function pushNow(force) {
    if (!getKey()) return; const n = nowObj(); if (!n) return;
    if (!force && Date.now() - lastNow < 15000) return;
    lastNow = Date.now();
    try { await putJ('mmnow', n); } catch { }
  }
  function cue(n) {
    const q = (n.list || [n.id]).map(id => L.byId.get(id)).filter(Boolean), t = L.byId.get(n.id);
    if (!t || !q.length) return;
    lastCued = n.at; lsSet('lastCued', lastCued);
    const pos = (n.pos || 0) + (n.playing && Date.now() - n.at < 40000 ? (Date.now() - n.at) / 1000 : 0);
    P.queue = q; P.base = q.slice(); P.i = Math.max(0, q.indexOf(t)); P.added = 0; P.albumMode = false; P.counted = false;
    audio.src = src(MUS + t.file);
    audio.addEventListener('loadedmetadata', () => { audio.currentTime = Math.min(pos, Math.max(0, (audio.duration || 1e9) - 1)); }, { once: true });
    showNow(t); loadLyrics(t); markPlaying(); drawQueue();
    store.set('last', { id: t.id, list: q.map(x => x.id) }); store.set('lastPos', pos);
    toast('Reprise de « ' + t.title + ' » à ' + fmt(pos));
  }
  async function pullNow() {
    if (!PHONE || !getKey()) return;
    try {
      const n = await getJ('mmnow');
      if (!n || !n.id || n.dev === DEV || !audio.paused || n.at <= lastAct || n.at <= lastCued) return;
      cue(n);
    } catch { }
  }
  ['play', 'pause', 'seeked'].forEach(ev => audio.addEventListener(ev, () => {
    if (ev === 'seeked' && audio.paused) return;
    if (ev !== 'seeked') { lastAct = Date.now(); lsSet('lastAct', lastAct); }
    pushNow(true);
  }));
  setInterval(() => { if (!audio.paused) pushNow(false); }, 20000);

  const ready = () => new Promise(r => { const t = setInterval(() => { if (L.tracks && L.tracks.length) { clearInterval(t); r(); } }, 500); });
  ready().then(async () => {
    await pullNow();
    setTimeout(() => sync(), PHONE ? 500 : 15000);
    setInterval(() => sync(), 180000);
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && L.tracks && L.tracks.length) { pullNow(); sync(); } });

  /* remise a zero des stats : propagee aux deux appareils */
  const _rs = window.resetStats;
  if (typeof _rs === 'function') window.resetStats = async function () { const n = HIST.length; await _rs(); if (n && !HIST.length) { lsSet('statsEpoch', Date.now()); plan(2000); } };

  window.mmSync = sync; window.mmPull = pullNow; window.mmSyncInfo = () => info;
  const _s = VIEWS.settings;
  VIEWS.settings = (m, tab) => {
    _s(m, tab);
    if (tab !== 'cloud') return;
    const pn = m.querySelector('.spanel'); if (!pn) return;
    pn.insertAdjacentHTML('beforeend', `<h2>Synchro avec l’iPhone</h2>${lrow('Likes, playlists, favoris, stats, lecture en cours', '<span id="syncInfo">' + esc(info) + '</span>', '<button class="btn sm" id="syncNow">Synchroniser</button><button class="btn sm alt" id="syncKey">Mot de passe…</button>')}`);
    $('#syncNow').onclick = async () => { await sync(true); $('#syncInfo').textContent = info; };
    $('#syncKey').onclick = async () => { const v = await ask('Mot de passe du cloud', getKey()); if (v) { localStorage.setItem('mm-key', v.trim()); toast('Mot de passe enregistré'); } };
  };
})();
/* ========== BLOC 34 : envoi cloud automatique, suivi du cloud sur iPhone ========== */
(() => {
  const API = 'https://mamusique.henry-frfg.workers.dev', PHONE = !!window.__MM_PHONE;
  if (!('cloudAuto' in CFG)) CFG.cloudAuto = true;
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };

  if (!PHONE) {
    let lastTry = lsGet('cloudTryCount', -1), lastRun = 0;
    const autoCloud = async () => {
      if (!CFG.cloudAuto || indexing || !document.hasFocus() || Date.now() - lastRun < 600000) return;
      if (!L.all || !L.all.length) return;
      let pr = null;
      try { const r = await fetch(src(LIB + 'progress.json'), { cache: 'no-store' }); if (r.ok) pr = await r.json(); } catch { }
      if (pr && !pr.done && Date.now() - pr.at < 120000) return;
      await cloudStatusLoad();
      const active = L.all.filter(t => !t.hidden && !t.trashed && !t.dup).length;
      const onCloud = CLOUDST && CLOUDST.at ? CLOUDST.sons : 0;
      if (active > onCloud && active !== lastTry) {
        lastTry = active; lsSet('cloudTryCount', active); lastRun = Date.now();
        toast('Envoi automatique des nouveaux sons vers le cloud…');
        runCloud('sync', true);
      }
    };
    setTimeout(autoCloud, 60000); setInterval(autoCloud, 120000);
    addEventListener('focus', () => setTimeout(autoCloud, 5000));
    const _s = VIEWS.settings;
    VIEWS.settings = (m, tab) => {
      _s(m, tab);
      if (tab !== 'cloud') return;
      const st = m.querySelector('#cloudStateTxt');
      if (st) st.closest('.setrow').insertAdjacentHTML('afterend', trow('cloudAuto', 'Envoi automatique des nouveaux sons', 'Part tout seul quand l’appli est au premier plan, pour ne pas ralentir tes jeux'));
    };
  } else {
    let sig = '';
    const key = () => localStorage.getItem('mm-key') || '';
    const libCheck = async () => {
      if (document.visibilityState !== 'visible' || !key()) return;
      try {
        const r = await fetch(`${API}/library.json?k=${encodeURIComponent(key())}`, { method: 'HEAD', cache: 'no-store' });
        if (!r.ok) return;
        const s = (r.headers.get('ETag') || '') + '|' + (r.headers.get('Content-Length') || '');
        if (!sig) { sig = s; return; }
        if (s === sig) return;
        sig = s;
        const typing = document.activeElement && document.activeElement.matches('input,textarea');
        await loadLibrary();
        if (!typing && view && view.name) { const sc = $('#main').scrollTop; go(view.name, view.arg, false); $('#main').scrollTop = sc; }
        toast('Bibliothèque mise à jour');
      } catch { }
    };
    setTimeout(libCheck, 3000); setInterval(libCheck, 300000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') libCheck(); });
    setInterval(() => { if (document.visibilityState === 'visible' && audio.paused && window.mmPull) window.mmPull(); }, 90000);
  }
})();
/* ========== BLOC 35 : une ecoute ne compte qu'apres 30 s reellement ecoutees ========== */
(() => {
  const LISTEN = { id: null, sec: 0, ok: false, last: null };
  const need = () => Math.min(30, Math.max(5, (audio.duration || 60) * 0.9));
  const _count = countPlay;
  countPlay = t => { if (LISTEN.id === t.id && LISTEN.ok) _count(t); };
  trackTime = () => { };
  let dirty = 0;
  const bump = dt => {
    const now = new Date(), mk = ym(now), dk = ymd(now);
    secs[mk] = (secs[mk] || 0) + dt; dsecs[dk] = (dsecs[dk] || 0) + dt; dirty += dt;
    if (dirty > 15) {
      dirty = 0; store.set('secs', secs);
      const ks = Object.keys(dsecs).sort(); while (ks.length > 420) delete dsecs[ks.shift()];
      store.set('dsecs', dsecs);
      if (achInit) checkAch(); else { achInit = true; checkAch(true); }
    }
  };
  audio.addEventListener('loadstart', () => { LISTEN.id = null; LISTEN.sec = 0; LISTEN.ok = false; LISTEN.last = null; });
  audio.addEventListener('timeupdate', () => {
    const t = P.queue[P.i]; if (!t) return;
    const c = audio.currentTime;
    if (LISTEN.id !== t.id) { LISTEN.id = t.id; LISTEN.sec = 0; LISTEN.ok = false; LISTEN.last = c; return; }
    const dt = (c - LISTEN.last) / (audio.playbackRate || 1); LISTEN.last = c;
    if (audio.paused || dt <= 0 || dt > 2) return;
    LISTEN.sec += dt;
    if (!LISTEN.ok) { if (LISTEN.sec >= need()) { LISTEN.ok = true; bump(LISTEN.sec); } }
    else bump(dt);
  });
})();
/* ========== BLOC 36 : Wrapped (stories + cartes a partager) ========== */
(() => {
  const PAL = [265, 330, 20, 150, 200, 45, 290];
  const FF = '-apple-system, "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';
  document.head.insertAdjacentHTML('beforeend', `<style id="wrapCss">
#wrap{position:fixed;inset:0;z-index:90;background:#000;color:#fff;overflow:hidden;-webkit-user-select:none;user-select:none;touch-action:none;font-family:${FF}}
#wrap[hidden]{display:none!important}
#wrap.open{animation:wOpen .45s cubic-bezier(.16,1,.3,1)}
#wrap.closing{animation:wClose .28s cubic-bezier(.5,0,.9,.4) forwards}
@keyframes wOpen{from{opacity:0;transform:scale(.94)}}
@keyframes wClose{to{opacity:0;transform:scale(.94) translateY(30px)}}
.wbars{position:absolute;top:calc(env(safe-area-inset-top) + 12px);left:14px;right:62px;display:flex;gap:5px;z-index:3}
.wb{flex:1;height:3.5px;border-radius:3px;background:rgba(255,255,255,.28);overflow:hidden}
.wb i{display:block;height:100%;width:0;background:#fff;border-radius:3px}
.wb.done i{width:100%}
.wb.on i{animation:wfill var(--d,7s) linear forwards}
#wrap.hold .wb.on i{animation-play-state:paused}
@keyframes wfill{to{width:100%}}
.wclose{position:absolute;top:calc(env(safe-area-inset-top) + 2px);right:8px;width:42px;height:42px;border-radius:50%;z-index:4;color:#fff;font-size:20px;background:rgba(255,255,255,.16);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.wstage{position:absolute;inset:0}
.ws{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:calc(env(safe-area-inset-top) + 70px) 26px calc(env(safe-area-inset-bottom) + 96px);text-align:center;background:linear-gradient(180deg,var(--c1),var(--c2));animation:wIn .5s cubic-bezier(.2,.85,.25,1)}
@keyframes wIn{from{opacity:0;transform:scale(1.05)}}
.ws>*{animation:wUp .7s cubic-bezier(.2,.85,.25,1) backwards}
.ws>*:nth-child(1){animation-delay:.05s}.ws>*:nth-child(2){animation-delay:.15s}.ws>*:nth-child(3){animation-delay:.28s}.ws>*:nth-child(4){animation-delay:.4s}.ws>*:nth-child(5){animation-delay:.5s}.ws>*:nth-child(6){animation-delay:.6s}
@keyframes wUp{from{opacity:0;transform:translateY(26px)}}
.wk{font-weight:800;letter-spacing:.14em;font-size:13px;opacity:.85;text-transform:uppercase}
.wimg{width:min(58vw,290px);aspect-ratio:1;object-fit:cover;border-radius:20px;box-shadow:0 24px 60px rgba(0,0,0,.5)}
.wimg.round{border-radius:50%}
.wini{display:grid;place-items:center;font-size:90px;font-weight:800;background:rgba(255,255,255,.18)}
.wbig{font-weight:800;font-size:clamp(34px,10vw,62px);line-height:1.05;letter-spacing:-.03em;max-width:100%;overflow-wrap:anywhere}
.wbig.num{font-size:clamp(70px,24vw,150px)}
.wsub{opacity:.88;font-size:17px;line-height:1.4;max-width:420px}
.wlst{list-style:none;padding:0;margin:6px 0 0;width:min(100%,420px);display:flex;flex-direction:column;gap:9px;text-align:left}
.wlst li{display:flex;align-items:center;gap:12px;animation:wUp .6s cubic-bezier(.2,.85,.25,1) backwards;animation-delay:calc(.45s + var(--k) * .08s)}
.wlst b{width:22px;font-size:19px;opacity:.85;text-align:center}
.wlst img{width:44px;height:44px;border-radius:8px;object-fit:cover}
.wlt{flex:1;min-width:0;display:flex;flex-direction:column}
.wlt i{font-style:normal;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wlt small{opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wlst em{font-style:normal;opacity:.85;font-size:13px;white-space:nowrap}
.wshare{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 26px);transform:translateX(-50%);z-index:4;padding:14px 26px;border-radius:999px;font-weight:700;font-size:16px;color:#000;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.35);transition:transform .15s}
.wshare:active{transform:translateX(-50%) scale(.95)}
.wbanner{display:block;width:100%;margin:6px 0 16px;padding:18px 20px;border-radius:20px;text-align:left;color:#fff;background:linear-gradient(135deg,#7c3aed,#ec4899 60%,#f59e0b);box-shadow:0 12px 32px rgba(124,58,237,.35);transition:transform .15s}
.wbanner:active{transform:scale(.97)}
.wbanner b{display:block;font-size:22px;letter-spacing:-.02em}
.wbanner span{opacity:.92;font-size:14px}
</style>`);

  const W = { slides: [], i: 0, down: 0, x: 0, y: 0 };
  const loadImg = u => new Promise(r => { if (!u) return r(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = u; });
  const coverFit = (x, im, dx, dy, w, h) => { const k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, dx, dy, w, h); };

  /* ---- donnees ---- */
  function wrapData(per) {
    const d = new Date(), y = d.getFullYear(), mo = d.getMonth();
    const RG = { month: [new Date(y, mo, 1), new Date(y, mo + 1, 1), 'Ce mois-ci'], prev: [new Date(y, mo - 1, 1), new Date(y, mo, 1), 'Le mois dernier'], year: [new Date(y, 0, 1), new Date(y + 1, 0, 1), 'Wrapped ' + y], lastyear: [new Date(y - 1, 0, 1), new Date(y, 0, 1), 'Wrapped ' + (y - 1)], all: [new Date(0), new Date(8.64e15), 'Depuis le début'] };
    const R = RG[per] || RG.month, from = +R[0], to = +R[1];
    const H = HIST.filter(h => h.at >= from && h.at < to && L.byId.has(h.id));
    const sec0 = Object.entries(secs).filter(([k]) => { const [yy, mm] = k.split('-').map(Number), t = +new Date(yy, mm - 1, 1); return t >= from && t < to; }).reduce((s, [, v]) => s + v, 0);
    const listen = sec0 || H.reduce((s, h) => s + (L.byId.get(h.id).duration || 0), 0);
    const ct = new Map(), ca = new Map(), cal = new Map(), cg = new Map(), days = new Map(), sl = [0, 0, 0, 0];
    for (const h of H) {
      const t = L.byId.get(h.id), ak = norm(t.artist);
      ct.set(t.id, (ct.get(t.id) || 0) + 1); ca.set(ak, (ca.get(ak) || 0) + 1);
      if (t.albumKey) cal.set(t.albumKey, (cal.get(t.albumKey) || 0) + 1);
      if (t.genre) cg.set(t.genre, (cg.get(t.genre) || 0) + 1);
      sl[SLOTS.indexOf(slotOf(new Date(h.at).getHours()))]++;
      const dk = ymd(new Date(h.at)); days.set(dk, (days.get(dk) || 0) + 1);
    }
    const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
    const tt = top(ct, 5).map(([id, v]) => [L.byId.get(id), v]);
    const ta = top(ca, 5).map(([k, v]) => [L.artistMap.get(k), v]).filter(z => z[0]);
    const tal = top(cal, 6).map(([k, v]) => [L.albumMap.get(k), v]).filter(z => z[0] && !z[0].virtual)[0];
    const tg = top(cg, 1)[0], bs = sl.indexOf(Math.max(...sl)), bd = top(days, 1)[0];
    const slides = [];
    if (!H.length) return { slides, label: R[2] };
    const cov0 = tt[0] && tt[0][0].coverUrl;
    slides.push({ k: 'Ton récap', bigText: R[2], sub: 'Ta musique, en histoires', bg: (ta[0] && ta[0][0].photo) || cov0, dur: 5 });
    const hrs = listen / 3600, tc = hrs >= 1 ? { to: Math.round(hrs), unit: 'h' } : { to: Math.max(1, Math.round(listen / 60)), unit: 'min' };
    slides.push({ k: 'Temps d’écoute', count: tc, bigText: tc.to + ' ' + tc.unit, sub: `${H.length} écoute${H.length > 1 ? 's' : ''} · ${ct.size} titre${ct.size > 1 ? 's' : ''} différent${ct.size > 1 ? 's' : ''} · ${ca.size} artiste${ca.size > 1 ? 's' : ''}`, bg: cov0, dur: 7 });
    if (ta[0]) { const [x, v] = ta[0]; slides.push({ k: 'Ton artiste n°1', bigText: x.name, sub: `${v} écoute${v > 1 ? 's' : ''}`, img: x.photo || '', round: true, initial: (x.name || '?')[0].toUpperCase(), bg: x.photo || (x.tracks[0] && x.tracks[0].coverUrl), list: ta.slice(1).map(([a, n], i) => ({ rank: i + 2, t: a.name, s: '', n: n + ' écoutes', img: a.photo || '' })), dur: 8 }); }
    if (tt[0]) { const [t, v] = tt[0]; slides.push({ k: 'Ton son n°1', bigText: t.title, sub: `${t.artists.join(', ')} · ${v} écoute${v > 1 ? 's' : ''}`, img: t.coverUrl, bg: t.coverUrl, list: tt.slice(1).map(([z, n], i) => ({ rank: i + 2, t: z.title, s: z.artists.join(', '), n: n + '×', img: z.coverUrl })), dur: 8 }); }
    if (tal) { const [a, v] = tal; slides.push({ k: 'Ton album n°1', bigText: a.title, sub: `${a.artist} · ${v} écoute${v > 1 ? 's' : ''}`, img: a.coverUrl, bg: a.coverUrl, dur: 7 }); }
    const extra = [`Tu écoutes surtout ${SLOTS[bs][3]}`, bd ? `Ton jour record : ${new Date(bd[0]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} (${bd[1]} écoutes)` : ''].filter(Boolean).join(' · ');
    slides.push({ k: 'Ton style', bigText: tg ? tg[0] : SLOTS[bs][3].replace(/^l’/, ''), sub: tg ? `${Math.round(tg[1] / H.length * 100)} % de tes écoutes` : '', extra, bg: cov0, dur: 7 });
    slides.push({ k: 'Ton top 5', bigText: 'Tes titres', list: tt.map(([z, n], i) => ({ rank: i + 1, t: z.title, s: z.artists.join(', '), n: n + '×', img: z.coverUrl })), bg: cov0, dur: 9 });
    slides.push({ k: 'Merci', bigText: 'À la prochaine !', sub: 'Utilise « Partager cette carte » pour envoyer un récap', last: true, bg: (ta[0] && ta[0][0].photo) || cov0 });
    return { slides, label: R[2] };
  }

  /* ---- carte image (1080 x 1920) ---- */
  async function renderCard(s) {
    const Wd = 1080, Ht = 1920, pad = 96, c = document.createElement('canvas'); c.width = Wd; c.height = Ht;
    const x = c.getContext('2d'); x.textBaseline = 'top';
    const g = x.createLinearGradient(0, 0, 0, Ht); g.addColorStop(0, `rgb(${hsl2rgb(s.h, s.sat, .36)})`); g.addColorStop(1, `rgb(${hsl2rgb(s.h, s.sat * .9, .09)})`); x.fillStyle = g; x.fillRect(0, 0, Wd, Ht);
    const rg = x.createRadialGradient(Wd * .8, Ht * .15, 0, Wd * .8, Ht * .15, 700); rg.addColorStop(0, 'rgba(255,255,255,.18)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = rg; x.fillRect(0, 0, Wd, Ht);
    x.fillStyle = 'rgba(255,255,255,.7)'; x.font = `700 36px ${FF}`; x.fillText('MA MUSIQUE · ' + String(s.period).toUpperCase(), pad, 130);
    const hasList = !!(s.list && s.list.length), hasImg = !!(s.img || s.initial);
    let y = 330; if (!hasImg && !hasList) y += 380;
    x.fillStyle = 'rgba(255,255,255,.85)'; x.font = `800 44px ${FF}`; x.fillText((s.k || '').toUpperCase(), pad, y); y += 90;
    if (hasImg) {
      const size = hasList ? 380 : 620, cx = (Wd - size) / 2, im = await loadImg(s.img);
      x.save(); x.beginPath(); if (s.round) x.arc(Wd / 2, y + size / 2, size / 2, 0, Math.PI * 2); else x.roundRect(cx, y, size, size, 36); x.clip();
      if (im) coverFit(x, im, cx, y, size, size);
      else { x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(cx, y, size, size); x.fillStyle = '#fff'; x.font = `800 ${size * .45}px ${FF}`; x.textAlign = 'center'; x.fillText(s.initial || '', Wd / 2, y + size * .27); x.textAlign = 'left'; }
      x.restore(); y += size + 70;
    }
    let fs = s.count ? 230 : hasList ? 100 : 120, lines = [];
    const maxL = s.count ? 1 : hasList ? 2 : 3;
    for (; fs >= 56; fs -= 6) { x.font = `800 ${fs}px ${FF}`; lines = wrapTxt(x, s.bigText, Wd - pad * 2); if (lines.length <= maxL) break; }
    x.fillStyle = '#fff'; for (const l of lines.slice(0, maxL)) { x.fillText(l, pad, y); y += fs * 1.08; }
    y += 24;
    for (const t of [s.sub, s.extra].filter(Boolean)) { x.fillStyle = 'rgba(255,255,255,.88)'; x.font = `500 44px ${FF}`; for (const l of wrapTxt(x, t, Wd - pad * 2)) { x.fillText(l, pad, y); y += 58; } y += 10; }
    if (hasList) {
      y += 24;
      const imgs = await Promise.all(s.list.map(z => loadImg(z.img)));
      s.list.forEach((z, i) => {
        const ry = y + i * 140;
        x.fillStyle = 'rgba(255,255,255,.75)'; x.font = `800 50px ${FF}`; x.textAlign = 'center'; x.fillText(String(z.rank), pad + 25, ry + 28); x.textAlign = 'left';
        const ix = pad + 80;
        if (z.img) { x.save(); x.beginPath(); x.roundRect(ix, ry, 104, 104, 18); x.clip(); if (imgs[i]) coverFit(x, imgs[i], ix, ry, 104, 104); else { x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(ix, ry, 104, 104); } x.restore(); }
        const tx = z.img ? ix + 104 + 26 : ix, tw = Wd - pad - tx - (z.n ? 200 : 0);
        x.fillStyle = '#fff'; x.font = `700 44px ${FF}`; x.fillText(clipTxt(x, z.t, tw), tx, ry + (z.s ? 4 : 28));
        if (z.s) { x.fillStyle = 'rgba(255,255,255,.7)'; x.font = `500 34px ${FF}`; x.fillText(clipTxt(x, z.s, tw), tx, ry + 62); }
        if (z.n) { x.fillStyle = 'rgba(255,255,255,.85)'; x.font = `600 32px ${FF}`; x.textAlign = 'right'; x.fillText(z.n, Wd - pad, ry + 34); x.textAlign = 'left'; }
      });
    }
    return c;
  }
  const blobOf = s => s.blob || (s.blob = renderCard(s).then(c => new Promise(r => c.toBlob(r, 'image/png'))).catch(() => null));

  /* ---- histoires ---- */
  const slideHTML = s => {
    const img = s.img ? `<img class="wimg${s.round ? ' round' : ''}" src="${esc(s.img)}" alt="" onerror="this.remove()">` : (s.initial ? `<div class="wimg round wini">${esc(s.initial)}</div>` : '');
    const list = s.list && s.list.length ? `<ol class="wlst">${s.list.map((z, k) => `<li style="--k:${k}"><b>${z.rank}</b>${z.img ? `<img src="${esc(z.img)}" alt="" onerror="this.remove()">` : ''}<span class="wlt"><i>${esc(z.t)}</i>${z.s ? `<small>${esc(z.s)}</small>` : ''}</span><em>${esc(z.n)}</em></li>`).join('')}</ol>` : '';
    return `<div class="ws"><div class="wk">${esc(s.k)}</div>${img}<div class="wbig${s.count ? ' num' : ''}" id="wbig">${esc(s.count ? '0 ' + s.count.unit : s.bigText)}</div>${s.sub ? `<div class="wsub">${esc(s.sub)}</div>` : ''}${s.extra ? `<div class="wsub">${esc(s.extra)}</div>` : ''}${list}</div>`;
  };
  function countUp(el, to, unit) {
    const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / 1400); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + ' ' + unit; if (k < 1 && document.body.contains(el)) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function showSlide(i) {
    W.i = Math.max(0, Math.min(W.slides.length - 1, i));
    const s = W.slides[W.i], el = $('#wrap');
    el.querySelector('.wstage').innerHTML = slideHTML(s);
    const st = el.querySelector('.ws'); st.style.setProperty('--c1', s.c1); st.style.setProperty('--c2', s.c2);
    el.querySelectorAll('.wb').forEach((b, k) => { b.classList.remove('on'); b.classList.toggle('done', k < W.i); b.style.setProperty('--d', (s.dur || 7) + 's'); });
    void el.offsetWidth; const cur = el.querySelectorAll('.wb')[W.i]; if (cur) cur.classList.add('on');
    if (s.count) countUp(el.querySelector('#wbig'), s.count.to, s.count.unit);
    blobOf(s);
  }
  function closeWrapped() {
    const el = $('#wrap'); if (!el || el.hidden) return;
    el.classList.add('closing');
    setTimeout(() => { el.hidden = true; el.classList.remove('closing', 'open'); el.querySelector('.wstage').innerHTML = ''; }, 280);
  }
  function build() {
    document.body.insertAdjacentHTML('beforeend', '<div id="wrap" hidden><div class="wbars"></div><button class="wclose" id="wrapX" aria-label="Fermer">✕</button><div class="wstage"></div><button class="wshare" id="wrapShare">Partager cette carte</button></div>');
    const el = $('#wrap');
    el.querySelector('.wbars').addEventListener('animationend', e => { const b = e.target.parentElement; if (b && b.classList.contains('on') && !(W.slides[W.i] || {}).last) showSlide(W.i + 1); });
    el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; W.down = Date.now(); W.x = e.clientX; W.y = e.clientY; el.classList.add('hold'); });
    el.addEventListener('pointerup', e => {
      if (!W.down) return;
      const held = Date.now() - W.down > 260, dx = e.clientX - W.x, dy = e.clientY - W.y; W.down = 0; el.classList.remove('hold');
      if (dy > 140 && Math.abs(dx) < 90) return closeWrapped();
      if (held || Math.abs(dx) > 30 || Math.abs(dy) > 30) return;
      const r = el.getBoundingClientRect();
      if (e.clientX - r.left < r.width * 0.32) showSlide(W.i - 1);
      else if (W.i >= W.slides.length - 1) closeWrapped(); else showSlide(W.i + 1);
    });
    el.addEventListener('pointercancel', () => { W.down = 0; el.classList.remove('hold'); });
    $('#wrapX').onclick = closeWrapped;
    $('#wrapShare').onclick = async () => {
      const s = W.slides[W.i]; if (!s) return;
      const blob = await blobOf(s);
      if (!blob) return toast('Impossible de créer l’image');
      const file = new File([blob], 'wrapped.png', { type: 'image/png' });
      try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Image copiée, colle-la où tu veux'); return; } catch { }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'wrapped.png'; document.body.appendChild(a); a.click(); a.remove(); toast('Image enregistrée');
    };
    document.addEventListener('keydown', e => {
      if (el.hidden) return;
      if (e.key === 'Escape') { e.stopImmediatePropagation(); closeWrapped(); }
      else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); W.i >= W.slides.length - 1 ? closeWrapped() : showSlide(W.i + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); showSlide(W.i - 1); }
    }, true);
    return el;
  }
  async function openWrapped(per) {
    const data = wrapData(per);
    if (!data.slides.length) return toast('Pas encore d’écoutes sur cette période');
    for (const [i, s] of data.slides.entries()) {
      const col = await coverColor(s.bg);
      let [h, sat] = col ? rgb2hsl(...col) : [0, 0];
      if (sat < 0.25) { h = PAL[i % PAL.length] / 360; sat = 0.6; }
      s.h = h; s.sat = Math.min(1, sat + 0.1); s.period = data.label;
      s.c1 = `rgb(${hsl2rgb(h, s.sat, .34)})`; s.c2 = `rgb(${hsl2rgb(h, s.sat * .9, .1)})`;
    }
    W.slides = data.slides;
    const el = $('#wrap') || build();
    el.querySelector('.wbars').innerHTML = W.slides.map(() => '<div class="wb"><i></i></div>').join('');
    el.hidden = false; el.classList.remove('closing'); el.classList.add('open');
    showSlide(0);
  }
  window.openWrapped = openWrapped;

  /* ---- points d'entree ---- */
  const _st = VIEWS.stats;
  VIEWS.stats = (m, per) => {
    _st(m, per);
    const tl = m.querySelector('.head .tools');
    if (tl) tl.insertAdjacentHTML('afterbegin', '<button class="btn" id="wrapGo">▶ Voir mon Wrapped</button>');
    const b = $('#wrapGo'); if (b) b.onclick = () => openWrapped(per || 'month');
  };
  const _home = VIEWS.home;
  VIEWS.home = (m, a) => {
    _home(m, a);
    const d = new Date(), mo = d.getMonth(), y = d.getFullYear(), per = mo === 0 ? 'lastyear' : mo >= 10 ? 'year' : null;
    if (!per || !HIST.length) return;
    const g = m.querySelector('.greet'); if (!g) return;
    g.insertAdjacentHTML('afterend', `<button class="wbanner" id="wrapBan"><b>Ton Wrapped ${per === 'year' ? y : y - 1}</b><span>Ta musique de l’année en histoires ▶</span></button>`);
    $('#wrapBan').onclick = () => openWrapped(per);
  };
})();