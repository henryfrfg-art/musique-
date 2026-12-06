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
  const TABS = [['home', 'home', 'Accueil'], ['lib', 'note', 'Bibliothèque'], ['search', 'search', 'Recherche'], ['settings', 'gear', 'Réglages']];
  document.body.insertAdjacentHTML('beforeend', `<nav id="tabs">${TABS.map(([k, i, l]) => `<button data-t="${k}">${ic(i)}<span>${l}</span></button>`).join('')}</nav>`);
  const mark = () => {
    const n = view.name, t = ['home', 'history'].includes(n) ? 'home' : n === 'search' ? 'search' : ['settings', 'themes'].includes(n) ? 'settings' : 'lib';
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