// Main Application Orchestrator: Router, Globe View, Bottom Sheet, Modals, Boot
import { QUICK_HUBS } from './config.js';
import { state } from './state.js';
import { fetchCountryDetails, fetchStationsByCountry } from './api.js';
import { initAudio, playStation, togglePlayPause, playAdjacent, playRandom, toggleFavorite, updateSavedBadges, setVolume, cycleSleepTimer } from './audio.js';
import { initGlobe, drawAllBorders, focusCountryOnGlobe, setGlobeAutoRotate } from './globe.js';
import { setViewCallbacks, renderDiscoverView, bindDiscoverActions, renderLibraryView, bindLibraryActions, renderPulseView, renderSettingsView, bindSettingsActions } from './views.js';
import { $, $$, flagOf, nameOf, isoOf, escapeHTML, showToast, vibrate, renderSkeleton, buildStationRow, initRipples, applyTheme } from './ui.js';

/* ========================
   SPA ROUTER
   ======================== */
const ROUTES = ['globe', 'discover', 'library', 'pulse', 'settings'];

function navigate(route) {
  if (!ROUTES.includes(route)) route = 'globe';
  state.route = route;
  if (location.hash !== `#${route}`) history.replaceState(null, '', `#${route}`);

  $$('.view').forEach((v) => v.classList.toggle('is-active', v.dataset.view === route));
  $$('[data-nav]').forEach((el) => el.classList.toggle('is-active', el.dataset.nav === route));

  if (route === 'discover') renderDiscoverView();
  if (route === 'library') renderLibraryView();
  if (route === 'pulse') renderPulseView();
  if (route === 'settings') renderSettingsView();
  if (route === 'globe' && window.innerWidth < 960) setSheetSnap(state.sheetSnap);
}

/* ========================
   GLOBE COUNTRY DIRECTORY
   ======================== */
function renderQuickStrip() {
  const strip = $('#quickStrip');
  if (!strip) return;
  strip.innerHTML = '';
  QUICK_HUBS.forEach((hub) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-chip' + (state.selectedCode === hub.code ? ' is-active' : '');
    btn.textContent = `${flagOf(hub.code)} ${hub.label || hub.name}`;
    btn.addEventListener('click', () => {
      vibrate(8);
      jumpToCountryCode(hub.code, hub.name);
    });
    strip.appendChild(btn);
  });
}

function jumpToCountryCode(code, fallbackName = '') {
  const f = state.countries.find((c) => isoOf(c) === code || (fallbackName && nameOf(c).toLowerCase() === fallbackName.toLowerCase()));
  if (f) {
    navigate('globe');
    selectCountry(f);
    if (window.innerWidth < 960 && state.sheetSnap === 'peek') setSheetSnap('half');
  } else {
    showToast('Country borders still loading…');
  }
}

async function selectCountry(feature) {
  if (!feature) return;
  state.selectedFeature = feature;
  const name = nameOf(feature);
  const code = isoOf(feature);
  state.selectedCode = code;

  focusCountryOnGlobe(feature);

  $('#countryName').textContent = name;
  $('#countryFlag').textContent = flagOf(code);
  $('#stationCount').textContent = 'Tuning live stations…';
  $('#countryFacts').innerHTML = '<span class="fact-pill">Loading details…</span>';
  state.activeGenre = 'all';
  state.searchQuery = '';
  state.renderLimit = 60;
  $('#stationSearch').value = '';
  $('#searchClear').classList.remove('is-visible');
  renderQuickStrip();

  if (state.globeTab !== 'explore') switchGlobeTab('explore');

  const token = ++state.requestToken;
  loadCountryStations(name, code, token);

  const details = await fetchCountryDetails(name, code);
  if (token !== state.requestToken) return;

  if (details) {
    const cca2 = details.cca2 || code;
    state.selectedCode = cca2;
    $('#countryFlag').textContent = flagOf(cca2);
    const cap = details.capital?.[0] || '—';
    const reg = details.region || '—';
    const pop = details.population ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(details.population) : '—';
    const lang = details.languages ? Object.values(details.languages).slice(0, 2).join(', ') : '—';
    $('#countryFacts').innerHTML = `
      <span class="fact-pill">Capital <strong>${escapeHTML(cap)}</strong></span>
      <span class="fact-pill">Region <strong>${escapeHTML(reg)}</strong></span>
      <span class="fact-pill">Pop. <strong>${pop}</strong></span>
      <span class="fact-pill">Lang. <strong>${escapeHTML(lang)}</strong></span>
    `;
  } else {
    $('#countryFacts').innerHTML = '<span class="fact-pill">Live radio directory ready</span>';
  }
}

