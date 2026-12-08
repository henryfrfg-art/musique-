(() => {
  const audio = $('#audio');
  const play = () => audio.play().catch(() => {});
  $('#bPlay').onclick = () => { if (!audio.getAttribute('src')) { if (L.tracks.length) playList(L.tracks, 0, true); return; } audio.paused ? play() : audio.pause(); };
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', play); ms.setActionHandler('pause', () => audio.pause());
    ms.setActionHandler('seekto', e => { audio.currentTime = e.seekTime; });
  }

  /* Mini-lecteur */
  $('#player').insertAdjacentHTML('beforeend', `<button class="icon" id="mPlay"></button><button class="icon" id="mNext">${ic('next')}</button>`);
  $('#mPlay').onclick = () => $('#bPlay').click();
  $('#mNext').onclick = () => next(false);

  /* Ecran En cours */
  $('#nfArtist').insertAdjacentHTML('afterend', `<input id="mSeek" type="range" min="0" max="1000" value="0"><div class="mTimes"><span id="mCur">0:00</span><span id="mDur">0:00</span></div>
    <div class="mCtr"><button class="icon" id="mShuf">${ic('shuffle')}</button><button class="icon" id="mPrev">${ic('prev')}</button><button class="icon big" id="mPlay2"></button><button class="icon" id="mNext2">${ic('next')}</button><button class="icon" id="mRep">${ic('repeat')}</button></div>
    <div class="mOpts"><button class="chip" id="mLyr">Paroles</button><button class="chip" id="mQueue">File</button><button class="chip" id="mFocus">Concentration</button></div>`);
  const state = () => {
    const i = ic(audio.paused ? 'play' : 'pause');
    $('#mPlay').innerHTML = i; $('#mPlay2').innerHTML = i;
    $('#mShuf').classList.toggle('on', P.shuffle);
    $('#mRep').classList.toggle('on', P.repeat !== 'off');
    $('#mRep').innerHTML = ic(P.repeat === 'one' ? 'repeat1' : 'repeat');
  };
  ['play', 'pause', 'loadstart'].forEach(e => audio.addEventListener(e, state));
  $('#mPlay2').onclick = () => $('#bPlay').click();
  $('#mPrev').onclick = () => prev();
  $('#mNext2').onclick = () => next(false);
  $('#mShuf').onclick = () => { toggleShuffle(); state(); };
  $('#mRep').onclick = () => { $('#bRep').click(); state(); };
  const words = on => { $('#lyrics').classList.toggle('words', on); $('#mLyr').classList.toggle('on', on); lyrCur = -1; };
  $('#mLyr').onclick = () => words(!$('#lyrics').classList.contains('words'));
  $('#mQueue').onclick = e => { e.stopPropagation(); toggleQueue(true); };
  $('#mFocus').onclick = () => toggleFocus(true);
  $('#nfCard').addEventListener('click', () => words(true));
  let drag = false;
  $('#mSeek').oninput = () => { drag = true; };
  $('#mSeek').onchange = () => { if (audio.duration) audio.currentTime = $('#mSeek').value / 1000 * audio.duration; drag = false; };
  audio.addEventListener('timeupdate', () => {
    const d = audio.duration || 0, c = audio.currentTime;
    if (!drag && d) { $('#mSeek').value = c / d * 1000; $('#mSeek').style.setProperty('--pct', c / d * 100 + '%'); }
    $('#mCur').textContent = fmt(c); $('#mDur').textContent = fmt(d);
  });

  /* Bibliotheque : meme rangement que le menu PC */
  VIEWS.lib = m => {
    const pins = [
      ...PL.filter(p => p.pinned).map(p => `<button class="setrow" data-pl="${p.id}"><strong>${esc(p.name)}</strong></button>`),
      ...PINS.map(q => {
        const x = q.t === 'artist' ? L.artistMap.get(q.k) : L.albumMap.get(q.k);
        return x ? `<button class="setrow" data-${q.t}="${esc(q.k)}"><strong>${esc(x.name || x.title)}</strong></button>` : '';
      })
    ].join('');
    m.innerHTML = head('Bibliothèque', '') + `<div class="spanel">${[['songs', 'Morceaux'], ['albums', 'Albums'], ['artists', 'Artistes'], ['playlists', 'Playlists'], ['likes', 'Titres likés'], ['stats', 'Stats']].map(([v, l]) => grow(v, l, '', '')).join('')}${pins ? '<h2>Mes favoris</h2>' + pins : ''}</div>`;
  };

  VIEWS.settings = m => {
    m.innerHTML = head('Réglages', '') + `<div class="spanel">${grow('themes', 'Thèmes', '', esc((THEMES[CFG.theme] || [''])[0]))}
      ${trow('dynColor', 'Couleurs selon la pochette', '')}
      ${trow('shuffleNoInterludes', 'Sans intros ni interludes en aléatoire', '')}
      ${trow('autoplay', 'Lecture auto', 'Continue quand la file est finie')}
      ${trow('skipLearn', 'Apprentissage des skips', '')}
      ${lrow(L.tracks.length + ' titres', '', '<button class="btn sm alt" id="mReload">Recharger</button>')}
      ${lrow('Cloud', '', '<button class="btn sm alt" id="mOut">Se déconnecter</button>')}</div>`;
    $('#mReload').onclick = () => reload().then(() => toast('Bibliothèque rechargée'));
    $('#mOut').onclick = () => { localStorage.removeItem('mm-key'); location.reload(); };
  };

  /* Barre d'onglets */
  const TABS = [['home', 'home', 'Accueil'], ['lib', 'note', 'Bibliothèque'], ['songs', 'list', 'Morceaux'], ['search', 'search', 'Recherche'], ['settings', 'gear', 'Réglages']];
  document.body.insertAdjacentHTML('beforeend', `<nav id="tabs">${TABS.map(([k, i, l]) => `<button data-t="${k}">${ic(i)}<span>${l}</span></button>`).join('')}</nav>`);
  const mark = () => {
    const n = view.name, t = ['home', 'history'].includes(n) ? 'home' : n === 'search' ? 'search' : n === 'songs' ? 'songs' : ['settings', 'themes'].includes(n) ? 'settings' : 'lib';
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    document.body.classList.toggle('ms', n === 'search');
    const m = $('#main');
    if (n && !TABS.some(x => x[0] === n) && !m.querySelector('.back')) m.insertAdjacentHTML('afterbegin', '<button class="back">‹ Retour</button>');
  };
  const baseGo = go;
  go = (name, arg, push) => { baseGo(name, arg, push); mark(); };
  $('#tabs').onclick = e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    toggleLyrics(false); toggleQueue(false); hist = [];
    go(b.dataset.t, null, false);
    if (b.dataset.t === 'search') { $('#gq').value = ''; $('#gq').focus(); }
  };
  $('#lyrics').addEventListener('click', e => { if (e.target.closest('#nfArtist a')) words(false); });
  state(); mark();
})();
document.addEventListener('touchstart', () => {}, { passive: true });

