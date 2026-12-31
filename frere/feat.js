/* feat.js : fonctions en plus pour l'iPhone. Chaque fonction est isolee. */
const MMF = (() => {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top)';
  document.body.appendChild(probe);
  return {
    API: 'https://mamusique-frere.k0r0senseihuit.workers.dev',
    key: () => localStorage.getItem('mm-key') || '',
    idle: () => ['#lyrics', '#queue', '#focus', '#modal', '#pick'].every(s => { const e = $(s); return !e || e.hidden; }),
    ST: () => parseFloat(getComputedStyle(probe).paddingTop) || 0,
    run: (name, fn) => { try { fn(); } catch (e) { console.error('feat ' + name, e); try { toast('Option « ' + name + ' » indisponible'); } catch { } } },
    before: [], after: [], lpUntil: 0, lpHold: false
  };
})();

/* ---- crochets sur chaque changement de page ---- */
MMF.run('go', () => {
  const g = go;
  go = (name, arg, push) => {
    MMF.before.forEach(f => { try { f(name, arg); } catch { } });
    g(name, arg, push);
    MMF.after.forEach(f => { try { f(name, arg); } catch { } });
  };
});

/* ---- 1. tirer vers le bas pour actualiser ---- */
MMF.run('actualiser', () => {
  const m = $('#main');
  document.body.insertAdjacentHTML('beforeend', '<div id="ptr"><svg viewBox="0 0 24 24"><path d="M12 4V1L8 5l4 4V6a6 6 0 11-6 6H4a8 8 0 108-8z"/></svg></div>');
  const el = $('#ptr'); let y0 = 0, x0 = 0, pull = 0, on = false, busy = false;
  const hide = () => { el.style.transition = 'transform .3s var(--ease),opacity .3s'; el.style.transform = 'translateY(-40px)'; el.style.opacity = '0'; };
  const refresh = async () => {
    try {
      if (window.mmSync) await window.mmSync(true);
      if (window.mmPull) await window.mmPull();
      await loadLibrary();
      if (view.name !== 'search') { const sc = m.scrollTop; go(view.name, view.arg, false); m.scrollTop = sc; }
      toast('À jour');
    } catch (e) { toast('Actualisation impossible'); }
  };
  document.addEventListener('touchstart', e => {
    const t = e.touches[0]; pull = 0;
    on = !busy && m.scrollTop <= 0 && t.clientX > 32 && !!e.target.closest('#main') && MMF.idle() && !SEL.size;
    y0 = t.clientY; x0 = t.clientX;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!on) return;
    const t = e.touches[0], dy = t.clientY - y0, dx = t.clientX - x0;
    if (dy < -4) { on = false; return; }
    if (Math.abs(dx) > dy) return;
    if (dy > 8 && m.scrollTop <= 0) {
      e.preventDefault(); pull = Math.min(dy * 0.5, 110);
      el.style.transition = 'none'; el.style.opacity = String(Math.min(1, pull / 50)); el.style.transform = `translateY(${pull - 40}px) rotate(${pull * 3}deg)`;
    }
  }, { passive: false });
  const end = async () => {
    if (!on) return; on = false;
    if (pull > 70 && !busy) {
      busy = true; el.classList.add('spin'); el.style.transition = 'transform .25s var(--ease)'; el.style.transform = 'translateY(36px)'; el.style.opacity = '1';
      await refresh(); el.classList.remove('spin'); hide(); busy = false;
    } else if (pull) hide();
    pull = 0;
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
});

/* ---- 2. glisser une ligne : droite = liker, gauche = lire ensuite ---- */
MMF.run('glisser', () => {
  let row = null, sx = 0, sy = 0, dx = 0, mode = 0, t0 = 0;
  const bg = r => {
    if (!r.querySelector('.swb')) r.insertAdjacentHTML('afterbegin', '<div class="swb"><span></span><span>Lire ensuite</span></div>');
    r.querySelector('.swb span').textContent = likes.has(r.dataset.id) ? '♡ Retirer le like' : '♥ Liker';
  };
  document.addEventListener('touchstart', e => {
    const t = e.touches[0]; row = null;
    if (t.clientX < 32 || !MMF.idle() || SEL.size || document.body.classList.contains('sel2')) return;
    const r = e.target.closest('#main .row[data-id]'); if (!r || e.target.closest('[data-like],[data-more],.rsel,.rgrip')) return;
    row = r; sx = t.clientX; sy = t.clientY; dx = 0; mode = 0; t0 = Date.now();
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!row) return;
    const t = e.touches[0]; dx = t.clientX - sx; const dy = t.clientY - sy;
    if (!mode) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.6) { mode = 1; bg(row); row.classList.add('sw'); } else if (Math.abs(dy) > 10) { row = null; return; } else return; }
    e.preventDefault();
    row.dataset.sd = dx > 0 ? 'r' : 'l'; row.style.setProperty('--dx', dx + 'px'); row.classList.toggle('arm', Math.abs(dx) > 90);
  }, { passive: false });
  const end = () => {
    if (!row || mode !== 1) { row = null; return; }
    const r = row, d = dx; row = null; mode = 0;
    const act = Math.abs(d) > 90 || (Math.abs(d) > 45 && Math.abs(d) / (Date.now() - t0) > 0.6);
    r.classList.add('swr'); r.style.setProperty('--dx', '0px');
    setTimeout(() => { r.classList.remove('sw', 'swr', 'arm'); r.removeAttribute('data-sd'); r.style.removeProperty('--dx'); }, 280);
    MMF.lpUntil = Date.now() + 400;
    if (act) { const t = L.byId.get(r.dataset.id); if (t) { d > 0 ? toggleLike(t.id) : addNext(t); } }
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
});

