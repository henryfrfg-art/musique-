const API = 'https://mamusique-frere.k0r0senseihuit.workers.dev';
const $ = s => document.querySelector(s);
const audio = $('#audio'), view = $('#view');
let key = localStorage.getItem('mm-key') || '';
let T = [], byId = {}, albums = [], artists = [], queue = [], pos = 0, tab = 'home', stack = [], lists = [];
let shuffle = false, repeat = false, showLyrics = false, lines = [];

['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'].forEach(e => document.addEventListener(e, x => x.preventDefault(), { passive: false }));

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const file = (p, id) => `${API}/${p}/${id}?k=${encodeURIComponent(key)}`;
const art = id => id ? file('c', id) : 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const time = s => isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '0:00';
const az = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' });

function login(msg = '') {
  view.innerHTML = `<h1>Ma Musique</h1><input id="pw" class="field" type="password" placeholder="Mot de passe du cloud" autocomplete="current-password"><button class="primary" id="go" style="width:100%">Se connecter</button><p><small>${esc(msg)}</small></p>`;
  $('#go').onclick = () => { key = $('#pw').value.trim(); localStorage.setItem('mm-key', key); load(); };
}

async function load() {
  if (!key) return login();
  view.innerHTML = '<h1>Chargement…</h1>';
  try {
    const r = await fetch(API + '/library.json', { headers: { Authorization: 'Bearer ' + key }, cache: 'no-store' });
    if (r.status === 401) return login('Mot de passe incorrect.');
    if (!r.ok) throw new Error('Erreur ' + r.status);
    T = (await r.json()).tracks;
  } catch (e) { return login('Connexion impossible : ' + e.message); }
  const al = {}, ar = {};
  for (const t of T) {
    byId[t.id] = t;
    const who = t.albumArtist || t.artist, k = norm(who + '|' + t.album);
    (al[k] ||= { name: t.album || 'Sans album', by: who, cover: t.cover, tracks: [] }).tracks.push(t);
    (ar[norm(t.artist)] ||= { name: t.artist, cover: t.artistPhoto, tracks: [] }).tracks.push(t);
  }
  albums = Object.values(al).sort((a, b) => az(a.name, b.name));
  albums.forEach(a => a.tracks.sort((x, y) => (x.track || 999) - (y.track || 999)));
  artists = Object.values(ar).sort((a, b) => az(a.name, b.name));
  T.sort((a, b) => az(a.title, b.title));
  render();
}

function rows(list) {
  const n = lists.push(list) - 1;
  return list.slice(0, 150).map((t, i) => row(t, n, i)).join('') + (list.length > 150 ? `<div class="actions"><button data-more="${n}" data-from="150">Afficher plus</button></div>` : '');
}
const row = (t, n, i) => `<button class="row${queue[pos]?.id === t.id ? ' on' : ''}" data-play="${n}:${i}" data-id="${t.id}"><img loading="lazy" src="${art(t.cover)}"><div><p class="t">${esc(t.title)}</p><p>${esc(t.artists.join(', '))}</p></div></button>`;
const albumCard = a => `<button class="card" data-album="${albums.indexOf(a)}"><img loading="lazy" src="${art(a.cover)}"><span>${esc(a.name)}</span><small>${esc(a.by)}</small></button>`;
const artistRow = a => `<button class="row" data-artist="${artists.indexOf(a)}"><img class="round" loading="lazy" src="${art(a.cover)}"><div><p class="t">${esc(a.name)}</p><p>${a.tracks.length} titres</p></div></button>`;
const actions = n => `<div class="actions"><button data-all="${n}">▶ Lecture</button><button data-mix="${n}">⇄ Aléatoire</button></div>`;
const link = (v, label) => `<button class="row" data-go="${v}"><div><p class="t">${label}</p></div>›</button>`;