;(() => {
  $('#nfTitle').insertAdjacentHTML('beforebegin', '<div class="mHead"><div></div></div>');
  const h = $('.mHead');
  h.firstChild.append($('#nfTitle'), $('#nfArtist'));
  h.append($('#nfLike'));
  $('.mOpts').after($('.nfBtns'));
  $('#mLyr').innerHTML = ic('lyrics') + '<span>Paroles</span>';
  $('#mFocus').innerHTML = ic('focus') + '<span>Concentration</span>';
  $('#mQueue').innerHTML = ic('queue') + '<span>File</span>';
  const kept = new Map();
  const preload = () => [1, 2, -1].forEach(n => {
    const url = P.queue[P.i + n]?.coverUrl;
    if (url && !kept.has(url)) { const im = new Image(); im.src = url; kept.set(url, im); }
    if (kept.size > 30) kept.delete(kept.keys().next().value);
  });
  $('#audio').addEventListener('loadstart', preload);
  preload();
})();
;(() => { /* V4 */
  VIEWS.lib = m => {
    const favs = [
      ...PL.filter(p => p.pinned).map(p => `<div class="card" data-pl="${p.id}">${plCover(p)}<div class="t1">${esc(p.name)}</div></div>`),
      ...PINS.map(q => {
        if (q.t === 'artist') { const x = L.artistMap.get(q.k); return x ? `<div class="card art" data-artist="${esc(q.k)}">${avatar(x)}<div class="t1">${esc(x.name)}</div></div>` : ''; }
        const a = L.albumMap.get(q.k); return a ? `<div class="card" data-album="${esc(q.k)}"><img src="${a.coverUrl}" alt=""><div class="t1">${esc(a.title)}</div></div>` : '';
      })
    ].join('');
    m.innerHTML = head('Bibliothèque', '') + `<div class="spanel">${[['songs', 'Morceaux'], ['albums', 'Albums'], ['artists', 'Artistes'], ['playlists', 'Playlists'], ['likes', 'Titres likés'], ['stats', 'Stats']].map(([v, l]) => grow(v, l, '', '')).join('')}</div>` + (favs ? `<h2>Mes favoris</h2><div class="grid favs">${favs}</div>` : '');
  };

  /* Barre de progression glissable */
  $('#mSeek').insertAdjacentHTML('afterend', '<div id="sk"><div class="skT"><i></i><b></b></div></div>');
  const sk = $('#sk'), fill = sk.querySelector('i'), knob = sk.querySelector('b'), au = $('#audio');
  let drag = false;
  const show = p => { fill.style.width = p * 100 + '%'; knob.style.left = p * 100 + '%'; };
  const at = e => { const r = sk.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  sk.addEventListener('pointerdown', e => { if (!au.duration) return; drag = true; sk.setPointerCapture(e.pointerId); sk.classList.add('on'); const p = at(e); show(p); $('#mCur').textContent = fmt(p * au.duration); });
  sk.addEventListener('pointermove', e => { if (!drag) return; const p = at(e); show(p); $('#mCur').textContent = fmt(p * au.duration); });
  sk.addEventListener('pointerup', e => { if (!drag) return; drag = false; sk.classList.remove('on'); au.currentTime = at(e) * au.duration; });
  sk.addEventListener('pointercancel', () => { drag = false; sk.classList.remove('on'); });
  ['timeupdate', 'seeked', 'loadedmetadata'].forEach(ev => au.addEventListener(ev, () => { if (!drag && au.duration) show(au.currentTime / au.duration); }));
  au.addEventListener('timeupdate', () => { if (drag) $('#mCur').textContent = fmt(parseFloat(knob.style.left) / 100 * au.duration); });

  /* Retour par swipe depuis le bord gauche */
  const m = $('#main');
  let sx = 0, sy = 0, dx = 0, mode = 0, t0 = 0, ok = false;
  const free = () => hist.length && $('#lyrics').hidden && $('#queue').hidden && $('#focus').hidden && $('#modal').hidden;
  function slideBack() {
    m.style.transition = 'transform .2s cubic-bezier(.3,.7,.3,1)'; m.style.transform = 'translateX(100%)';
    setTimeout(() => {
      m.classList.add('nb'); back();
      m.style.transition = 'none'; m.style.transform = 'translateX(-22%)';
      requestAnimationFrame(() => requestAnimationFrame(() => {
        m.style.transition = 'transform .28s cubic-bezier(.2,.85,.25,1)'; m.style.transform = '';
        setTimeout(() => m.classList.remove('nb'), 320);
      }));
    }, 190);
  }
  const snap = () => { m.style.transition = 'transform .2s cubic-bezier(.2,.85,.25,1)'; m.style.transform = ''; };
  document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; dx = 0; mode = 0; t0 = Date.now(); ok = sx < 32 && !!free(); }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!ok) return;
    const t = e.touches[0]; dx = t.clientX - sx; const dy = t.clientY - sy;
    if (!mode) { if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) mode = 1; else if (Math.abs(dy) > 10) { ok = false; return; } else return; }
    e.preventDefault(); m.style.transition = 'none'; m.style.transform = `translateX(${Math.max(0, dx)}px)`;
  }, { passive: false });
  document.addEventListener('touchend', () => {
    if (!ok || mode !== 1) return; ok = false;
    (dx > 90 || (dx > 40 && dx / (Date.now() - t0) > 0.5)) ? slideBack() : snap();
  });
  document.addEventListener('touchcancel', () => { if (ok && mode === 1) snap(); ok = false; });
  m.addEventListener('click', e => { if (e.target.closest('.back') && hist.length) { e.stopImmediatePropagation(); slideBack(); } }, true);

  /* Swipe vers le bas pour fermer l'écran En cours */
  const ly = $('#lyrics'); let y0 = 0, x0 = 0, lok = false;
  ly.addEventListener('touchstart', e => { const t = e.touches[0]; y0 = t.clientY; x0 = t.clientX; lok = !e.target.closest('#sk,#lyrBody,#cardBar,input,button'); }, { passive: true });
  ly.addEventListener('touchend', e => { if (!lok) return; lok = false; const t = e.changedTouches[0]; if (t.clientY - y0 > 110 && Math.abs(t.clientX - x0) < 80) toggleLyrics(false); }, { passive: true });
})();
;(() => {
  const _ps = VIEWS.settings;
  VIEWS.settings = m => {
    _ps(m);
    const pn = m.querySelector('.spanel'); if (!pn) return;
    pn.insertAdjacentHTML('beforeend', lrow('Synchro avec le PC', 'Likes, playlists, favoris, stats et lecture en cours', '<button class="btn sm" id="mSync">Synchroniser</button>'));
    $('#mSync').onclick = async () => { await window.mmSync(true); toast(window.mmSyncInfo()); };
  };
})();
;(() => { /* V6 */
  const au = $('#audio');
  const old = $('#tabs'); if (old) old.remove();
  const TB = [['home', 'home', 'Accueil'], ['lib', 'note', 'Bibliothèque'], ['songs', 'list', 'Morceaux'], ['search', 'search', 'Recherche'], ['settings', 'gear', 'Réglages']];
  document.body.insertAdjacentHTML('beforeend', `<nav id="tabs"><i id="tabPill"></i>${TB.map(([k, i, l]) => `<button data-t="${k}">${ic(i)}<span>${l}</span></button>`).join('')}</nav>`);
  const ROOT = TB.map(x => x[0]);
  const tabOf = n => ['home', 'history'].includes(n) ? 'home' : n === 'search' ? 'search' : n === 'songs' ? 'songs' : ['settings', 'themes', 'eq', 'repair', 'cloud', 'collection'].includes(n) ? 'settings' : 'lib';
  const paintTabs = () => {
    const t = tabOf(view.name);
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    document.body.classList.toggle('ms', view.name === 'search');
    const b = $('#tabs button.on'), p = $('#tabPill');
    if (b && p) { p.style.width = b.offsetWidth + 'px'; p.style.transform = `translateX(${b.offsetLeft}px)`; }
    if (view.name === 'songs') { const bk = $('#main .back'); if (bk) bk.remove(); }
  };
  const g1 = go;
  go = (name, arg, push) => {
    const fwd = push !== false && view.name && !ROOT.includes(name);
    g1(name, arg, push); paintTabs();
    if (fwd) { const m = $('#main'); m.classList.remove('fwd'); void m.offsetWidth; m.classList.add('fwd'); setTimeout(() => m.classList.remove('fwd'), 420); }
  };
  $('#tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    toggleLyrics(false); toggleQueue(false); hist = [];
    go(b.dataset.t, null, false);
    if (b.dataset.t === 'search') { $('#gq').value = ''; $('#gq').focus(); }
  });
  addEventListener('resize', paintTabs);

  /* mini-lecteur : progression + gestes */
  const pl = $('#player');
  pl.insertAdjacentHTML('beforeend', '<div id="mpg"><i></i></div>');
  const bar = $('#mpg i');
  ['timeupdate', 'loadedmetadata', 'seeked'].forEach(ev => au.addEventListener(ev, () => { if (au.duration) bar.style.transform = `scaleX(${au.currentTime / au.duration})`; }));
  let px = 0, py = 0;
  pl.addEventListener('touchstart', e => { const t = e.touches[0]; px = t.clientX; py = t.clientY; }, { passive: true });
  pl.addEventListener('touchend', e => {
    const t = e.changedTouches[0], dx = t.clientX - px, dy = t.clientY - py;
    if (dy < -40 && Math.abs(dy) > Math.abs(dx) * 1.5) toggleLyrics(true);
    else if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { dx < 0 ? next(false) : prev(); }
  }, { passive: true });
  requestAnimationFrame(paintTabs);
})();
;(() => { /* V7 */
  let lastErr = 0;
  const showErr = m => { if (Date.now() - lastErr < 5000) return; lastErr = Date.now(); try { toast('Erreur : ' + String(m).slice(0, 90)); } catch { } };
  addEventListener('error', e => showErr(e.message));
  addEventListener('unhandledrejection', e => showErr((e.reason && e.reason.message) || e.reason));

  /* Morceaux : la liste s'affiche par paquets */
  VIEWS.songs = m => {
    m.innerHTML = head('Morceaux', '', `<input id="q" type="search" placeholder="Rechercher un titre, un artiste, un album…" autocomplete="off"><select id="sort">${opts({ title: 'Titre A-Z', artist: 'Artiste', added: 'Ajouts récents', year: 'Année', plays: 'Plus écoutés' }, CFG.sort)}</select>${playBtns}`) + '<div id="list" class="list"></div>';
    const box = $('#list'); let shown = 0;
    const more = () => {
      if (shown >= view.list.length) return;
      box.insertAdjacentHTML('beforeend', view.list.slice(shown, shown + 60).map((t, i) => rowHTML(t, shown + i)).join(''));
      shown += 60; markPlaying();
    };
    const fill = () => { let n = 0; while (shown < view.list.length && n++ < 8 && m.scrollHeight - m.scrollTop - m.clientHeight < 900) more(); };
    const draw = () => {
      const q = norm($('#q').value).split(/\s+/).filter(Boolean);
      view.list = L.tracks.filter(t => q.every(w => t.n.includes(w))).sort(sorters[CFG.sort]);
      $('#cnt').textContent = view.list.length + ' titres';
      box.innerHTML = ''; shown = 0; m.scrollTop = 0; more(); fill();
    };
    $('#q').oninput = draw;
    $('#sort').onchange = e => { CFG.sort = e.target.value; saveCfg(); draw(); };
    if (m._sc) m.removeEventListener('scroll', m._sc);
    m._sc = () => { if (view.name === 'songs') fill(); };
    m.addEventListener('scroll', m._sc, { passive: true });
    draw();
  };

  /* ouverture / fermeture animees des ecrans plein ecran */
  const timers = new WeakMap();
  const wrapClose = (name, sel, ms, onOpen) => {
    const orig = window[name];
    window[name] = force => {
      const el = $(sel); if (!el) return orig(force);
      const opening = force === undefined ? el.hidden : !!force;
      clearTimeout(timers.get(el));
      if (!opening && !el.hidden) {
        if (el.classList.contains('closing')) return;
        el.classList.add('closing');
        timers.set(el, setTimeout(() => { el.classList.remove('closing'); el.style.transform = ''; el.style.transition = ''; el.style.borderRadius = ''; orig(false); }, ms));
      } else {
        el.classList.remove('closing'); el.style.transform = ''; el.style.borderRadius = '';
        orig(force);
        if (opening && onOpen) onOpen(el);
      }
    };
  };
  wrapClose('toggleLyrics', '#lyrics', 300, el => { el.classList.add('intro'); setTimeout(() => el.classList.remove('intro'), 900); });
  wrapClose('toggleQueue', '#queue', 260);
  wrapClose('toggleFocus', '#focus', 280);

  /* le lecteur plein ecran suit le doigt quand on le glisse vers le bas */
  const ly = $('#lyrics'); let y0 = 0, x0 = 0, drag = 0, ok = false, t0 = 0;
  ly.addEventListener('touchstart', e => { const t = e.touches[0]; y0 = t.clientY; x0 = t.clientX; drag = 0; t0 = Date.now(); ok = !e.target.closest('#sk,#lyrBody,#cardBar,input,.mCtr,.mOpts'); }, { passive: true });
  ly.addEventListener('touchmove', e => {
    if (!ok || ly.classList.contains('closing')) return;
    const t = e.touches[0], dy = t.clientY - y0, dx = t.clientX - x0;
    if (!drag) { if (dy > 12 && dy > Math.abs(dx) * 1.4) drag = 1; else if (Math.abs(dx) > 14 || dy < -10) { ok = false; return; } else return; }
    const r = Math.min(dy / 3, 32);
    ly.style.transition = 'none'; ly.style.transform = `translateY(${Math.max(0, dy)}px) scale(${1 - Math.min(dy, 400) / 4000})`; ly.style.borderRadius = `${r}px ${r}px 0 0`;
  }, { passive: true });
  ly.addEventListener('touchend', e => {
    if (drag !== 1) return; drag = 0; ok = false;
    const dy = e.changedTouches[0].clientY - y0;
    if (dy > 140 || (dy > 60 && dy / (Date.now() - t0) > 0.6)) toggleLyrics(false);
    else { ly.style.transition = 'transform .3s var(--spring),border-radius .3s'; ly.style.transform = ''; ly.style.borderRadius = ''; setTimeout(() => { ly.style.transition = ''; }, 320); }
  });

  /* changement d'onglet : la page glisse */
  const ORDER = ['home', 'lib', 'songs', 'search', 'settings'];
  const tab2 = n => ['home', 'history'].includes(n) ? 'home' : n === 'search' ? 'search' : n === 'songs' ? 'songs' : ['settings', 'themes', 'eq', 'repair', 'cloud', 'collection'].includes(n) ? 'settings' : 'lib';
  const g2 = go;
  go = (name, arg, push) => {
    const prev = view.name, a = ORDER.indexOf(tab2(prev)), b = ORDER.indexOf(tab2(name));
    g2(name, arg, push);
    if (prev && push === false && ORDER.includes(name) && a !== b) {
      const m = $('#main'); m.classList.remove('trR', 'trL'); void m.offsetWidth; m.classList.add(b > a ? 'trR' : 'trL');
      setTimeout(() => m.classList.remove('trR', 'trL'), 380);
    }
  };

  /* changement de morceau : pochette et titre s'animent */
  $('#audio').addEventListener('loadstart', () => {
    popEl($('#nfCover'));
    ['#npTitle', '#npArtist', '#nfTitle', '#nfArtist'].forEach(s => { const e = $(s); if (e) { e.classList.remove('txtin'); void e.offsetWidth; e.classList.add('txtin'); } });
  });
})();
;(() => { /* V8 */
  /* recherche : la barre est prete avant l'affichage */
  const g3 = go;
  go = (name, arg, push) => { document.body.classList.toggle('ms', name === 'search'); g3(name, arg, push); };

  /* accueil : raccourcis au choix */
  const tile = (title, img, i) => `<div class="qt" data-h="${i}">${img}<span>${esc(title)}</span><button class="pbtn sm" data-hp="${i}" title="Lire">${ic('play')}</button></div>`;
  const favTiles = () => {
    const out = [];
    PL.filter(p => p.pinned).forEach(p => { const i = HA.push({ target: ['playlist', p.id], play: () => p.tracks.map(id => L.byId.get(id)).filter(Boolean) }) - 1; out.push(tile(p.name, plCover(p), i)); });
    (Array.isArray(PINS) ? PINS : []).forEach(q => {
      if (q.t === 'artist') { const x = L.artistMap.get(q.k); if (!x) return; const i = HA.push({ target: ['artist', x.key], play: () => smartShuffle(x.tracks) }) - 1; out.push(tile(x.name, `<div class="qav">${avatar(x)}</div>`, i)); }
      else if (q.t === 'album') { const a = L.albumMap.get(q.k); if (!a) return; const i = HA.push({ target: ['album', a.key], play: () => a.tracks, ordered: true }) - 1; out.push(tile(a.title, `<img src="${a.coverUrl}" alt="">`, i)); }
    });
    return out.join('');
  };
  const _hm = VIEWS.home;
  VIEWS.home = (m, a) => {
    _hm(m, a);
    const w = m.querySelector('#wrapBan'); if (w) w.remove();
    m.querySelectorAll('.shelf').forEach(s => { const t = ((s.querySelector('h2') || {}).textContent || '').trim(); if (/^(Tes mix|À redécouvrir|Artistes suivis)/.test(t)) s.remove(); });
    let q = m.querySelector('.quick');
    if (!q) { const g = m.querySelector('.greet'); if (g) { g.insertAdjacentHTML('afterend', '<div class="quick"></div>'); q = m.querySelector('.quick'); } }
    if (q) q.innerHTML = favTiles() + '<button class="qt qadd" id="homeAdd"><b>+</b><span>Ajouter</span></button>';
    const add = m.querySelector('#homeAdd'); if (add) add.onclick = openPicker;
  };

  /* fenetre « Ajouter a l'accueil » */
  const pk = document.createElement('div'); pk.id = 'pick'; pk.hidden = true; document.body.appendChild(pk);
  let pkTab = 'album', pkQ = '';
  function pickItems() {
    const q = norm(pkQ).split(/\s+/).filter(Boolean), has = s => { const n = norm(s); return q.every(w => n.includes(w)); };
    if (pkTab === 'album') return L.albums.filter(a => !a.virtual && has(a.title + ' ' + a.artist)).sort((a, b) => norm(a.artist).localeCompare(norm(b.artist)) || norm(a.title).localeCompare(norm(b.title))).map(a => ({ k: a.key, t: a.title, s: a.artist, img: `<img src="${a.coverUrl}" alt="">`, on: isPinned('album', a.key) }));
    if (pkTab === 'artist') return L.artists.filter(x => has(x.name)).map(x => ({ k: x.key, t: x.name, s: x.tracks.length + ' titres', img: `<div class="qav">${avatar(x)}</div>`, on: isPinned('artist', x.key) }));
    return PL.filter(p => has(p.name)).map(p => ({ k: p.id, t: p.name, s: p.tracks.length + ' titres', img: plCover(p), on: !!p.pinned }));
  }
  function pickMore() {
    const list = pk._list || [], box = pk.querySelector('.plist'); if (!box || pk._n >= list.length) return;
    box.insertAdjacentHTML('beforeend', list.slice(pk._n, pk._n + 50).map(z => `<div class="prow" data-k="${esc(z.k)}"><span class="pimg">${z.img}</span><div class="meta"><div class="t1">${esc(z.t)}</div><div class="t2">${esc(z.s)}</div></div><span class="chk${z.on ? ' on' : ''}"></span></div>`).join(''));
    pk._n += 50;
  }
  function drawPicker() {
    pk._list = pickItems(); pk._n = 0;
    const box = pk.querySelector('.plist'); box.innerHTML = ''; box.scrollTop = 0; pickMore();
    pk.querySelectorAll('[data-pt]').forEach(b => b.classList.toggle('on', b.dataset.pt === pkTab));
  }
  function openPicker() {
    pk.innerHTML = '<div class="pbox"><div class="phd"><b>Ajouter à l’accueil</b><button class="pdone" id="pkDone">OK</button></div><div class="chips pt"><button class="chip" data-pt="album">Albums</button><button class="chip" data-pt="artist">Artistes</button><button class="chip" data-pt="playlist">Playlists</button></div><input id="pkQ" class="pq" type="search" placeholder="Rechercher…" autocomplete="off"><div class="plist"></div></div>';
    pkQ = ''; pk.classList.remove('closing'); pk.hidden = false;
    pk.querySelector('.plist').addEventListener('scroll', e => { const el = e.target; if (el.scrollHeight - el.scrollTop - el.clientHeight < 600) pickMore(); }, { passive: true });
    pk.querySelector('#pkQ').oninput = e => { pkQ = e.target.value; drawPicker(); };
    drawPicker();
  }
  function closePicker() { pk.classList.add('closing'); setTimeout(() => { pk.hidden = true; pk.classList.remove('closing'); if (view.name === 'home') go('home', null, false); }, 250); }
  pk.addEventListener('click', e => {
    if (e.target === pk || e.target.closest('#pkDone')) return closePicker();
    const c = e.target.closest('[data-pt]'); if (c) { pkTab = c.dataset.pt; pkQ = ''; pk.querySelector('#pkQ').value = ''; return drawPicker(); }
    const r = e.target.closest('.prow'); if (!r) return;
    const k = r.dataset.k;
    if (pkTab === 'playlist') { const p = PL.find(x => x.id === k); if (p) { p.pinned = !p.pinned; savePL(); r.querySelector('.chk').classList.toggle('on', !!p.pinned); } }
    else { togglePin(pkTab, k); r.querySelector('.chk').classList.toggle('on', isPinned(pkTab, k)); }
  });
})();