async function loadCountryStations(name, code, token) {
  const listEl = $('#stationList');
  listEl.innerHTML = renderSkeleton(6);
  try {
    const list = await fetchStationsByCountry(name, code);
    if (token !== state.requestToken) return;
    state.stations = list;
    $('#stationCount').textContent = `${list.length.toLocaleString('en')} live stations`;
    buildGenres();
    renderGlobeStations();
  } catch {
    if (token !== state.requestToken) return;
    state.stations = [];
    $('#stationCount').textContent = 'Offline';
    listEl.innerHTML = `<div class="empty-box"><strong>Directory unavailable</strong><p>Check your connection and tap the country again.</p></div>`;
  }
}

function buildGenres() {
  const strip = $('#genreStrip');
  const counts = new Map();
  for (const s of state.stations) {
    for (const raw of String(s.tags || '').split(',')) {
      const tag = raw.trim().toLowerCase();
      if (tag.length >= 3 && tag.length <= 16 && !/^\d+$/.test(tag)) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t]) => t);
  strip.innerHTML = '';
  ['all', ...top].forEach((genre) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'genre-chip' + (state.activeGenre === genre ? ' is-active' : '');
    btn.textContent = genre === 'all' ? 'All' : genre;
    btn.addEventListener('click', () => {
      vibrate(6);
      state.activeGenre = genre;
      state.renderLimit = 60;
      $$('#genreStrip .genre-chip').forEach((c) => c.classList.toggle('is-active', c === btn));
      renderGlobeStations();
    });
    strip.appendChild(btn);
  });
}

function renderGlobeStations() {
  const listEl = $('#stationList');
  let items = state.globeTab === 'saved' ? state.favorites : (state.globeTab === 'recent' ? state.recent : state.stations);
  if (state.globeTab === 'explore' && state.activeGenre !== 'all') {
    items = items.filter((s) => String(s.tags || '').toLowerCase().includes(state.activeGenre));
  }
  const q = state.searchQuery.trim().toLowerCase();
  if (q) {
    items = items.filter((s) =>
      String(s.name || '').toLowerCase().includes(q) ||
      String(s.tags || '').toLowerCase().includes(q) ||
      String(s.country || '').toLowerCase().includes(q)
    );
  }
  state.filteredStations = items;

  if (!items.length) {
    const msg = state.globeTab === 'saved'
      ? ['No saved stations', 'Tap the heart on any station to save it.']
      : state.globeTab === 'recent'
        ? ['No recent stations', 'Your played stations will appear here.']
        : ['No matching stations', 'Try another filter or country.'];
    listEl.innerHTML = `<div class="empty-box"><strong>${msg[0]}</strong><p>${msg[1]}</p></div>`;
    return;
  }

  listEl.innerHTML = '';
  items.slice(0, state.renderLimit).forEach((s) => {
    listEl.appendChild(buildStationRow(s, {
      showCountry: state.globeTab !== 'explore',
      onPlay: (st) => playStation(st, items),
      onFav: (st) => toggleFavorite(st)
    }));
  });

  if (items.length > state.renderLimit) {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'show-more-btn';
    more.textContent = `Show more (${items.length - state.renderLimit} left)`;
    more.addEventListener('click', () => {
      state.renderLimit += 60;
      renderGlobeStations();
    });
    listEl.appendChild(more);
  }
}