/* ---- 3. appui long : menu avec aperçu ---- */
MMF.run('appuilong', () => {
  let timer = 0, tx = 0, ty = 0;
  const clear = () => { clearTimeout(timer); timer = 0; };
  const SELQ = '#main .row[data-id], #main .card[data-album], #main .card[data-artist], #main .card[data-pl], #main .card[data-h], #main .qt[data-h]';
  const cardInfo = el => {
    let type, key;
    if (el.dataset.h !== undefined) { const a = HA[+el.dataset.h]; if (!a || !a.target) return null; type = a.target[0]; key = a.target[1]; }
    else if (el.dataset.album) { type = 'album'; key = el.dataset.album; }
    else if (el.dataset.artist) { type = 'artist'; key = el.dataset.artist; }
    else if (el.dataset.pl) { type = 'playlist'; key = el.dataset.pl; }
    else return null;
    if (type === 'album') { const a = L.albumMap.get(key); return a ? { type, key, title: a.title, sub: a.artist, img: `<img src="${a.coverUrl}" alt="">`, tracks: () => a.tracks, ordered: true } : null; }
    if (type === 'artist') { const x = L.artistMap.get(key); return x ? { type, key, title: x.name, sub: x.tracks.length + ' titres', img: avatar(x), tracks: () => x.tracks } : null; }
    if (type === 'playlist') { const p = PL.find(q => q.id === key); return p ? { type, key, title: p.name, sub: p.tracks.length + ' titres', img: plCover(p), tracks: () => p.tracks.map(id => L.byId.get(id)).filter(Boolean), pl: p } : null; }
    return null;
  };
  const fire = el => {
    const mn = $('#menu');
    if (el.matches('.row[data-id]')) {
      const t = L.byId.get(el.dataset.id); if (!t) return;
      openMenu(t, 0, 0);
      mn.insertAdjacentHTML('afterbegin', `<div class="mprev"><img src="${t.coverUrl}" alt=""><div><b>${esc(t.title)}</b><span>${esc(t.artists.join(', '))}</span></div></div>`);
      return;
    }
    const info = cardInfo(el); if (!info) return;
    const pinned = info.type === 'playlist' ? !!info.pl.pinned : isPinned(info.type, info.key);
    mn.innerHTML = `<div class="mprev">${info.img}<div><b>${esc(info.title)}</b><span>${esc(info.sub)}</span></div></div><button data-c="play">Lire</button><button data-c="shuf">Lecture aléatoire</button><button data-c="next">Lire ensuite</button><button data-c="pin">${pinned ? 'Retirer de l’accueil' : 'Ajouter à l’accueil'}</button>${info.type === 'playlist' ? '<button data-c="folder">Déplacer dans un dossier…</button>' : ''}<button data-c="open">Ouvrir</button>`;
    mn.hidden = false;
    mn.onclick = e => {
      const b = e.target.closest('[data-c]'); if (!b) return; mn.hidden = true;
      const list = info.tracks();
      switch (b.dataset.c) {
        case 'play': if (info.ordered) { const vn = view.name; view.name = 'album'; playList(list, 0); view.name = vn; } else playList(list, 0); break;
        case 'shuf': playList(list, 0, true); break;
        case 'next': if (P.i < 0 || !P.queue.length) playList(list, 0); else { P.queue.splice(P.i + 1, 0, ...list); P.added += list.length; drawQueue(); toast(`${list.length} titres lus ensuite`); } break;
        case 'pin': if (info.type === 'playlist') { info.pl.pinned = !info.pl.pinned; savePL(); } else togglePin(info.type, info.key); toast(pinned ? 'Retiré de l’accueil' : 'Ajouté à l’accueil'); if (view.name === 'home') go('home', null, false); break;
        case 'folder': if (MMF.chooseFolder) MMF.chooseFolder(info.pl); break;
        case 'open': go(info.type, info.key); break;
      }
    };
  };
  document.addEventListener('touchstart', e => {
    clear(); if (!MMF.idle() || SEL.size || document.body.classList.contains('sel2')) return;
    const el = e.target.closest(SELQ); if (!el || e.target.closest('.qadd,.pbtn,[data-like],[data-more],.rsel,.rgrip')) return;
    const t = e.touches[0]; tx = t.clientX; ty = t.clientY;
    timer = setTimeout(() => { timer = 0; MMF.lpHold = true; fire(el); }, 480);
  }, { passive: true });
  document.addEventListener('touchmove', e => { if (!timer) return; const t = e.touches[0]; if (Math.abs(t.clientX - tx) > 10 || Math.abs(t.clientY - ty) > 10) clear(); }, { passive: true });
  const up = () => { clear(); if (MMF.lpHold) { MMF.lpHold = false; MMF.lpUntil = Date.now() + 450; } };
  document.addEventListener('touchend', up, { passive: true }); document.addEventListener('touchcancel', up, { passive: true });
  document.addEventListener('click', e => { if (Date.now() < MMF.lpUntil) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
});

/* ---- 4. gros titre qui rétrécit en haut quand on défile ---- */
MMF.run('titre', () => {
  document.body.insertAdjacentHTML('beforeend', '<div id="navt"></div>');
  const nav = $('#navt'), m = $('#main');
  const upd = () => {
    const h = $('#main .head h1, #main .greet, #main .hero h1');
    if (!h || document.body.classList.contains('ms')) return nav.classList.remove('on');
    nav.textContent = h.textContent; nav.classList.toggle('on', h.getBoundingClientRect().bottom < MMF.ST() + 40);
  };
  m.addEventListener('scroll', upd, { passive: true });
  MMF.after.push(upd);
  nav.addEventListener('click', () => m.scrollTo({ top: 0, behavior: 'smooth' }));
});

/* ---- 5. la pochette grandit depuis le mini-lecteur ---- */
MMF.run('pochette', () => {
  const t7 = window.toggleLyrics, ly = $('#lyrics');
  const geo = () => {
    const c = $('#nfCover'), mi = $('#npCover'); if (!c || !mi) return null;
    const a = mi.getBoundingClientRect(), b = c.getBoundingClientRect(); if (!a.width || !b.width) return null;
    return { c, dx: a.left + a.width / 2 - (b.left + b.width / 2), dy: a.top + a.height / 2 - (b.top + b.height / 2), s: a.width / b.width };
  };
  window.toggleLyrics = force => {
    const opening = force === undefined ? ly.hidden : !!force;
    if (opening) {
      const c0 = $('#nfCover'); if (c0 && c0.getAnimations) c0.getAnimations().forEach(a => a.cancel());
      ly.classList.add('hero'); t7(force);
      const g = geo(); if (g && g.c.animate) g.c.animate([{ transform: `translate(${g.dx}px,${g.dy}px) scale(${g.s})`, borderRadius: '10px' }, { transform: 'none', borderRadius: '14px' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1.05)' });
      setTimeout(() => { if (MMF.fit) MMF.fit($('#nfTitle')); }, 80);
    } else if (!ly.hidden && !ly.classList.contains('closing')) {
      if (ly.style.transform) ly.classList.remove('hero');
      else { ly.classList.add('hero'); const g = geo(); if (g && g.c.animate) g.c.animate([{ transform: 'none' }, { transform: `translate(${g.dx}px,${g.dy}px) scale(${g.s})` }], { duration: 300, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'forwards' }); }
      t7(force);
    } else t7(force);
  };
});

/* ---- 6. titres trop longs qui défilent ---- */
MMF.run('defilement', () => {
  MMF.fit = el => {
    if (!el) return; el.classList.remove('mq'); el.style.removeProperty('--mqd');
    requestAnimationFrame(() => {
      const over = el.scrollWidth - el.clientWidth;
      if (over > 4) { el.style.setProperty('--mqd', -(over + 14) + 'px'); el.style.setProperty('--mqt', (over / 28 + 3).toFixed(1) + 's'); el.classList.add('mq'); }
    });
  };
  const all = () => ['#npTitle', '#nfTitle'].forEach(s => MMF.fit($(s)));
  $('#audio').addEventListener('loadstart', () => setTimeout(all, 60));
  setTimeout(all, 1200);
});

/* ---- 7. index A-Z sur le côté + liste Morceaux ---- */
MMF.run('index', () => {
  const strip = document.createElement('div'); strip.id = 'az2'; strip.hidden = true; document.body.appendChild(strip);
  const bub = document.createElement('div'); bub.id = 'azb'; document.body.appendChild(bub);
  MMF.showStrip = (letters, jump) => { strip.innerHTML = letters.map(l => `<i>${l}</i>`).join(''); strip._l = letters; strip._j = jump; strip.hidden = !letters.length; document.body.classList.toggle('has-az', letters.length > 0); };
  MMF.hideStrip = () => { strip.hidden = true; document.body.classList.remove('has-az'); };
  let down = false, last = '';
  const at = e => {
    const r = strip.getBoundingClientRect(), l = strip._l || []; if (!l.length || !r.height) return;
    const i = Math.max(0, Math.min(l.length - 1, Math.floor((e.clientY - r.top) / r.height * l.length)));
    if (l[i] !== last) { last = l[i]; bub.textContent = last; bub.classList.add('on'); strip._j(last); }
  };
  strip.addEventListener('pointerdown', e => { down = true; last = ''; try { strip.setPointerCapture(e.pointerId); } catch { } at(e); });
  strip.addEventListener('pointermove', e => { if (down) at(e); });
  const end = () => { down = false; setTimeout(() => bub.classList.remove('on'), 250); };
  strip.addEventListener('pointerup', end); strip.addEventListener('pointercancel', end);
  MMF.before.push(() => MMF.hideStrip());
  MMF.after.push(name => {
    if (name !== 'artists' && name !== 'albums') return;
    const hs = $$('#main .letter'); if (!hs.length) return;
    MMF.showStrip(hs.map(h => h.textContent.trim()), l => { const el = document.getElementById('az-' + (l === '#' ? 'num' : l)); if (el) el.scrollIntoView({ block: 'start' }); });
  });

  VIEWS.songs = m => {
    m.innerHTML = head('Morceaux', '', `<input id="q" type="search" placeholder="Rechercher un titre, un artiste, un album…" autocomplete="off"><select id="sort">${opts({ title: 'Titre A-Z', artist: 'Artiste', added: 'Ajouts récents', year: 'Année', plays: 'Plus écoutés' }, CFG.sort)}</select>${playBtns}`) + '<div id="list" class="list"></div>';
    const box = $('#list'); let shown = 0, first = {};
    const more = () => { if (shown >= view.list.length) return; box.insertAdjacentHTML('beforeend', view.list.slice(shown, shown + 60).map((t, i) => rowHTML(t, shown + i)).join('')); shown += 60; markPlaying(); };
    const fill = () => { let n = 0; while (shown < view.list.length && n++ < 8 && m.scrollHeight - m.scrollTop - m.clientHeight < 900) more(); };
    const keyOf = t => CFG.sort === 'artist' ? t.artist : t.title;
    const index = () => {
      if ($('#q').value.trim() || (CFG.sort !== 'title' && CFG.sort !== 'artist')) return MMF.hideStrip();
      first = {}; view.list.forEach((t, i) => { const l = letterOf(keyOf(t)); if (!(l in first)) first[l] = i; });
      const ls = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter(l => l in first);
      MMF.showStrip(ls, l => { const idx = first[l]; while (shown <= idx) more(); const row = box.children[idx]; if (row) m.scrollTop += row.getBoundingClientRect().top - m.getBoundingClientRect().top - 60; });
    };
    const draw = () => {
      const q = norm($('#q').value).split(/\s+/).filter(Boolean);
      view.list = L.tracks.filter(t => q.every(w => t.n.includes(w))).sort(sorters[CFG.sort]);
      $('#cnt').textContent = view.list.length + ' titres';
      box.innerHTML = ''; shown = 0; m.scrollTop = 0; more(); fill(); index();
    };
    $('#q').oninput = draw;
    $('#sort').onchange = e => { CFG.sort = e.target.value; saveCfg(); draw(); };
    if (m._sc) m.removeEventListener('scroll', m._sc);
    m._sc = () => { if (view.name === 'songs') fill(); };
    m.addEventListener('scroll', m._sc, { passive: true });
    draw();
  };
});

/* ---- 8. double-tap sur la pochette = like ---- */
MMF.run('doubletap', () => {
  const cov = $('#nfCover'); if (!cov) return;
  let lt = 0;
  cov.addEventListener('pointerup', () => {
    const n = Date.now();
    if (n - lt < 320) {
      lt = 0; const t = P.queue[P.i];
      if (t && !likes.has(t.id)) toggleLike(t.id);
      const b = document.createElement('div'); b.className = 'hb'; b.innerHTML = ic('heart');
      b.style.left = (cov.offsetLeft + cov.offsetWidth / 2) + 'px'; b.style.top = (cov.offsetTop + cov.offsetHeight / 2) + 'px';
      cov.parentElement.appendChild(b); setTimeout(() => b.remove(), 900);
    } else lt = n;
  });
});

/* ---- 11. paroles : lignes lointaines floutées ---- */
MMF.run('paroles', () => {
  const lb = $('#lyrBody'); if (!lb) return;
  new MutationObserver(() => {
    const ps = [...lb.children], k = ps.findIndex(p => p.classList && p.classList.contains('on')); if (k < 0) return;
    ps.forEach((p, i) => { p.dataset.d = String(Math.min(4, Math.abs(i - k))); });
  }).observe(lb, { subtree: true, attributes: true, attributeFilter: ['class'] });
});

/* ---- 16. carte « Reprendre l'écoute » sur l'accueil ---- */
MMF.run('reprendre', () => {
  const _h = VIEWS.home;
  VIEWS.home = (m, a) => {
    _h(m, a);
    const t = P.queue[P.i], g = m.querySelector('.greet'); if (!t || !g) return;
    const d = audio.duration || t.duration || 0, p = d ? Math.min(100, (audio.currentTime || store.get('lastPos', 0)) / d * 100) : 0;
    g.insertAdjacentHTML('afterend', `<div class="resume" id="resume"><img src="${t.coverUrl}" alt=""><div class="rm"><small>REPRENDRE L’ÉCOUTE</small><b>${esc(t.title)}</b><span>${esc(t.artists.join(', '))}</span><i style="--p:${p}%"></i></div><button class="rp" aria-label="Lire">${ic(audio.paused ? 'play' : 'pause')}</button></div>`);
    $('#resume').onclick = e => {
      if (e.target.closest('.rp')) { $('#bPlay').click(); setTimeout(() => { const b = $('#resume .rp'); if (b) b.innerHTML = ic(audio.paused ? 'play' : 'pause'); }, 250); }
      else toggleLyrics(true);
    };
  };
});

/* ---- 14. téléchargements sur le téléphone ---- */
MMF.run('telechargements', () => {
  if (!window.caches) return;
  const API = MMF.API, OFF = new Set(); MMF.OFF = OFF;
  const cache = () => caches.open('mm-offline');
  const keyOf = id => `${API}/a/${id}`;
  cache().then(c => c.keys()).then(ks => ks.forEach(r => { const m = /\/a\/([a-z0-9]+)$/.exec(new URL(r.url).pathname); if (m) OFF.add(m[1]); })).catch(() => { });
  const netUrl = id => `${API}/a/${id}?k=${encodeURIComponent(MMF.key())}`;
  async function dlOne(t) {
    if (OFF.has(t.id)) return;
    const r = await fetch(netUrl(t.id)); if (!r.ok) { MMF.fails = (MMF.fails || 0) + 1; throw new Error('cloud ' + r.status); } MMF.fails = 0;
    await (await cache()).put(keyOf(t.id), r); OFF.add(t.id);
  }
  async function dlList(list) {
    const todo = list.filter(t => !OFF.has(t.id)); if (!todo.length) return toast('Déjà sur ton téléphone');
    MMF.fails = 0;
{ const day = new Date().toISOString().slice(0, 10), du = store.get('dlDay', null), used = du && du.d === day ? du.n : 0, room = Math.max(0, 250 - used);
if (!room) return toast('Limite du jour atteinte (cloud gratuit) : reprends demain après 01 h');
if (todo.length > room) { todo.length = room; toast(`${room} sons aujourd’hui (limite du cloud gratuit), la suite demain`); }
store.set('dlDay', { d: day, n: used + todo.length }); }
let est = null; try { est = await navigator.storage.estimate(); } catch { }
    const need = todo.reduce((s, t) => s + (t.duration || 200) * 16000, 0);
    if (est && est.quota && est.usage + need > est.quota * 0.9) return toast('Pas assez de place sur le téléphone');
    if (!$('#dlbar')) document.body.insertAdjacentHTML('beforeend', '<div id="dlbar"><span></span><div class="pg"><i></i></div></div>');
    const bar = $('#dlbar'), total = todo.length; bar.hidden = false; let done = 0, fail = 0;
    const work = async () => {
      while (todo.length && (MMF.fails || 0) < 5) {
        const t = todo.shift();
        try { await dlOne(t); } catch { fail++; }
        done++; bar.querySelector('span').textContent = `Téléchargement ${done}/${total}`; bar.querySelector('i').style.width = (done / total * 100) + '%';
      }
    };
    await Promise.all([work(), work()]);
    bar.hidden = true; if ((MMF.fails || 0) >= 5) return toast('Le cloud ne répond plus (plafond gratuit atteint ?) : réessaie après 01 h'); toast(fail ? `${total - fail} téléchargés, ${fail} en échec` : 'Téléchargé sur ton téléphone ✓');
  }
  async function dlRemove(list) { const c = await cache(); for (const t of list) { await c.delete(keyOf(t.id)); OFF.delete(t.id); } toast('Retiré du téléphone'); }
  MMF.dlList = dlList; MMF.dlRemove = dlRemove; MMF.dlAdd = (m, l) => addBtn(m, l);
const addBtn = (m, list) => {
    const tl = m.querySelector('.hero .tools, .head .tools'); if (!tl || !list.length) return;
    tl.insertAdjacentHTML('beforeend', '<button class="btn alt" id="dlBtn2"></button>');
    const b = $('#dlBtn2'), all = () => list.every(t => OFF.has(t.id)), paint = () => { b.textContent = all() ? '✓ Sur le téléphone' : '⬇ Télécharger'; };
    paint();
    b.onclick = async () => {
      if (all()) { if (await ask('Retirer ces sons du téléphone ?', null, true)) { await dlRemove(list); paint(); } }
      else { b.disabled = true; await dlList(list); b.disabled = false; paint(); }
    };
  };
  const wrap = (name, getList) => { const f = VIEWS[name]; VIEWS[name] = (m, a) => { f(m, a); addBtn(m, getList(a)); }; };
  wrap('album', a => (L.albumMap.get(a) || { tracks: [] }).tracks);
  wrap('playlist', a => { const p = PL.find(q => q.id === a); return p ? p.tracks.map(id => L.byId.get(id)).filter(Boolean) : []; });
  wrap('likes', () => [...likes].map(id => L.byId.get(id)).filter(Boolean));
  const _om = openMenu;
  openMenu = function (t, x, y) {
    _om(t, x, y); const mn = $('#menu'); if (!t || mn.hidden) return;
    mn.insertAdjacentHTML('beforeend', `<hr><button data-m3="dl">${OFF.has(t.id) ? 'Retirer du téléphone' : 'Télécharger sur le téléphone'}</button>`);
    const prev = mn.onclick;
    mn.onclick = async ev => { const b = ev.target.closest('[data-m3]'); if (!b) return prev && prev(ev); mn.hidden = true; if (OFF.has(t.id)) await dlRemove([t]); else await dlList([t]); };
  };
  const _s = VIEWS.settings;
  VIEWS.settings = m => {
    _s(m); const pn = m.querySelector('.spanel'); if (!pn) return;
    pn.insertAdjacentHTML('beforeend', `<h2>Téléchargements</h2>${lrow(OFF.size + ' son' + (OFF.size > 1 ? 's' : '') + ' sur le téléphone', '<span id="dlSize">…</span>', '<button class="btn sm alt danger" id="dlClear">Tout supprimer</button>')}`);
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { const el = $('#dlSize'); if (el) el.textContent = `Espace utilisé par l’appli : ${(e.usage / 1048576).toFixed(0)} Mo sur ${(e.quota / 1073741824).toFixed(1)} Go disponibles`; });
    $('#dlClear').onclick = async () => { if (await ask('Supprimer tous les sons téléchargés ?', null, true)) { const c = await cache(); for (const k of await c.keys()) await c.delete(k); OFF.clear(); toast('Téléchargements supprimés'); go('settings', null, false); } };
  };
});

/* ---- 15. file d'attente : vider, enregistrer, glisser pour retirer ---- */
MMF.run('file', () => {
  const qc = $('#qClose'); if (!qc) return;
  qc.insertAdjacentHTML('beforebegin', '<div class="qact"><button class="btn sm alt" id="qClear">Vider</button><button class="btn sm alt" id="qSave">En playlist</button></div>');
  $('#qClear').onclick = () => { if (P.i < 0) return; P.queue.splice(P.i + 1); P.added = 0; drawQueue(); toast('File vidée'); };
  $('#qSave').onclick = async () => {
    if (!P.queue.length) return;
    const n = await ask('Nom de la playlist', 'File d’attente');
    if (n) { PL.push({ id: uid(), name: n, tracks: P.queue.map(t => t.id), pinned: false, created: Date.now() }); savePL(); toast(`Playlist « ${n} » créée`); }
  };
  const qb = $('#qBody'); let row = null, sx = 0, sy = 0, dx = 0, mode = 0;
  qb.addEventListener('touchstart', e => {
    const r = e.target.closest('.qrow:not(.cur)');
    if (!r || e.target.closest('.grip')) { row = null; return; }
    const t = e.touches[0]; row = r; sx = t.clientX; sy = t.clientY; dx = 0; mode = 0;
  }, { passive: true });
  qb.addEventListener('touchmove', e => {
    if (!row) return;
    const t = e.touches[0]; dx = t.clientX - sx; const dy = t.clientY - sy;
    if (!mode) { if (dx < -12 && Math.abs(dx) > Math.abs(dy) * 1.6) mode = 1; else if (Math.abs(dy) > 10 || dx > 12) { row = null; return; } else return; }
    e.preventDefault(); row.style.transform = `translateX(${Math.min(0, dx)}px)`; row.style.opacity = String(1 - Math.min(1, -dx / 260));
  }, { passive: false });
  qb.addEventListener('touchend', () => {
    if (!row || mode !== 1) { row = null; return; }
    const r = row; row = null; r.style.transition = 'transform .2s,opacity .2s';
    if (dx < -90) { r.style.transform = 'translateX(-110%)'; r.style.opacity = '0'; setTimeout(() => { const b = r.querySelector('[data-qdel]'); if (b) b.click(); }, 180); }
    else { r.style.transform = ''; r.style.opacity = ''; setTimeout(() => { r.style.transition = ''; }, 220); }
  });
});

/* ---- 17. sélection multiple ---- */
MMF.run('selection', () => {
  MMF.before.push(() => { if (SEL.size) { SEL.clear(); markSel(); } document.body.classList.remove('sel2'); });
  MMF.after.push(() => {
    const tl = $('#main .head .tools, #main .hero .tools');
    if (!tl || !$('#main .row[data-id]')) return;
    tl.insertAdjacentHTML('beforeend', '<button class="btn alt sm" id="selMode2">Sélectionner</button>');
    $('#selMode2').onclick = () => {
      const on = document.body.classList.toggle('sel2'); $('#selMode2').textContent = on ? 'Terminer' : 'Sélectionner';
      if (!on) { SEL.clear(); markSel(); }
    };
  });
  document.addEventListener('click', e => {
    if (!document.body.classList.contains('sel2')) return;
    const row = e.target.closest('#main .row[data-id]'); if (!row || e.target.closest('[data-more],[data-like]')) return;
    e.stopImmediatePropagation(); e.preventDefault(); toggleSel(row.dataset.id);
  }, true);
});

/* ---- 18. playlists : réorganiser + dossiers ---- */
MMF.run('playlists', () => {
  const _p = VIEWS.playlist;
  VIEWS.playlist = (m, id) => {
    _p(m, id);
    const p = PL.find(q => q.id === id); if (!p || p.smart) return;
    const tl = m.querySelector('.hero .tools'); if (!tl) return;
    tl.insertAdjacentHTML('beforeend', '<button class="btn alt" id="plEdit">Réorganiser</button>');
    $('#plEdit').onclick = () => {
      const list = m.querySelector('.list'); if (!list) return;
      const on = !list.classList.contains('plsort');
      list.classList.toggle('plsort', on);
      if (on) list.querySelectorAll('.row').forEach(r => r.insertAdjacentHTML('beforeend', '<span class="rgrip">≡</span>'));
      else {
        list.querySelectorAll('.rgrip').forEach(g => g.remove());
        const ids = [...list.querySelectorAll('.row[data-id]')].map(r => r.dataset.id);
        p.tracks = [...ids, ...p.tracks.filter(x => !ids.includes(x))]; savePL(); toast('Ordre enregistré');
      }
      $('#plEdit').textContent = on ? 'Terminer' : 'Réorganiser';
    };
  };
  let drag = null; const main = $('#main');
  main.addEventListener('pointerdown', e => { const g = e.target.closest('.rgrip'); if (!g) return; drag = g.closest('.row'); drag.classList.add('drag'); try { g.setPointerCapture(e.pointerId); } catch { } e.preventDefault(); });
  main.addEventListener('pointermove', e => {
    if (!drag) return;
    const el = document.elementFromPoint(e.clientX, e.clientY), over = el && el.closest('.list.plsort .row');
    if (over && over !== drag) { const r = over.getBoundingClientRect(); over.parentNode.insertBefore(drag, e.clientY < r.top + r.height / 2 ? over : over.nextSibling); }
  });
  const end = () => { if (drag) { drag.classList.remove('drag'); drag = null; } };
  main.addEventListener('pointerup', end); main.addEventListener('pointercancel', end);
  main.addEventListener('click', e => { if (e.target.closest('.list.plsort .row') && !e.target.closest('[data-more]')) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  const ef = () => store.get('emptyFolders', []);
  const names = () => [...new Set([...PL.map(p => p.folder).filter(Boolean), ...ef()])].sort((a, b) => norm(a).localeCompare(norm(b)));
  const pcard = p => `<div class="card" data-pl="${p.id}">${plCover(p)}<div class="t1">${p.pinned ? ic('pin') + ' ' : ''}${p.smart ? ic('spark') + ' ' : ''}${esc(p.name)}</div><div class="t2">${p.smart ? 'Intelligente · ' : ''}${p.tracks.length} titre${p.tracks.length > 1 ? 's' : ''}</div></div>`;
  const fcard = f => { const ps = PL.filter(p => p.folder === f); return `<div class="card" data-fold="${esc(f)}">${ps.length ? plCover({ tracks: ps.flatMap(p => p.tracks).slice(0, 60) }) : `<div class="mosaic empty">${ic('queue')}</div>`}<div class="t1">Dossier · ${esc(f)}</div><div class="t2">${ps.length} playlist${ps.length > 1 ? 's' : ''}</div></div>`; };
  VIEWS.playlists = m => {
    refreshSmart();
    const fs = names(), free = PL.filter(p => !p.folder).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.created - a.created);
    m.innerHTML = head('Playlists', PL.length + ' playlist' + (PL.length > 1 ? 's' : ''), `<button class="btn" id="newPl">+ Playlist</button><button class="btn alt" id="newSmart">${ic('spark')} Intelligente</button><button class="btn alt" id="newFold">+ Dossier</button>`)
      + ((fs.length || free.length) ? `<div class="grid">${fs.map(fcard).join('')}${free.map(pcard).join('')}</div>` : '<p class="t2">Aucune playlist. Crée-en une avec le bouton +.</p>');
    $('#newPl').onclick = async () => { const n = await ask('Nom de la playlist'); if (n) { PL.push({ id: uid(), name: n, tracks: [], pinned: false, created: Date.now() }); savePL(); go('playlists', null, false); } };
    $('#newSmart').onclick = () => smartEdit(null);
    $('#newFold').onclick = async () => { const n = await ask('Nom du dossier'); if (n) { const e = ef(); if (!e.includes(n)) { e.push(n); store.set('emptyFolders', e); } go('folder', n); } };
  };
  VIEWS.folder = (m, name) => {
    const ps = PL.filter(p => p.folder === name);
    m.innerHTML = '<button class="back">‹ Retour</button>' + head(name, ps.length + ' playlist' + (ps.length > 1 ? 's' : ''), '<button class="btn alt" id="fRen">Renommer</button><button class="btn alt danger" id="fDel">Supprimer le dossier</button>')
      + (ps.length ? `<div class="grid">${ps.map(pcard).join('')}</div>` : '<p class="t2">Dossier vide. Appuie longuement sur une playlist pour la déplacer ici.</p>');
    $('#fRen').onclick = async () => { const n = await ask('Nouveau nom', name); if (!n) return; PL.forEach(p => { if (p.folder === name) p.folder = n; }); store.set('emptyFolders', ef().map(x => x === name ? n : x)); savePL(); go('folder', n, false); };
    $('#fDel').onclick = async () => { if (!await ask(`Supprimer le dossier « ${name} » ? (les playlists restent)`, null, true)) return; PL.forEach(p => { if (p.folder === name) delete p.folder; }); store.set('emptyFolders', ef().filter(x => x !== name)); savePL(); hist = []; go('playlists', null, false); };
  };
  main.addEventListener('click', e => { const f = e.target.closest('[data-fold]'); if (f) { e.stopImmediatePropagation(); go('folder', f.dataset.fold); } }, true);
  MMF.chooseFolder = pl => {
    const mn = $('#menu'), fs = names();
    mn.innerHTML = `<div class="mt">Déplacer « ${esc(pl.name)} »</div>${pl.folder ? '<button data-f="">Sortir du dossier</button>' : ''}${fs.map(f => `<button data-f="${esc(f)}">${esc(f)}${pl.folder === f ? ' ✓' : ''}</button>`).join('')}<button data-f="__new">+ Nouveau dossier…</button>`;
    mn.hidden = false;
    mn.onclick = async e => {
      const b = e.target.closest('[data-f]'); if (!b) return; mn.hidden = true;
      let f = b.dataset.f;
      if (f === '__new') { f = await ask('Nom du dossier'); if (!f) return; }
      if (f) pl.folder = f; else delete pl.folder;
      savePL(); toast(f ? `Déplacée dans « ${f} »` : 'Sortie du dossier');
      if (view.name === 'playlists' || view.name === 'folder') go(view.name, view.arg, false);
    };
  };
});

/* ---- 19. recherches récentes ---- */
MMF.run('recherches', () => {
  const H = () => store.get('shist', []);
  const _s = VIEWS.search;
  VIEWS.search = (m, q) => {
    _s(m, q);
    if ((q || '').trim()) return;
    const p = m.querySelector('p.t2'); if (p) p.textContent = 'Tape un titre, un artiste, un album ou une playlist.';
    const h = H(); if (!h.length) return;
    m.insertAdjacentHTML('beforeend', `<h2>Recherches récentes<button class="seeall" id="shClr">Effacer</button></h2><div class="chips">${h.map(x => `<button class="chip" data-sh="${esc(x)}">${esc(x)}</button>`).join('')}</div>`);
    $('#shClr').onclick = () => { store.set('shist', []); go('search', '', false); };
  };
  $('#main').addEventListener('click', e => {
    const c = e.target.closest('[data-sh]'); if (!c) return;
    e.stopImmediatePropagation(); const g = $('#gq'); g.value = c.dataset.sh; g.dispatchEvent(new Event('input')); g.focus();
  }, true);
  let tm = 0;
  $('#gq').addEventListener('input', e => {
    clearTimeout(tm); const v = e.target.value.trim(); if (v.length < 2) return;
    tm = setTimeout(() => { const h = H().filter(x => x !== v); h.unshift(v); store.set('shist', h.slice(0, 12)); }, 1800);
  });
});
/* ---- 20. reprise exacte de la position + téléchargements artiste / bibliothèque ---- */
MMF.run('position', () => {
const save = () => {
try {
if (!P.queue[P.i] || !audio.getAttribute('src') || audio.readyState < 1) return;
const c = audio.currentTime, d = audio.duration;
if (!(c > 1) || !isFinite(d) || c > d - 1) return;
store.set('lastPos', c);
} catch { }
};
let tick = 0;
audio.addEventListener('timeupdate', () => { if (Date.now() - tick > 2000) { tick = Date.now(); save(); } });
['pause', 'seeked'].forEach(e => audio.addEventListener(e, save));
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);

let want = null, tries = 0, to = 0;
const arm = () => {
const l = store.get('last', null), p = +store.get('lastPos', 0) || 0;
want = (l && p > 1) ? p : null; tries = 0;
};
const apply = () => {
if (want == null) return;
const d = audio.duration; if (!isFinite(d) || d < 2) return;
const p = Math.min(want, d - 1);
if (Math.abs(audio.currentTime - p) < 1.5) { want = null; return; }
if (++tries > 6) { want = null; return; }
try { audio.currentTime = p; } catch { }
};
audio.addEventListener('loadstart', arm);
audio.addEventListener('play', () => { clearTimeout(to); if (want != null) to = setTimeout(() => { want = null; }, 12000); });
['loadedmetadata', 'canplay', 'playing'].forEach(e => audio.addEventListener(e, apply));
if (audio.getAttribute('src')) arm();

const paintResume = () => {
const r = $('#resume'); if (!r) return;
const t = P.queue[P.i]; if (!t) return;
let d = audio.duration; if (!isFinite(d) || d <= 0) { d = +t.duration || 0; if (d > 10000) d /= 1000; }
const c = audio.currentTime > 1 ? audio.currentTime : (+store.get('lastPos', 0) || 0);
const p = d ? Math.max(0, Math.min(100, c / d * 100)) : 0;
const i = r.querySelector('i'); if (i) i.style.setProperty('--p', p + '%');
const b = r.querySelector('.rp'); if (b) b.innerHTML = ic(audio.paused ? 'play' : 'pause');
};
const _h2 = VIEWS.home;
VIEWS.home = (m, a) => { _h2(m, a); paintResume(); };
let rt = 0;
audio.addEventListener('timeupdate', () => { if (Date.now() - rt > 1000) { rt = Date.now(); paintResume(); } });
['loadedmetadata', 'play', 'pause', 'seeked'].forEach(e => audio.addEventListener(e, paintResume));
});

MMF.run('telechargements2', () => {
if (!MMF.dlList) return;
const _a = VIEWS.artist;
VIEWS.artist = (m, key) => { _a(m, key); const x = L.artistMap.get(key); if (x && MMF.dlAdd) MMF.dlAdd(m, x.tracks); };
const _s3 = VIEWS.settings;
VIEWS.settings = m => {
_s3(m);
const clr = $('#dlClear'); if (!clr) return;
const row = clr.closest('.setrow');
const todo = L.tracks.filter(t => !MMF.OFF.has(t.id));
const gb = todo.reduce((s, t) => s + (t.duration || 200) * 16000, 0) / 1073741824;
const html = lrow('Télécharger toute la bibliothèque', todo.length ? `${todo.length} son${todo.length > 1 ? 's' : ''} à télécharger · environ ${gb.toFixed(1)} Go` : 'Tout est déjà sur ton téléphone', todo.length ? '<button class="btn sm alt" id="dlAll">Télécharger</button>' : '');
if (row) row.insertAdjacentHTML('afterend', html); else { const pn = m.querySelector('.spanel'); if (pn) pn.insertAdjacentHTML('beforeend', html); }
const b = $('#dlAll'); if (!b) return;
b.onclick = async () => {
if (!await ask(`Télécharger ${todo.length} sons (environ ${gb.toFixed(1)} Go, 250 par jour max : cloud gratuit) ? Reste sur l’appli, en Wi-Fi de préférence.`, null, true)) return;
let lock = null; try { lock = await navigator.wakeLock.request('screen'); } catch { }
b.disabled = true; await MMF.dlList(todo.slice());
try { lock && lock.release(); } catch { }
go('settings', null, false);
};
};
});
/* ---- 21. pastille « téléchargé » devant le nom de l'artiste ---- */
MMF.run('pastille', () => {
if (!MMF.OFF) return;
const SVG = '<svg class="dlmk" viewBox="0 0 16 16" aria-label="Téléchargé"><circle cx="8" cy="8" r="7.5"/><path d="M8 4v5.2M5.7 7.2L8 9.5l2.3-2.3M5.4 11.6h5.2"/></svg>';
const main = $('#main'); if (!main) return;
let q = 0, obs = null;
const paint = () => {
main.querySelectorAll('.row[data-id]').forEach(r => {
const has = r.querySelector('.dlmk'), on = MMF.OFF.has(r.dataset.id);
if (on && !has) { const l = r.querySelector('.t2') || r.querySelector('.t1'); if (l) l.insertAdjacentHTML('afterbegin', SVG); }
else if (!on && has) has.remove();
});
};
const run = () => { q = 0; obs.disconnect(); try { paint(); } catch { } obs.observe(main, { childList: true, subtree: true }); };
const sched = () => { if (!q) q = requestAnimationFrame(run); };
obs = new MutationObserver(sched);
obs.observe(main, { childList: true, subtree: true });
['add', 'delete', 'clear'].forEach(k => { const f = Set.prototype[k]; MMF.OFF[k] = function (...a) { const r = f.apply(this, a); sched(); return r; }; });
sched();
});
/* ---- 22. bulle des onglets bien placée + pages qui ne sautent plus ---- */
MMF.run('pilule', () => {
const place = () => {
const b = $('#tabs button.on'), p = $('#tabPill');
if (b && p && b.offsetWidth) { p.style.width = b.offsetWidth + 'px'; p.style.transform = `translateX(${b.offsetLeft}px)`; }
};
MMF.after.push(place);
addEventListener('resize', place); addEventListener('orientationchange', place);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
setTimeout(place, 300); setTimeout(place, 1200);
});
MMF.run('stable', () => {
const g = go;
go = (name, arg, push) => {
const m = $('#main');
if (m) m.classList.toggle('nr', !!MMF.goBack || (view.name === name && view.arg == arg));
return g(name, arg, push);
};
const b0 = back;
back = function () { MMF.goBack = true; try { return b0.apply(this, arguments); } finally { MMF.goBack = false; } };
});
/* ---- 23. écran immobile : le document ne doit jamais bouger ---- */
MMF.run('immobile', () => {
const fix = () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); const d = document.scrollingElement; if (d && d.scrollTop) d.scrollTop = 0; };
addEventListener('scroll', fix, { passive: true });
document.addEventListener('touchend', () => setTimeout(fix, 0), { passive: true });
});
/* ---- 24. vrai aléatoire intelligent : tour complet mémorisé + espacement ---- */
MMF.run('aleatoire', () => {
const KEY = 'bag';
let bag = new Set(store.get(KEY, []));
let t0 = 0;
const saveBag = () => { clearTimeout(t0); t0 = setTimeout(() => { try { store.set(KEY, [...bag]); } catch { } }, 2000); };
const eligible = () => L.tracks.filter(t => !t.trashed && !(CFG.shuffleNoInterludes && t.interlude));
const prune = () => { let ch = false; for (const id of bag) if (!L.byId.has(id)) { bag.delete(id); ch = true; } if (ch) saveBag(); };
const mark = id => {
if (!id || bag.has(id)) return;
bag.add(id);
const el = eligible();
if (bag.size >= el.length && el.every(t => bag.has(t.id))) bag.clear();
saveBag();
};
audio.addEventListener('loadstart', () => { const t = P.queue[P.i]; if (t) mark(t.id); });

const key = t => norm(t.artist);
const order = items => {
const skipsOn = CFG.skipLearn && typeof skips !== 'undefined' && typeof plays !== 'undefined';
const keyed = items.map(t => [skipsOn ? Math.pow(Math.random(), 1 + Math.max(0, (skips[t.id] || 0) - (plays[t.id] || 0) * 0.5)) : Math.random(), t]);
keyed.sort((x, y) => y[0] - x[0]);
return keyed.map(z => z[1]);
};
const spread = items => {
const pool = order(items), out = [];
if (pool.length < 3) return pool;
const nArt = new Set(pool.map(key)).size, nAlb = new Set(pool.map(t => t.albumKey || t.id)).size;
const gapA = Math.max(1, Math.min(10, Math.floor(nArt / 4)));
const gapB = Math.max(0, Math.min(12, Math.floor(nAlb / 3)));
const ra = [], rb = [];
const okA = t => !ra.includes(key(t));
const okB = t => !t.albumKey || !rb.includes(t.albumKey);
while (pool.length) {
let i = -1; const lim = Math.min(pool.length, 80);
for (let k = 0; k < lim; k++) if (okA(pool[k]) && okB(pool[k])) { i = k; break; }
if (i < 0) for (let k = 0; k < pool.length; k++) if (okA(pool[k])) { i = k; break; }
if (i < 0) i = 0;
const t = pool.splice(i, 1)[0];
out.push(t); ra.push(key(t)); if (ra.length > gapA) ra.shift();
if (t.albumKey) { rb.push(t.albumKey); if (rb.length > gapB) rb.shift(); }
}
return out;
};
/* tour par artiste : chaque artiste passe une fois avant qu'un artiste ne repasse */
const mainArtist = t => norm((t.artists && t.artists[0]) || t.artist || '');
const build = (items, universe) => {
if (!items.length) return [];
const tot = new Map(), got = new Map(), by = new Map();
for (const t of universe) { const k = mainArtist(t); tot.set(k, (tot.get(k) || 0) + 1); if (bag.has(t.id)) got.set(k, (got.get(k) || 0) + 1); }
for (const t of items) { const k = mainArtist(t); if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
const pl = typeof plays !== 'undefined' ? plays : {}, sk = typeof skips !== 'undefined' ? skips : {};
const w = t => (pl[t.id] || 0) + (CFG.skipLearn ? Math.max(0, (sk[t.id] || 0) - (pl[t.id] || 0) * 0.5) : 0) + Math.random() * 0.9;
const lists = [...by.entries()].map(([k, ts]) => ({ k, ts: ts.map(t => [w(t), t]).sort((x, y) => x[0] - y[0]).map(z => z[1]), r: (got.get(k) || 0) / (tot.get(k) || 1), s: 0 }));
const out = []; let last = null;
while (lists.length) {
for (const l of lists) l.s = l.r + Math.random() * 0.35;
lists.sort((x, y) => x.s - y.s);
if (lists.length > 1 && lists[0].k === last) { const z = lists[0]; lists[0] = lists[1]; lists[1] = z; }
for (const l of lists) out.push(l.ts.shift());
last = lists[lists.length - 1].k;
for (let i = lists.length - 1; i >= 0; i--) if (!lists[i].ts.length) lists.splice(i, 1);
}
return out;
};
smartShuffle = function (arr) {
let a = arr.filter(t => !(CFG.shuffleNoInterludes && t.interlude));
if (!a.length) a = arr.slice();
if (a.length <= 150) return build(a, a);
prune();
let fresh = a.filter(t => !bag.has(t.id));
if (!fresh.length) { a.forEach(t => bag.delete(t.id)); saveBag(); fresh = a.slice(); }
const seen = a.filter(t => bag.has(t.id));
return [...build(fresh, a), ...build(seen, a)];
};

const _s4 = VIEWS.settings;
VIEWS.settings = m => {
_s4(m);
const pn = m.querySelector('.spanel'); if (!pn) return;
const total = eligible().length, done = [...bag].filter(id => L.byId.has(id)).length;
pn.insertAdjacentHTML('beforeend', lrow('Aléatoire intelligent', `${done} son${done > 1 ? 's' : ''} déjà passé${done > 1 ? 's' : ''} sur ${total} dans ce tour`, '<button class="btn sm alt" id="bagReset">Nouveau tour</button>'));
$('#bagReset').onclick = () => { bag.clear(); saveBag(); toast('Nouveau tour : tout peut ressortir'); go('settings', null, false); };
};
});
/* ---- 25. écran calme (pas de saut au redessin) + choix de l'icône ---- */
MMF.run('calme', () => {
const m = $('#main'); if (!m) return;
let lastTop = 0, inGo = false;
m.addEventListener('scroll', () => { lastTop = m.scrollTop; }, { passive: true });
const g = go;
go = (name, arg, push) => {
const same = !!view && view.name === name && view.arg == arg && m.childElementCount > 0;
const st = m.scrollTop;
clearTimeout(m._at);
m.classList.toggle('anim', !same && !MMF.goBack);
if (!same) m._at = setTimeout(() => m.classList.remove('anim'), 900);
inGo = true;
try { return g(name, arg, push); }
finally {
inGo = false;
if (same) { m.scrollTop = st; requestAnimationFrame(() => { m.scrollTop = st; }); } else lastTop = 0;
}
};
new MutationObserver(() => { if (!inGo && lastTop > 40 && m.scrollTop < lastTop - 40) m.scrollTop = lastTop; }).observe(m, { childList: true });
});
MMF.run('icone', () => {
const NAMES = ['Océan', 'Aurore', 'Braise', 'Forêt', 'Nuit', 'Mono'];
const folder = () => new URL('.', location.href).href;
const _s5 = VIEWS.settings;
VIEWS.settings = m => {
_s5(m);
const pn = m.querySelector('.spanel'); if (!pn) return;
pn.insertAdjacentHTML('beforeend', `<h2>Icône de l’appli</h2><div class="icoGrid">${NAMES.map((n, i) => `<button class="icoBtn" data-ico="${i + 1}"><img src="icons/ico-${i + 1}.png" alt=""><span>${n}</span></button>`).join('')}</div>`);
pn.querySelectorAll('.icoBtn').forEach(b => {
b.onclick = async () => {
const n = +b.dataset.ico, url = folder() + 'icone-' + n + '.html';
if (!await ask(`Icône « ${NAMES[n - 1]} » : iOS ne change l’icône qu’à l’ajout sur l’écran d’accueil. Je copie le lien. Ouvre-le dans Safari, puis Partager > Sur l’écran d’accueil, et supprime l’ancienne icône.`, null, true)) return;
try { await navigator.clipboard.writeText(url); toast('Lien copié : colle-le dans Safari'); } catch { toast(url); }
};
});
};
});
/* ---- 26. appuis sans tremblement + diagnostic d'affichage ---- */
MMF.run('appui', () => {
let sy = 0, sx = 0, armed = false;
document.addEventListener('touchstart', e => { const t = e.touches[0]; if (!t) return; sy = t.clientY; sx = t.clientX; armed = false; }, { capture: true, passive: true });
document.addEventListener('touchmove', e => {
if (armed) return;
const t = e.touches[0]; if (!t) return;
if (Math.abs(t.clientY - sy) < 18 && Math.abs(t.clientX - sx) < 18) { e.stopImmediatePropagation(); return; }
armed = true;
}, { capture: true, passive: true });
});
MMF.run('diag', () => {
let box = null, iv = 0;
const probe = css => { const p = document.createElement('div'); p.style.cssText = css; document.body.appendChild(p); const r = p.getBoundingClientRect(), cs = getComputedStyle(p); const out = { h: Math.round(r.height), pb: parseFloat(cs.paddingBottom) || 0 }; p.remove(); return out; };
const rect = s => { const e = $(s); if (!e) return s + ' : absent'; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return `${s} : haut ${Math.round(r.top)} bas ${Math.round(r.bottom)} h ${Math.round(r.height)} ${c.position}${e.hidden ? ' (caché)' : ''}`; };
const lines = () => {
const v = window.visualViewport, d = document.documentElement;
const fx = probe('position:fixed;left:0;top:0;bottom:0;width:1px;visibility:hidden');
const sb = probe('position:fixed;left:0;bottom:0;width:1px;height:0;padding-bottom:env(safe-area-inset-bottom);visibility:hidden');
return [
`innerHeight ${innerHeight}  visualVP ${v ? Math.round(v.height) : '-'}  screen ${screen.height}`,
`doc client ${d.clientHeight}  scroll ${d.scrollHeight}  scrollY ${Math.round(scrollY)}`,
`fixe haut-bas : ${fx.h}  | marge sûre bas : ${sb.pb}`,
`standalone ${navigator.standalone}`,
rect('body'), rect('#main'), rect('#tabs'), rect('#player'), rect('#lyrics'), rect('#focus'),
`main scrollTop ${$('#main') ? Math.round($('#main').scrollTop) : '-'}`
].join('\n');
};
const toggle = () => {
if (box) { clearInterval(iv); box.remove(); box = null; return; }
box = document.createElement('pre');
box.style.cssText = 'position:fixed;left:6px;right:6px;top:60px;z-index:99999;margin:0;padding:8px;font:11px/1.35 ui-monospace,Menlo,monospace;color:#7CFC00;background:rgba(0,0,0,.78);border-radius:8px;pointer-events:none;white-space:pre-wrap';
document.body.appendChild(box);
const upd = () => { try { box.textContent = lines(); } catch (e) { box.textContent = String(e); } };
upd(); iv = setInterval(upd, 600);
};
const _s6 = VIEWS.settings;
VIEWS.settings = m => {
_s6(m);
const pn = m.querySelector('.spanel'); if (!pn) return;
pn.insertAdjacentHTML('beforeend', lrow('Diagnostic d’affichage', 'Mesures à l’écran, pour me les envoyer en capture', '<button class="btn sm alt" id="diagBtn">Afficher / masquer</button>'));
$('#diagBtn').onclick = toggle;
};
});
/* ---- 27. index A-Z repéré pour être masqué sous le lecteur ---- */
MMF.run('azidx', () => {
const tag = () => {
for (const e of document.querySelectorAll('body > *')) {
if (e.classList.contains('azIdx')) continue;
const t = (e.textContent || '').replace(/\s+/g, '');
if (t.length < 40 && /^#?ABCDEFGHIJKLMNOPQRSTUVWXYZ/.test(t)) e.classList.add('azIdx');
}
};
new MutationObserver(tag).observe(document.body, { childList: true });
tag(); setInterval(tag, 2000);
});
/* ---- 28. journal technique : redessins, reprise, stockage ---- */
MMF.run('journal', () => {
const C = { go: 0, sc: 0, vv: 0, rz: 0, mut: 0 }, LOG = [];
const hms = () => new Date().toTimeString().slice(0, 8);
const who = () => {
try {
return (new Error().stack || '').split('\n').slice(2, 5).map(s => { const m = /^(?:(\S+?)@)?.*?([\w-]+\.js)(?:\?[^:]*)?:(\d+):\d+/.exec(s.trim()); return m ? `${m[1] || '?'}@${m[2]}:${m[3]}` : '?'; }).join(' < ');
} catch { return ''; }
};
const g = go;
go = (name, arg, push) => {
C.go++;
LOG.unshift(`${hms()} ${name}${arg ? ':' + String(arg).slice(0, 8) : ''} ${push === false ? 'sans-hist' : ''} <- ${who()}`);
if (LOG.length > 7) LOG.length = 7;
return g(name, arg, push);
};
addEventListener('scroll', () => { C.sc++; }, { passive: true });
if (window.visualViewport) { visualViewport.addEventListener('scroll', () => { C.vv++; }); visualViewport.addEventListener('resize', () => { C.rz++; }); }
const mm = $('#main'); if (mm) new MutationObserver(() => { C.mut++; }).observe(mm, { childList: true });
const kb = () => { let n = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || '').length; } } catch { } return Math.round(n / 1024); };
const writable = () => { try { localStorage.setItem('__t', 'x'.repeat(4000)); localStorage.removeItem('__t'); return 'oui'; } catch { return 'NON (plein)'; } };
const text = () => {
const l = store.get('last', null), t = P.queue[P.i];
return [
`redessins : go ${C.go} | scroll page ${C.sc} | vv-scroll ${C.vv} | vv-resize ${C.rz} | main remplacé ${C.mut}`,
...LOG,
`reprise : lastPos ${Math.round(+store.get('lastPos', 0) || 0)} s | last ${l ? l.id : '-'} (${l && l.list ? l.list.length : 0}) | file ${t ? t.id : '-'}`,
`lecteur : ${Math.round(audio.currentTime)} s sur ${isFinite(audio.duration) ? Math.round(audio.duration) : '?'} | état ${audio.readyState} | src ${audio.getAttribute('src') ? 'oui' : 'non'} | pause ${audio.paused}`,
`stockage : ${kb()} Ko | écriture ${writable()}`
, ...(MMF.extra ? MMF.extra() : [])
].join('\n');
};
let box = null, iv = 0;
const toggle = () => {
if (box) { clearInterval(iv); box.remove(); box = null; return; }
box = document.createElement('pre');
box.style.cssText = 'position:fixed;left:6px;right:6px;bottom:90px;z-index:99999;margin:0;padding:8px;font:10px/1.35 ui-monospace,Menlo,monospace;color:#ffd24a;background:rgba(0,0,0,.82);border-radius:8px;pointer-events:none;white-space:pre-wrap;word-break:break-all';
document.body.appendChild(box);
const upd = () => { try { box.textContent = text(); } catch (e) { box.textContent = String(e); } };
upd(); iv = setInterval(upd, 500);
};
const _s7 = VIEWS.settings;
VIEWS.settings = m => {
_s7(m);
const pn = m.querySelector('.spanel'); if (!pn) return;
pn.insertAdjacentHTML('beforeend', lrow('Journal technique', 'Redessins, reprise, stockage : à envoyer en capture', '<button class="btn sm alt" id="jrnBtn">Afficher / masquer</button>'));
$('#jrnBtn').onclick = toggle;
};
});
/* ---- 29. carte « Reprendre » à jour, reprise PC fiable, appuis sans saut ---- */
MMF.run('carte', () => {
const dur = t => { let d = +t.duration || 0; if (d > 10000) d /= 1000; return d; };
const paint = () => {
const t = P.queue[P.i]; if (!t) return;
const r = $('#resume');
if (r) {
const im = r.querySelector('img'); if (im && t.coverUrl && im.getAttribute('src') !== t.coverUrl) im.src = t.coverUrl;
const b = r.querySelector('b'); if (b && b.textContent !== t.title) b.textContent = t.title;
const s = r.querySelector('.rm > span'), a = (t.artists || []).join(', '); if (s && s.textContent !== a) s.textContent = a;
}
const bar = $('#mpg i');
if (bar && audio.readyState < 1) { const d = dur(t), c = +store.get('lastPos', 0) || 0; if (d) bar.style.transform = `scaleX(${Math.max(0, Math.min(1, c / d))})`; }
};
try { const sn = showNow; showNow = function () { const x = sn.apply(this, arguments); try { paint(); } catch { } return x; }; } catch { }
const hh = VIEWS.home; VIEWS.home = (m, a) => { hh(m, a); paint(); };
audio.addEventListener('loadstart', () => setTimeout(paint, 0));
paint();
});
MMF.run('cuepos', () => {
const hms = () => new Date().toTimeString().slice(0, 8);
const evs = MMF.evs = [];
const short = { loadstart: 'start', loadedmetadata: 'meta', canplay: 'canplay', playing: 'playing', seeked: 'seeked', pause: 'pause', play: 'play', error: 'ERREUR' };
Object.keys(short).forEach(k => audio.addEventListener(k, () => { evs.unshift(`${short[k]} ${Math.round(audio.currentTime)}s`); if (evs.length > 6) evs.length = 6; }));
try {
const c0 = cue;
cue = function (n) {
const r = c0.apply(this, arguments);
try {
const pos = (n.pos || 0) + (n.playing && Date.now() - n.at < 40000 ? (Date.now() - n.at) / 1000 : 0);
MMF.cuePend = { id: n.id, pos, tries: 0 };
MMF.cueLog = `${hms()} pos ${Math.round(n.pos || 0)} s, lecture ${n.playing}, age ${Math.round((Date.now() - n.at) / 1000)} s -> ${Math.round(pos)} s`;
} catch { }
return r;
};
} catch { }
try {
const p0 = pullNow;
pullNow = async function () {
MMF.pullLog = hms() + ' en cours';
try { const r = await p0.apply(this, arguments); MMF.pullLog = hms() + ' ok'; return r; }
catch (e) { MMF.pullLog = hms() + ' ERREUR ' + String((e && e.message) || e).slice(0, 50); throw e; }
};
} catch { }
const tryCue = () => {
const p = MMF.cuePend; if (!p) return;
const t = P.queue[P.i];
if (!t || t.id !== p.id) { MMF.cuePend = null; return; }
const d = audio.duration; if (!isFinite(d) || d < 2) return;
const want = Math.min(p.pos, d - 1);
if (want < 3 || Math.abs(audio.currentTime - want) < 2) { MMF.cuePend = null; return; }
if (++p.tries > 8) { MMF.cuePend = null; return; }
try { audio.currentTime = want; } catch { }
};
['loadedmetadata', 'canplay', 'playing', 'timeupdate'].forEach(e => audio.addEventListener(e, tryCue));
});
MMF.run('pose', () => {
const m = $('#main'); if (!m) return;
const X = { msc: 0, mlast: '', foc: '' };
const hms = () => new Date().toTimeString().slice(0, 8);
const key = () => (typeof view !== 'undefined' && view ? view.name + ':' + view.arg : '');
let y0 = 0, vk = '', sx = 0, sy = 0, mv = false;
m.addEventListener('scroll', () => { X.msc++; X.mlast = hms() + ' ' + Math.round(m.scrollTop); }, { passive: true });
document.addEventListener('focusin', e => { const t = e.target; X.foc = hms() + ' ' + (t.tagName || '?') + (t.className ? '.' + String(t.className).slice(0, 14) : ''); }, true);
m.addEventListener('touchstart', e => { const t = e.touches[0]; y0 = m.scrollTop; vk = key(); sx = t.clientX; sy = t.clientY; mv = false; }, { passive: true, capture: true });
m.addEventListener('touchmove', e => { const t = e.touches[0]; if (Math.abs(t.clientY - sy) > 10 || Math.abs(t.clientX - sx) > 10) mv = true; }, { passive: true, capture: true });
const back = () => { const d = Math.abs(m.scrollTop - y0); if (!mv && key() === vk && d > 0.5 && d < 80) m.scrollTop = y0; };
const again = () => [0, 40, 120, 250, 450].forEach(ms => setTimeout(back, ms));
m.addEventListener('click', again, true);
m.addEventListener('change', e => { try { e.target.blur(); } catch { } again(); }, true);
MMF.extra = () => {
const p = MMF.cuePend;
return [
`sync : ${MMF.pullLog || '-'}`,
`cue : ${MMF.cueLog || '-'}`,
`saut : ${p ? 'en attente ' + Math.round(p.pos) + ' s (essais ' + p.tries + ')' : 'aucun'}`,
`audio : ${(MMF.evs || []).join(' | ') || '-'}`,
`main : scroll x${X.msc} dernier ${X.mlast || '-'} | focus ${X.foc || '-'}`
];
};
});
/* ---- diaggo : montre qui relance l'affichage tout seul ---- */
MMF.run('diaggo', () => {
  const g0 = go; let lastUser = 0;
  const mark = () => { lastUser = Date.now(); };
  document.addEventListener('touchstart', mark, true); document.addEventListener('click', mark, true); document.addEventListener('keydown', mark, true);
  const who = () => {
    try {
      return String(new Error().stack).split('\n').slice(1, 9).map(s => {
        s = s.trim().replace(/^at /, '');
        const m = s.match(/([A-Za-z0-9_.]+\.js):(\d+)/), n = (s.split('@')[0].split(' (')[0] || '?').replace(/^.*\//, '');
        return (n.indexOf('http') === 0 || n.indexOf('file') === 0 ? '?' : n) + (m ? '(' + m[1] + ':' + m[2] + ')' : '');
      }).filter(x => !/^(who|go|global\.go)\(/.test(x)).slice(0, 4).join(' < ');
    } catch (e) { return '?'; }
  };
  go = function (name, arg, push) {
    try { if (push === false && typeof view !== 'undefined' && view && name === view.name && arg === view.arg && Date.now() - lastUser > 700) toast('AUTO ' + name + ' : ' + who()); } catch (e) { }
    return g0.apply(this, arguments);
  };
});
/* ---- poubelle : supprimer depuis le telephone (menu 3 points + lecteur plein ecran) ---- */
MMF.run('poubelle', () => {
  const API = 'https://mamusique-frere.k0r0senseihuit.workers.dev';
  const key = () => localStorage.getItem('mm-key') || '';
  const sha = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).map(b => b.toString(16).padStart(2, '0')).join('');
  const url = () => API + '/c/mmtrash?k=' + encodeURIComponent(key());
  const PEND = 'mmTrashPend';
  const pend = () => { try { return JSON.parse(localStorage.getItem(PEND) || '[]'); } catch (e) { return []; } };
  const setPend = a => { try { localStorage.setItem(PEND, JSON.stringify(a)); } catch (e) { } };
  let flushing = false;
  const flush = async () => {
    const mine = pend(); if (!mine.length) return true;
    if (!key() || flushing) return false;
    flushing = true;
    try {
      const r = await fetch(url() + '&t=' + Date.now(), { cache: 'no-store' });
      let ids = [];
      if (r.ok) { const o = await r.json(); ids = (o && o.ids) || []; } else if (r.status !== 404) throw new Error('cloud ' + r.status);
      const body = JSON.stringify({ v: 1, ids: Array.from(new Set(ids.concat(mine))), at: Date.now() });
      const w = await fetch(url(), { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Amz-Content-Sha256': await sha(body) }, body });
      if (!w.ok) throw new Error('cloud ' + w.status);
      setPend(pend().filter(id => mine.indexOf(id) < 0));
      return true;
    } catch (e) { return false; } finally { flushing = false; }
  };
  const trashTracks = async (list, noAsk) => {
    list = (list || []).filter(Boolean); if (!list.length) return;
    const msg = list.length === 1
      ? 'Supprimer \u00ab ' + list[0].title + ' \u00bb ? Il dispara\u00eet du t\u00e9l\u00e9phone tout de suite, puis le PC le supprime (corbeille Windows) et le retire du cloud.'
      : 'Supprimer ces ' + list.length + ' sons ? Ils disparaissent du t\u00e9l\u00e9phone tout de suite, puis le PC les supprime (corbeille Windows) et les retire du cloud.';
    if (!noAsk && !(await ask(msg, null, true))) return;
    const ids = new Set(list.map(t => t.id));
    try {
      const cur = P.queue[P.i];
      if (cur && ids.has(cur.id)) { if (P.queue.length > 1) next(false); else audio.pause(); }
      const keep = P.queue[P.i];
      P.queue = P.queue.filter(t => !ids.has(t.id));
      if (P.base) P.base = P.base.filter(t => !ids.has(t.id));
      if (keep && !ids.has(keep.id)) P.i = P.queue.indexOf(keep); else { P.i = -1; try { audio.pause(); } catch (e) { } }
      try { drawQueue(); markPlaying(); } catch (e) { }
    } catch (e) { }
    try { await setFlags(list.map(t => [t.id, 'trashed', true])); } catch (e) { }
    setPend(Array.from(new Set(pend().concat(list.map(t => t.id)))));
    const ok = await flush();
    void ok;
    try { if (view && view.name && view.name !== 'search') { const m = $('#main'), sc = m.scrollTop; go(view.name, view.arg, false); m.scrollTop = sc; } } catch (e) { }
  };
  window.mmTrash = trashTracks;
  /* mmDelArt : suppression par artiste / album / selection sur telephone */
  try { if (!window.__TAURI__) deleteTracks = (l, n) => trashTracks(l, n); } catch (e) { }
  try {
    const _bA = VIEWS.artist;
    VIEWS.artist = (m, key) => {
      _bA(m, key);
      try {
        const x = L.artistMap.get(key), tl = m.querySelector('.hero .tools');
        if (!x || !tl || m.querySelector('#delArt')) return;
        tl.insertAdjacentHTML('beforeend', '<button class="btn alt danger" id="delArt">Supprimer l\u2019artiste</button>');
        m.querySelector('#delArt').onclick = async () => {
          const list = (x.tracks || []).filter(t => t && !t.trashed);
          if (!list.length) return toast('Aucun morceau \u00e0 supprimer');
          if (!await ask('Supprimer l\u2019artiste \u00ab ' + x.name + ' \u00bb et ses ' + list.length + ' son' + (list.length > 1 ? 's' : '') + ' ? Ils disparaissent du t\u00e9l\u00e9phone tout de suite, puis le PC les supprime (corbeille Windows) et les retire du cloud.', null, true)) return;
          await trashTracks(list, true);
          go('artists', null, false);
        };
      } catch (e) { }
    };
  } catch (e) { }

  /* ligne Supprimer dans le menu 3 points */
  const _o = openMenu;
  openMenu = function (t, x, y) {
    _o(t, x, y);
    const mn = $('#menu'); if (!t || !mn || mn.hidden) return;
    mn.insertAdjacentHTML('beforeend', '<hr><button data-m4="trash" style="color:#ff6b6b">Supprimer</button>');
    const prev = mn.onclick;
    mn.onclick = async ev => {
      const b = ev.target.closest('[data-m4]'); if (!b) return prev && prev(ev);
      mn.hidden = true; await trashTracks([t]);
    };
    try { const r = mn.getBoundingClientRect(); mn.style.top = Math.max(8, Math.min(parseFloat(mn.style.top) || 8, innerHeight - r.height - 8)) + 'px'; } catch (e) { }
  };

  /* bouton poubelle dans le lecteur plein ecran, a cote du mode concentration */
  const ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
  const addBtn = () => {
    if ($('#mTrash')) return true;
    const f = $('#mFocus'); if (!f) return false;
    const b = f.cloneNode(false);
    b.id = 'mTrash'; b.innerHTML = ICO; b.title = 'Supprimer ce morceau'; b.classList.remove('on'); b.style.color = '#ff6b6b';
    b.onclick = e => { e.stopPropagation(); const t = P.queue[P.i]; if (t) trashTracks([t]); };
    f.insertAdjacentHTML('afterend', '');
    f.parentNode.insertBefore(b, f.nextSibling);
    return true;
  };
  if (!addBtn()) { const ob = new MutationObserver(() => { if (addBtn()) ob.disconnect(); }); ob.observe(document.body, { childList: true, subtree: true }); }

  /* renvoie ce qui n'a pas pu partir (hors ligne) */
  setTimeout(flush, 4000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flush(); });
});

/* ---- logson : journal de lecture pour comprendre la perte de son ecran verrouille ---- */
MMF.run('logson', () => {
  const K = 'mmLog', MAX = 200;
  const rd = () => { try { return JSON.parse(localStorage.getItem(K) || '[]'); } catch (e) { return []; } };
  let buf = rd();
  const hh = t => { const d = new Date(t); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':'); };
  const push = (e, x) => {
    try {
      const q = P.queue && P.queue[P.i]; let ctx = (window.__pre || '-');
      try { if (typeof FX !== 'undefined' && FX.ctx) ctx = FX.ctx.state; } catch (_) { }
      buf.push([Date.now(), e, audio.paused ? 1 : 0, audio.readyState, audio.networkState, Math.round(audio.currentTime || 0), audio.error ? audio.error.code : 0, ctx, document.visibilityState === 'hidden' ? 'H' : 'V', q ? String(q.id).slice(0, 4) : '-', x || '']);
      if (buf.length > MAX) buf = buf.slice(-MAX);
      localStorage.setItem(K, JSON.stringify(buf));
    } catch (e) { }
  };
  ['play', 'playing', 'pause', 'ended', 'error', 'stalled', 'waiting', 'emptied', 'suspend', 'abort', 'loadstart', 'canplay'].forEach(ev => audio.addEventListener(ev, () => push(ev)));
  document.addEventListener('visibilitychange', () => push('vis'));
  setInterval(() => { if (!audio.paused) push('hb'); }, 10000);
  push('start');
  const fmt = r => hh(r[0]) + ' ' + r[1] + ' p' + r[2] + ' r' + r[3] + ' n' + r[4] + ' t' + r[5] + (r[6] ? ' ERR' + r[6] : '') + ' ' + r[7] + ' ' + r[8] + ' #' + r[9];
  const show = () => {
    let o = document.getElementById('logBox'); if (o) o.remove();
    o = document.createElement('pre'); o.id = 'logBox';
    o.style.cssText = 'position:fixed;inset:0;z-index:99999;margin:0;padding:calc(env(safe-area-inset-top,0px) + 10px) 8px 10px;background:#000;color:#9f9;font:10px/1.35 ui-monospace,Menlo,monospace;white-space:pre-wrap;overflow:auto';
    o.textContent = 'Touche pour fermer\n' + buf.slice(-45).map(fmt).join('\n');
    o.onclick = () => o.remove(); document.body.appendChild(o);
  };
  const _s = VIEWS.settings;
  VIEWS.settings = m => {
    _s(m); const pn = m.querySelector('.spanel'); if (!pn) return;
    pn.insertAdjacentHTML('beforeend', '<h2>Diagnostic</h2><div style="display:flex;gap:8px;padding:6px 0"><button class="btn sm alt" id="logShow">Journal de lecture</button><button class="btn sm alt" id="logClr">Effacer</button></div>');
    $('#logShow').onclick = show;
    $('#logClr').onclick = () => { buf = []; try { localStorage.removeItem(K); } catch (e) { } toast('Journal effac\u00e9'); };
  };
});
/* ---- poubelle-pos2 : poubelle dans l'ecran En cours, en haut a gauche ---- */
MMF.run('poubelle-pos2', () => {
  const place = () => {
    const b = $('#mTrash'), ly = $('#lyrics'); if (!b || !ly) return false;
    const c = $('#lyrClose');
    if (b.parentNode !== ly) ly.insertBefore(b, c ? c.nextSibling : ly.firstChild);
    let top = 'calc(var(--st, 0px) + 8px)';
    try { const ct = getComputedStyle(c).top; if (/px$/.test(ct) && ct !== '0px') top = ct; } catch (e) { }
    b.style.cssText = 'position:absolute;top:' + top + ';left:14px;width:42px;height:42px;display:flex;align-items:center;justify-content:center;padding:0;margin:0;border:0;border-radius:50%;background:rgba(255,255,255,.12);color:#ff6b6b;z-index:3;';
    const s = b.querySelector('svg'); if (s) s.style.cssText = 'width:22px;height:22px;fill:currentColor;display:block';
    return true;
  };
  place();
  let busy = false;
  new MutationObserver(() => { if (busy) return; const b = $('#mTrash'), ly = $('#lyrics'); if (b && ly && b.parentNode !== ly) { busy = true; place(); busy = false; } }).observe(document.body, { childList: true, subtree: true });
});
/* ---- home-likes : tuile Titres likes sur l'accueil ---- */
MMF.run('home-likes', () => {
  const _h = VIEWS.home;
  VIEWS.home = (m, a) => {
    _h(m, a);
    try {
      const q = m.querySelector('.quick');
      if (!q || q.querySelector('#homeLikes') || typeof likes === 'undefined' || !likes.size) return;
      q.insertAdjacentHTML('afterbegin', '<button class="qt" id="homeLikes"><div class="qimg likes">' + ic('heart') + '</div><span>Titres lik\u00e9s</span></button>');
      $('#homeLikes').onclick = () => go('likes');
    } catch (e) { }
  };
});

/* ---- prefetch : precharge le titre suivant pour que l'enchainement marche ecran verrouille (iPhone) ---- */
MMF.run('prefetch', () => {
  if (typeof __IOS === 'undefined' || !__IOS) return;
  const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
  if (!d || !d.set || !d.get) return;
  const S = { orig: '', pre: null, used: null, active: false };
  const mk = tr => {
    const c = [];
    try { c.push(src(MUS + tr.file)); } catch (e) { c.push(''); }
    try { c.push(typeof file === 'function' ? file('a', tr.id) : ''); } catch (e) { c.push(''); }
    return c;
  };
  Object.defineProperty(audio, 'src', {
    configurable: true,
    get() { return S.orig || d.get.call(audio); },
    set(v) {
      const s = String(v), old = S.used;
      S.orig = s; S.active = false;
      const p = S.pre;
      if (p && p.blob && p.url === s) { d.set.call(audio, p.blob); S.pre = null; S.used = p; S.active = true; window.__pre = 'use'; }
      else { d.set.call(audio, v); S.used = null; }
      if (old && old.blob) { try { URL.revokeObjectURL(old.blob); } catch (e) { } }
    }
  });
  audio.addEventListener('error', () => {
    if (S.active) { S.active = false; window.__pre = 'fb'; try { d.set.call(audio, S.orig); audio.play().catch(() => { }); } catch (e) { } }
  });
  const prefetch = async () => {
    try {
      const t = P.queue && P.queue[P.i]; if (!t || !S.orig) return;
      const fi = mk(t).indexOf(S.orig); if (fi < 0) { window.__pre = 'pre0'; return; }
      const nt = P.queue[P.i + 1]; if (!nt || P.repeat === 'one') { window.__pre = 'pre-'; return; }
      const u = mk(nt)[fi]; if (!u) return;
      if (S.pre && S.pre.url === u) return;
      if (S.pre && S.pre.blob) URL.revokeObjectURL(S.pre.blob);
      const mine = S.pre = { url: u, blob: null };
      window.__pre = 'dl';
      const r = await fetch(u); if (!r.ok) { window.__pre = 'e' + r.status; return; }
      const buf = await r.arrayBuffer();
      if (S.pre !== mine || buf.byteLength > 80000000) return;
      const ct = r.headers.get('content-type') || '';
      mine.blob = URL.createObjectURL(new Blob([buf], { type: /^audio\//.test(ct) ? ct : 'audio/mpeg' }));
      window.__pre = 'ok';
    } catch (e) { window.__pre = 'err'; }
  };
  audio.addEventListener('playing', () => { setTimeout(prefetch, 800); });
});

/* ---- goran : profil et cloud (version Android) ---- */
MMF.run('goran', () => {
  const NAME = 'Goran', API = MMF.API;
  const key = () => { try { return localStorage.getItem('mm-key') || ''; } catch (e) { return ''; } };
  const check = async k => {
    try {
      const r = await fetch(API + '/c/mmsync?k=' + encodeURIComponent(k) + '&t=' + Date.now(), { cache: 'no-store' });
      if (r.status === 401) return 'bad';
      if (r.ok || r.status === 404) return 'ok';
      return 'err';
    } catch (e) { return 'net'; }
  };
  const _s = VIEWS.settings;
  VIEWS.settings = m => {
    _s(m);
    const pn = m.querySelector('.spanel'); if (!pn || m.querySelector('#goranRow')) return;
    pn.insertAdjacentHTML('afterbegin', '<h2>Profil</h2><div id="goranRow">' + lrow('Profil : ' + NAME, '<span id="goranState">V\u00e9rification\u2026</span>', '<button class="btn sm alt" id="goranKey">Mot de passe</button>') + '</div>');
    const paint = async () => {
      const s = $('#goranState'); if (!s) return;
      if (!key()) { s.textContent = 'Cloud non connect\u00e9'; return; }
      const c = await check(key());
      s.textContent = c === 'ok' ? 'Cloud connect\u00e9' : c === 'bad' ? 'Mot de passe incorrect' : c === 'net' ? 'Pas de connexion internet' : 'Cloud injoignable';
    };
    $('#goranKey').onclick = async () => {
      const v = await ask('Mot de passe du cloud', key());
      if (!v) return;
      const c = await check(v.trim());
      if (c === 'bad') { toast('Mot de passe incorrect'); return; }
      try { localStorage.setItem('mm-key', v.trim()); } catch (e) { }
      toast('Cloud connect\u00e9. Bienvenue ' + NAME + ' !'); paint();
    };
    paint();
  };
});