function render() {
  lists = [];
  const v = stack[stack.length - 1];
  let h = v ? '<button class="back" data-back="1">‹ Retour</button>' : '';
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (v?.type === 'album' || v?.type === 'artist') {
    const x = (v.type === 'album' ? albums : artists)[v.i];
    lists.push(x.tracks);
    h += `<img class="hero${v.type === 'artist' ? ' round' : ''}" src="${art(x.cover)}"><h2>${esc(x.name)}</h2>${actions(0)}`;
    if (v.type === 'artist') h += `<div class="grid">${albums.filter(a => a.tracks.length > 1 && norm(a.by) === norm(x.name)).map(albumCard).join('')}</div><h2>Tous les titres</h2>`;
    h += rows(x.tracks);
  } else if (v?.type === 'songs') { lists.push(T); h += '<h1>Morceaux</h1>' + actions(0) + rows(T); }
  else if (v?.type === 'albums') h += `<h1>Albums</h1><div class="grid">${albums.filter(a => a.tracks.length > 1).map(albumCard).join('')}</div>` + link('singles', 'Singles et titres seuls');
  else if (v?.type === 'singles') h += '<h1>Singles</h1>' + rows(albums.filter(a => a.tracks.length === 1).map(a => a.tracks[0]));
  else if (v?.type === 'artists') h += '<h1>Artistes</h1>' + artists.filter(a => a.tracks.length > 1).map(artistRow).join('') + link('others', 'Autres artistes (un seul titre)');
  else if (v?.type === 'others') h += '<h1>Autres artistes</h1>' + rows(artists.filter(a => a.tracks.length === 1).map(a => a.tracks[0]));
  else if (tab === 'lib') h = '<h1>Bibliothèque</h1>' + link('songs', 'Morceaux') + link('albums', 'Albums') + link('artists', 'Artistes');
  else if (tab === 'search') h = '<h1>Recherche</h1><input id="q" class="field" type="search" placeholder="Titre, artiste, album" autocorrect="off"><div id="res"></div>';
  else {
    const recent = [...albums].sort((a, b) => az(b.tracks[0].added || '', a.tracks[0].added || '')).slice(0, 12);
    const top = [...artists].sort((a, b) => b.tracks.length - a.tracks.length).slice(0, 8);
    lists.push(T);
    h = `<h1>Accueil</h1>${actions(0)}<h2>Ajouts récents</h2><div class="shelf">${recent.map(albumCard).join('')}</div><h2>Tes artistes</h2>${top.map(artistRow).join('')}`;
  }
  view.innerHTML = h;
  view.scrollTop = 0;
  if ($('#q')) $('#q').oninput = e => {
    const q = norm(e.target.value.trim()); lists = [];
    $('#res').innerHTML = q ? rows(T.filter(t => norm(t.title + ' ' + t.artists.join(' ') + ' ' + t.album).includes(q))) : '';
  };
}

const mixed = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
function start(list, i, mix) {
  shuffle = mix;
  if (mix) { queue = mixed(list.filter(t => !t.interlude)); pos = 0; } else { queue = [...list]; pos = i; }
  play();
}
function play() {
  const t = queue[pos]; if (!t) return;
  audio.src = file('a', t.id);
  audio.play().catch(() => {});
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artists.join(', '), album: t.album || '', artwork: t.cover ? [{ src: art(t.cover), sizes: '512x512', type: 'image/jpeg' }] : [] });
  document.querySelectorAll('.row[data-id]').forEach(r => r.classList.toggle('on', r.dataset.id === t.id));
  paint(); loadLyrics(t);
}
function next() { if (pos < queue.length - 1) { pos++; play(); } else if (repeat) { pos = 0; play(); } }
function prev() { if (audio.currentTime > 3 || pos === 0) audio.currentTime = 0; else { pos--; play(); } }
const toggle = () => audio.paused ? audio.play() : audio.pause();

$('#full').innerHTML = `<button id="fClose">⌄</button><div id="fArea"><img id="fImg"><div id="lyr" hidden></div></div><div id="fTitle"></div><div id="fArtist"></div>
<input id="seek" type="range" min="0" max="1000" value="0"><div class="times"><span id="cur">0:00</span><span id="dur">0:00</span></div>
<div class="ctrl"><button id="fPrev">⏮︎</button><button id="fPlay">▶︎</button><button id="fNext">⏭︎</button></div>
<div class="opts"><button id="oShuf">Aléatoire</button><button id="oLyr">Paroles</button><button id="oRep">Répéter</button></div>`;