function switchGlobeTab(tab) {
  state.globeTab = tab;
  $$('[data-globe-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.globeTab === tab));
  $('#genreStrip').style.display = tab === 'explore' ? 'flex' : 'none';
  state.renderLimit = 60;
  renderGlobeStations();
}

/* ========================
   BOTTOM SHEET DRAG PHYSICS
   ======================== */
const SNAP_PERCENTS = { peek: 72, half: 44, full: 0 };

function openSheet(snap = 'half') {
  const sheet = $('#sheet');
  sheet?.classList.add('is-open');
  setSheetSnap(snap);
}

function closeSheet() {
  const sheet = $('#sheet');
  const stage = $('#globeStage');
  sheet?.classList.remove('is-open', 'is-peek', 'is-full');
  $('#factsCollapse')?.classList.remove('is-open');
  if (window.innerWidth < 960 && stage) stage.style.height = '100dvh';
}

function setSheetSnap(snap) {
  const sheet = $('#sheet');
  const stage = $('#globeStage');
  state.sheetSnap = snap;
  sheet.classList.toggle('is-peek', snap === 'peek');
  sheet.classList.toggle('is-full', snap === 'full');
  if (snap !== 'full') $('#factsCollapse')?.classList.remove('is-open');
  if (window.innerWidth >= 960) return;

  if (!sheet.classList.contains('is-open')) {
    stage.style.height = '100dvh';
    return;
  }

  sheet.style.setProperty('--sheet-y', `${SNAP_PERCENTS[snap] ?? 44}%`);
  if (snap === 'peek') stage.style.height = '72dvh';
  else if (snap === 'half') stage.style.height = '47dvh';
  else stage.style.height = '32dvh';
}

function initSheetDrag() {
  const sheet = $('#sheet');
  const handle = $('#sheetHandle');
  const header = $('#sheetHeader');
  let startY = 0, startTime = 0, startPct = 44, dragging = false;

  const onDown = (e) => {
    if (window.innerWidth >= 960 || e.target.closest('button')) return;
    dragging = true;
    startY = e.clientY;
    startTime = performance.now();
    startPct = SNAP_PERCENTS[state.sheetSnap] ?? 44;
    sheet.classList.add('is-dragging');
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onMove = (e) => {
    if (!dragging) return;
    const deltaPct = ((e.clientY - startY) / sheet.clientHeight) * 100;
    const next = Math.max(0, Math.min(76, startPct + deltaPct));
    sheet.style.setProperty('--sheet-y', `${next}%`);
  };

  const onUp = (e) => {
    if (!dragging) return;
    dragging = false;
    sheet.classList.remove('is-dragging');
    const dy = e.clientY - startY;
    const vel = dy / Math.max(performance.now() - startTime, 16);
    if (Math.abs(dy) < 7) {
      if (e.currentTarget === handle) {
        const order = { peek: 'half', half: 'full', full: 'peek' };
        setSheetSnap(order[state.sheetSnap] || 'half');
      }
      return;
    }
    if (vel < -0.55) return setSheetSnap(state.sheetSnap === 'peek' ? 'half' : 'full');
    if (vel > 0.55) return setSheetSnap(state.sheetSnap === 'full' ? 'half' : 'peek');
    const cur = startPct + (dy / sheet.clientHeight) * 100;
    setSheetSnap(cur < 22 ? 'full' : (cur < 58 ? 'half' : 'peek'));
  };

  [handle, header].forEach((el) => {
    el?.addEventListener('pointerdown', onDown);
    el?.addEventListener('pointermove', onMove);
    el?.addEventListener('pointerup', onUp);
    el?.addEventListener('pointercancel', onUp);
  });

  $('#destHeaderTap')?.addEventListener('click', () => {
    if (state.sheetSnap === 'peek') setSheetSnap('half');
    else $('#factsCollapse')?.classList.toggle('is-open');
    vibrate(6);
  });
}

/* ========================
   COUNTRY PICKER MODAL
   ======================== */
function openCountryModal() {
  vibrate(8);
  $('#countryModal').classList.add('is-open');
  renderCountryResults('');
  setTimeout(() => $('#countrySearchInput')?.focus(), 80);
}

function closeCountryModal() {
  $('#countryModal').classList.remove('is-open');
}

function renderCountryResults(q) {
  const box = $('#countryResults');
  const query = q.trim().toLowerCase();
  let list = state.countries.slice().sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  if (query) list = list.filter((f) => nameOf(f).toLowerCase().includes(query) || isoOf(f).toLowerCase().includes(query));
  box.innerHTML = '';
  list.slice(0, 80).forEach((f) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'country-tile';
    btn.innerHTML = `<span>${flagOf(isoOf(f))}</span><span class="c-name">${escapeHTML(nameOf(f))}</span>`;
    btn.addEventListener('click', () => {
      closeCountryModal();
      navigate('globe');
      selectCountry(f);
      if (window.innerWidth < 960 && state.sheetSnap === 'peek') setSheetSnap('half');
    });
    box.appendChild(btn);
  });
}

/* ========================
   NOW PLAYING OVERLAY
   ======================== */
function openNP() {
  if (!state.currentStation) {
    if (state.stations.length) playStation(state.stations[0], state.stations);
    else return showToast('Tap a station to open Now Playing');
  }
  vibrate(8);
  $('#nowPlaying').classList.add('is-open');
}
function closeNP() {
  $('#nowPlaying').classList.remove('is-open');
}

/* ========================
   BOOT APPLICATION
   ======================== */
function boot() {
  applyTheme(state.settings.theme);
  initRipples();
  updateSavedBadges();
  renderQuickStrip();
  setSheetSnap('half');

  setViewCallbacks({ onJumpCountry: (code) => jumpToCountryCode(code) });
  bindDiscoverActions();
  bindLibraryActions();
  bindSettingsActions();

  initAudio($('#audio'), () => {
    if (state.route === 'library') renderLibraryView();
    if (state.route === 'globe' && state.globeTab !== 'explore') renderGlobeStations();
  });

  initGlobe($('#globeCanvas'), $('#globeStage'), (feature) => {
    selectCountry(feature);
    if (window.innerWidth < 960 && state.sheetSnap === 'peek') setSheetSnap('half');
  });

  initSheetDrag();

  // Navigation listeners
  $$('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      vibrate(6);
      navigate(el.dataset.nav);
    });
  });

  // Globe tabs & search debounce
  $$('[data-globe-tab]').forEach((b) => b.addEventListener('click', () => { vibrate(6); switchGlobeTab(b.dataset.globeTab); }));
  let sTimer = null;
  $('#stationSearch')?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    $('#searchClear').classList.toggle('is-visible', Boolean(state.searchQuery));
    state.renderLimit = 60;
    clearTimeout(sTimer);
    sTimer = setTimeout(renderGlobeStations, 120);
  });
  $('#searchClear')?.addEventListener('click', () => {
    state.searchQuery = '';
    $('#stationSearch').value = '';
    $('#searchClear').classList.remove('is-visible');
    renderGlobeStations();
  });

  // Top & player controls
  $('#openCountryModalBtn')?.addEventListener('click', openCountryModal);
  $('#switchCountryBtn')?.addEventListener('click', openCountryModal);
  $('#closeCountryModal')?.addEventListener('click', closeCountryModal);
  $('#countryModal')?.addEventListener('click', (e) => { if (e.target.id === 'countryModal') closeCountryModal(); });
  $('#countrySearchInput')?.addEventListener('input', (e) => renderCountryResults(e.target.value));
  $('#surpriseBtn')?.addEventListener('click', () => {
    if (!state.countries.length) return;
    const pick = state.countries[Math.floor(Math.random() * state.countries.length)];
    closeCountryModal();
    navigate('globe');
    selectCountry(pick);
    showToast(`Flying to ${nameOf(pick)}`);
  });

  $('#rotateToggleBtn')?.classList.toggle('is-active', Boolean(state.settings.autoRotate));
  $('#rotateToggleBtn')?.addEventListener('click', () => {
    state.settings.autoRotate = !state.settings.autoRotate;
    setGlobeAutoRotate(state.settings.autoRotate);
    $('#rotateToggleBtn').classList.toggle('is-active', state.settings.autoRotate);
    showToast(state.settings.autoRotate ? 'Globe rotation on' : 'Globe rotation paused');
  });

  $('#openNowPlaying')?.addEventListener('click', openNP);
  $('#closeNowPlaying')?.addEventListener('click', closeNP);
  $('#npBackToListBtn')?.addEventListener('click', closeNP);
  $('#miniPlayBtn')?.addEventListener('click', togglePlayPause);
  $('#npPlayBtn')?.addEventListener('click', togglePlayPause);
  $('#miniNextBtn')?.addEventListener('click', () => playAdjacent(1));
  $('#npNextBtn')?.addEventListener('click', () => playAdjacent(1));
  $('#npPrevBtn')?.addEventListener('click', () => playAdjacent(-1));
  $('#npShuffleBtn')?.addEventListener('click', playRandom);
  $('#miniFavBtn')?.addEventListener('click', () => toggleFavorite(state.currentStation));
  $('#npFavBtn')?.addEventListener('click', () => toggleFavorite(state.currentStation));
  $('#sleepTimerBtn')?.addEventListener('click', cycleSleepTimer);
  $('#volumeSlider')?.addEventListener('input', (e) => setVolume(Number(e.target.value)));
  $('#muteBtn')?.addEventListener('click', () => setVolume($('#audio').volume > 0 ? 0 : (state.lastVolume || 0.9)));

  $('#flyToStationBtn')?.addEventListener('click', () => {
    closeNP();
    const s = state.currentStation;
    if (s) jumpToCountryCode((s.countrycode || '').toUpperCase(), s.country);
  });

  $('#npShareBtn')?.addEventListener('click', async () => {
    const s = state.currentStation;
    if (!s) return;
    const text = `Listening to ${s.name} (${s.country || 'Live Radio'}) on WAVORA`;
    try {
      if (navigator.share) await navigator.share({ title: s.name, text, url: location.href });
      else { await navigator.clipboard.writeText(`${text} — ${s.url_resolved || s.url}`); showToast('Copied to clipboard'); }
    } catch {}
  });

  // Swipe down to dismiss Now Playing
  const npEl = $('#nowPlaying');
  let npStart = 0, npSwiping = false;
  npEl?.addEventListener('touchstart', (e) => {
    if (!npEl.classList.contains('is-open') || e.target.closest('input')) return;
    npStart = e.touches[0].clientY; npSwiping = true;
  }, { passive: true });
  npEl?.addEventListener('touchmove', (e) => {
    if (!npSwiping) return;
    const dy = e.touches[0].clientY - npStart;
    if (dy > 0) { npEl.style.transition = 'none'; npEl.style.transform = `translateY(${dy}px)`; }
  }, { passive: true });
  npEl?.addEventListener('touchend', (e) => {
    if (!npSwiping) return;
    npSwiping = false;
    const dy = (e.changedTouches[0]?.clientY || 0) - npStart;
    npEl.style.transition = ''; npEl.style.transform = '';
    if (dy > 110) closeNP();
  }, { passive: true });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeNP(); closeCountryModal(); closeSheet(); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCountryModal(); }
    else if (e.key === ' ' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) { e.preventDefault(); togglePlayPause(); }
  });

  // Offline status
  const syncNet = () => $('#offlinePill')?.classList.toggle('is-visible', !navigator.onLine);
  window.addEventListener('online', () => { syncNet(); showToast('Back online'); });
  window.addEventListener('offline', syncNet);
  syncNet();

  // Fast splash screen
  const splash = $('#splashScreen');
  const hideSplash = () => {
    if (!splash || splash.classList.contains('is-done')) return;
    splash.classList.add('is-done');
    setTimeout(() => splash.remove(), 520);
  };
  splash?.addEventListener('click', hideSplash);
  setTimeout(hideSplash, 1050);

  // Initial route from hash
  const hashRoute = location.hash.replace('#', '');
  navigate(ROUTES.includes(hashRoute) ? hashRoute : 'globe');

  // Register Service Worker for offline PWA shell
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Load world GeoJSON borders (keep sheet HIDDEN on launch for pure full-screen map)
  fetch('https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson')
    .then((r) => { if (!r.ok) throw new Error('GeoJSON failed'); return r.json(); })
    .then((data) => {
      state.countries = data.features || [];
      drawAllBorders(state.countries);
      const fb = $('#globeFallback');
      if (fb) fb.style.display = 'none';
      const morocco = state.countries.find((f) => nameOf(f).toLowerCase() === 'morocco' || isoOf(f) === 'MA');
      if (morocco) selectCountry(morocco, false);
      else if (state.countries[0]) selectCountry(state.countries[0], false);
    })
    .catch(() => {
      const fb = $('#globeFallback');
      if (fb) fb.innerHTML = '<span>Could not load world borders</span>';
    });
}

boot();
