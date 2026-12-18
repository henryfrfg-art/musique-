(() => {
  const API = 'https://mamusique-frere.k0r0senseihuit.workers.dev';
  const realFetch = window.fetch.bind(window);
  let key = localStorage.getItem('mm-key') || '', first = null, uiOk;
  const uiReady = new Promise(r => { uiOk = r; });
  const url = path => API + '/' + path + '?k=' + encodeURIComponent(key);

  ['gesturestart', 'gesturechange', 'dblclick'].forEach(e => document.addEventListener(e, x => x.preventDefault(), { passive: false }));

  const convert = p => {
    const a = p.split('\\'), name = a[a.length - 1], dir = a[a.length - 2];
    if (dir === 'covers') return url('c/' + name);
    if (dir === 'artists') return url('c/p' + name.replace('.jpg', '').toLowerCase());
    if (dir === 'lyrics') return url('c/l' + name.replace(/\.(lrc|txt)$/, ''));
    if (dir === 'musique') return url('a/' + name);
    if (name === 'library.json') return 'mm:library';
    if (name === 'overrides.json') return 'data:application/json,%7B%22tracks%22%3A%7B%7D%7D';
    if (name.endsWith('.json')) return 'data:application/json,%7B%7D';
    return 'data:,';
  };
  const prep = data => { for (const t of data.tracks) { t.file = t.id; t.artistId = t.artistPhoto ? t.artistPhoto.slice(1) : undefined; t.ok = true; } return data; };
  async function getRaw() {
    const r = await realFetch(API + '/library.json', { headers: { Authorization: 'Bearer ' + key }, cache: 'no-store' });
    if (r.status === 401) throw new Error('Mot de passe incorrect.');
    if (!r.ok) throw new Error('Le cloud répond : erreur ' + r.status);
    const txt = await r.text();
    try { localStorage.setItem('mm-lib', txt); } catch { try { localStorage.removeItem('mm-lib'); } catch { } }
    return JSON.parse(txt);
  }
  const getLibrary = async () => prep(await getRaw());
  const cached = () => { try { const d = JSON.parse(localStorage.getItem('mm-lib')); return d && d.tracks && d.tracks.length ? d : null; } catch { return null; } };

  window.fetch = async (u, o) => {
    if (u !== 'mm:library') return realFetch(u, o);
    await uiReady;
    const data = first || await getLibrary(); first = null;
    return new Response(JSON.stringify(data));
  };

  window.__MM_PHONE = true;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => { });
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { }
  window.__TAURI__ = {
    core: { convertFileSrc: convert, invoke: cmd => cmd === 'prune_library' ? Promise.resolve(0) : Promise.reject(new Error('Disponible sur le PC')) },
    event: { listen: () => Promise.resolve(() => { }) }
  };

  const box = document.createElement('div'); box.id = 'login'; box.hidden = true; document.body.appendChild(box);
  const splash = document.createElement('div'); splash.id = 'splash'; splash.hidden = true;
  splash.innerHTML = '<div class="sk sk-t"></div><div class="sk-g">' + '<i class="sk"></i>'.repeat(8) + '</div><div class="sk sk-h"></div><div class="sk-r">' + '<i class="sk"></i>'.repeat(2) + '</div><div class="sk sk-mini"></div><div class="sk sk-tabs"></div>';
  document.body.appendChild(splash);
  const hideSplash = () => { splash.classList.add('out'); setTimeout(() => splash.remove(), 450); };

  function login(msg) {
    splash.hidden = true; box.hidden = false;
    box.innerHTML = '<h1>Ma Musique</h1><input id="pw" type="password" placeholder="Mot de passe du cloud"><button id="go">Se connecter</button><p></p>';
    box.querySelector('p').textContent = msg || '';
    box.querySelector('#go').onclick = () => { key = box.querySelector('#pw').value.trim(); localStorage.setItem('mm-key', key); start(); };
  }
  const load = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.body.appendChild(s); });
  const ready = () => new Promise(res => {
    const t0 = Date.now(), iv = setInterval(() => {
      let ok = false; try { ok = typeof view !== 'undefined' && !!view.name; } catch { }
      if (ok || Date.now() - t0 > 8000) { clearInterval(iv); res(); }
    }, 40);
  });
  async function refresh(c) {
    try {
      const raw = await getRaw();
      if (raw.updated === c.updated && raw.tracks.length === c.tracks.length) return;
      first = prep(raw);
      await loadLibrary();
      const typing = document.activeElement && document.activeElement.matches('input,textarea');
      if (!typing && typeof view !== 'undefined' && view.name && view.name !== 'search') { const m = document.querySelector('#main'), s = m.scrollTop; go(view.name, view.arg, false); m.scrollTop = s; }
    } catch { }
  }

  async function start() {
    if (!key) return login();
    box.hidden = true; splash.hidden = false;
    try {
      const c = cached();
      first = c ? prep(c) : await getLibrary();
      if (!first.tracks.length) return login('Connexion réussie, mais la bibliothèque du cloud contient 0 titre.');
      let cfg = {}; try { cfg = JSON.parse(localStorage.getItem('cfg')) || {}; } catch { }
      Object.assign(cfg, { xfade: false, gapless: false, norm: false, eq: 'plat', rev: 0, rate: 1, viz: false, eco: false, watch: false, streamer: false, mica: false, autoBackup: false, artMiss: false });
      localStorage.setItem('cfg', JSON.stringify(cfg));
      localStorage.setItem('lastScan', String(Date.now()));
      localStorage.setItem('vol', '1');
      try { await load('pc.js?v=202612122300'); await load('ui.js?v=202612122300'); try { await load('feat.js?v=202612122300'); } catch { } } finally { uiOk(); }
      await ready();
      hideSplash();
      if (c) refresh(c);
    } catch (e) { login(e.message || 'Connexion impossible'); }
  }
  start();
})();