function paint() {
  const t = queue[pos]; if (!t) return;
  const icon = audio.paused ? '▶︎' : '⏸︎';
  $('#mini').hidden = false;
  $('#mini').innerHTML = `<img src="${art(t.cover)}"><span>${esc(t.title)}</span><button data-act="toggle">${icon}</button><button data-act="next">⏭︎</button>`;
  $('#fImg').src = art(t.cover); $('#fTitle').textContent = t.title; $('#fArtist').textContent = t.artists.join(', ');
  $('#fPlay').textContent = icon;
  $('#oShuf').classList.toggle('on', shuffle); $('#oRep').classList.toggle('on', repeat); $('#oLyr').classList.toggle('on', showLyrics);
  $('#fImg').hidden = showLyrics; $('#lyr').hidden = !showLyrics;
}

async function loadLyrics(t) {
  lines = []; const box = $('#lyr');
  box.innerHTML = '<p>' + (t.lyrics === 'instru' ? 'Instrumental' : 'Pas de paroles') + '</p>';
  if (t.lyrics !== 'lrc' && t.lyrics !== 'txt') return;
  try {
    const r = await fetch(file('c', 'l' + t.id)); if (!r.ok) return;
    const txt = await r.text(); if (queue[pos]?.id !== t.id) return;
    lines = txt.split(/\r?\n/).map(l => { const m = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)/); return m ? { at: m[1] * 60 + +m[2], text: m[3] } : { at: null, text: l.replace(/^\[.*?\]/, '') }; });
    box.innerHTML = lines.map(l => `<p>${esc(l.text) || '♪'}</p>`).join('');
  } catch {}
}

document.addEventListener('click', e => {
  const b = e.target.closest('button, #mini'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { tab = d.tab; stack = []; render(); }
  else if (d.back) { stack.pop(); render(); }
  else if (d.go) { stack.push({ type: d.go }); render(); }
  else if (d.album) { stack.push({ type: 'album', i: +d.album }); render(); }
  else if (d.artist) { stack.push({ type: 'artist', i: +d.artist }); render(); }
  else if (d.play) { const [n, i] = d.play.split(':').map(Number); start(lists[n], i, false); }
  else if (d.all) start(lists[+d.all], 0, false);
  else if (d.mix) start(lists[+d.mix], 0, true);
  else if (d.more) { const n = +d.more, f = +d.from, box = b.parentElement; box.insertAdjacentHTML('beforebegin', lists[n].slice(f, f + 150).map((t, i) => row(t, n, f + i)).join('')); d.from = f + 150; if (f + 150 >= lists[n].length) box.remove(); }
  else if (d.act === 'toggle' || b.id === 'fPlay') toggle();
  else if (d.act === 'next' || b.id === 'fNext') next();
  else if (b.id === 'fPrev') prev();
  else if (b.id === 'mini') $('#full').classList.add('open');
  else if (b.id === 'fClose') $('#full').classList.remove('open');
  else if (b.id === 'oLyr') { showLyrics = !showLyrics; paint(); }
  else if (b.id === 'oRep') { repeat = !repeat; paint(); }
  else if (b.id === 'oShuf') { shuffle = !shuffle; if (shuffle) queue = [...queue.slice(0, pos + 1), ...mixed(queue.slice(pos + 1))]; paint(); }
});

audio.onplay = audio.onpause = paint;
audio.onended = next;
audio.ontimeupdate = () => {
  const c = audio.currentTime, d = audio.duration;
  $('#cur').textContent = time(c); $('#dur').textContent = time(d);
  if (d) $('#seek').value = c / d * 1000;
  let on = -1; lines.forEach((l, i) => { if (l.at !== null && l.at <= c) on = i; });
  const p = $('#lyr').children[on];
  if (p && !p.classList.contains('on')) { $('#lyr .on')?.classList.remove('on'); p.classList.add('on'); if (showLyrics) $('#lyr').scrollTo({ top: p.offsetTop - $('#lyr').offsetTop - $('#lyr').clientHeight / 3, behavior: 'smooth' }); }
};
$('#seek').oninput = e => { if (audio.duration) audio.currentTime = e.target.value / 1000 * audio.duration; };
if ('mediaSession' in navigator) {
  const h = { play: () => audio.play(), pause: () => audio.pause(), nexttrack: next, previoustrack: prev, seekto: e => audio.currentTime = e.seekTime };
  for (const [n, f] of Object.entries(h)) navigator.mediaSession.setActionHandler(n, f);
}
load();