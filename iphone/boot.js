(() => {
  const API = 'https://mamusique.henry-frfg.workers.dev';
  const realFetch = window.fetch.bind(window);
  let key = localStorage.getItem('mm-key') || '', first = null;
  const url = (path) => API + '/' + path + '?k=' + encodeURIComponent(key);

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

  async function getLibrary() {
    const r = await realFetch(API + '/library.json', { headers: { Authorization: 'Bearer ' + key }, cache: 'no-store' });
    if (r.status === 401) throw new Error('Mot de passe incorrect.');
    if (!r.ok) throw new Error('Le cloud répond : erreur ' + r.status);
    const data = await r.json();
    for (const t of data.tracks) { t.file = t.id; t.artistId = t.artistPhoto ? t.artistPhoto.slice(1) : undefined; t.ok = true; }
    return data;
  }

  window.fetch = async (u, o) => {
    if (u !== 'mm:library') return realFetch(u, o);
    const data = first || await getLibrary(); first = null;
    return new Response(JSON.stringify(data));
  };

  window.__MM_PHONE = true;
  window.__TAURI__ = {
    core: { convertFileSrc: convert, invoke: cmd => cmd === 'prune_library' ? Promise.resolve(0) : Promise.reject(new Error('Disponible sur le PC')) },
    event: { listen: () => Promise.resolve(() => {}) }
  };

  const box = document.createElement('div'); box.id = 'login'; document.body.appendChild(box);
  function login(msg) {
    box.innerHTML = '<h1>Ma Musique</h1><input id="pw" type="password" placeholder="Mot de passe du cloud"><button id="go">Se connecter</button><p></p>';
    box.querySelector('p').textContent = msg || '';
    box.querySelector('#go').onclick = () => { key = box.querySelector('#pw').value.trim(); localStorage.setItem('mm-key', key); start(); };
  }
  const load = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.body.appendChild(s); });

  async function start() {
    if (!key) return login();
    box.innerHTML = '<h1>Chargement…</h1>';
    try {
      first = await getLibrary();
      if (!first.tracks.length) return login('Connexion réussie, mais la bibliothèque du cloud contient 0 titre.');
      let cfg = {}; try { cfg = JSON.parse(localStorage.getItem('cfg')) || {}; } catch {}
      Object.assign(cfg, { xfade: false, gapless: false, norm: false, eq: 'plat', rev: 0, rate: 1, viz: false, eco: false, watch: false, streamer: false, mica: false, autoBackup: false, artMiss: false });
      localStorage.setItem('cfg', JSON.stringify(cfg));
      localStorage.setItem('lastScan', String(Date.now()));
      localStorage.setItem('vol', '1');
      await load('pc.js?v=202612071402'); await load('ui.js?v=202612071402');
      box.remove();
    } catch (e) { login(e.message || 'Connexion impossible'); }
  }
  start();
})();