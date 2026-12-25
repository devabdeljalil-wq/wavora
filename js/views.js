// View Renderers: Discover, Library, Live Pulse, Settings
import { MOODS, REGIONS, LIVE_CITIES, LANGUAGES, THEMES, STORAGE_KEYS } from './config.js';
import { state, saveJSON, clearSessionCache, stationId } from './state.js';
import { fetchTrendingStations, fetchStationsByTag, fetchStationsByLanguage } from './api.js';
import { playStation, toggleFavorite, updateSavedBadges, setSleepTimer } from './audio.js';
import { setGlobeAutoRotate, setGlobeAtmosphere, setGlobeStars, setGlobeLabels, setGlobeClouds, syncGlobeAccent } from './globe.js';
import { $, $$, flagOf, showToast, vibrate, renderSkeleton, buildStationRow, applyTheme } from './ui.js';

let navigateToCountryCode = () => {};
export function setViewCallbacks({ onJumpCountry }) {
  navigateToCountryCode = onJumpCountry || (() => {});
}

/* ========================
   VIEW 2: DISCOVER
   ======================== */
let discoverLoaded = false;
export async function renderDiscoverView() {
  const moodGrid = $('#moodGrid');
  if (moodGrid && !moodGrid.children.length) {
    MOODS.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mood-card';
      btn.style.background = m.bg;
      btn.dataset.tag = m.tag;
      btn.innerHTML = `<span class="mood-emoji">${m.emoji}</span><span class="mood-name">${m.name}</span><span class="mood-desc">${m.desc}</span>`;
      btn.addEventListener('click', () => loadMood(m));
      moodGrid.appendChild(btn);
    });
  }

  const regionRow = $('#regionRow');
  if (regionRow && !regionRow.children.length) {
    REGIONS.forEach((r) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'region-chip';
      btn.textContent = r.name;
      btn.addEventListener('click', () => {
        vibrate(8);
        navigateToCountryCode(r.hubCode);
      });
      regionRow.appendChild(btn);
    });
  }

  if (discoverLoaded) return;
  discoverLoaded = true;

  const listEl = $('#trendingList');
  listEl.innerHTML = renderSkeleton(5);
  try {
    const stations = await fetchTrendingStations(24);
    state.trendingStations = stations;
    renderStationContainer(listEl, stations, true);

    const heroPlayBtn = $('#heroPlayBtn');
    if (heroPlayBtn && stations.length) {
      $('#heroTitle').textContent = stations[0].name || 'Live Global Spotlight';
      $('#heroDesc').textContent = `Trending now from ${stations[0].country || 'worldwide'} — tap to jump straight into the live broadcast.`;
      heroPlayBtn.onclick = () => playStation(stations[0], stations);
    }
  } catch {
    listEl.innerHTML = `<div class="empty-box"><strong>Could not load trending stations</strong><p>Check your internet connection and try again.</p></div>`;
  }
}

async function loadMood(mood) {
  vibrate(8);
  state.activeMood = mood.tag;
  $$('.mood-card').forEach((c) => c.classList.toggle('is-active', c.dataset.tag === mood.tag));
  const titleEl = $('#discoverListTitle');
  const clearBtn = $('#clearMoodBtn');
  if (titleEl) titleEl.textContent = `${mood.emoji} ${mood.name}`;
  if (clearBtn) clearBtn.style.display = 'inline-flex';

  const listEl = $('#trendingList');
  listEl.innerHTML = renderSkeleton(5);
  try {
    const stations = await fetchStationsByTag(mood.tag, 30);
    state.moodStations = stations;
    renderStationContainer(listEl, stations, true);
  } catch {
    listEl.innerHTML = `<div class="empty-box"><strong>No stations found for ${mood.name}</strong><p>Try another mood above.</p></div>`;
  }
}

export function bindDiscoverActions() {
  $('#clearMoodBtn')?.addEventListener('click', () => {
    state.activeMood = null;
    $$('.mood-card').forEach((c) => c.classList.remove('is-active'));
    $('#discoverListTitle').textContent = 'Trending Worldwide';
    $('#clearMoodBtn').style.display = 'none';
    renderStationContainer($('#trendingList'), state.trendingStations, true);
  });
}

/* ========================
   VIEW 3: LIBRARY
   ======================== */
export function renderLibraryView() {
  const container = $('#libraryList');
  if (!container) return;

  $('#libSavedCount').textContent = state.favorites.length;
  $('#customFormCard').style.display = state.libraryTab === 'custom' ? 'block' : 'none';

  let list = state.favorites;
  if (state.libraryTab === 'recent') list = state.recent;
  if (state.libraryTab === 'custom') list = state.customStations;

  const q = ($('#librarySearch')?.value || '').trim().toLowerCase();
  if (q) {
    list = list.filter((s) =>
      String(s.name || '').toLowerCase().includes(q) ||
      String(s.country || '').toLowerCase().includes(q) ||
      String(s.tags || '').toLowerCase().includes(q)
    );
  }

  if (!list.length) {
    const msgs = {
      saved: ['No saved stations yet', 'Tap the heart on any station across the app to save it here.'],
      recent: ['Nothing played yet', 'Stations you tune into will appear here for one-tap replay.'],
      custom: ['No custom streams yet', 'Add any live MP3/AAC radio stream URL above.']
    };
    const [t, p] = msgs[state.libraryTab] || msgs.saved;
    container.innerHTML = `<div class="empty-box"><strong>${t}</strong><p>${p}</p></div>`;
    return;
  }

  container.innerHTML = '';
  list.forEach((s) => {
    const row = buildStationRow(s, {
      showCountry: true,
      onPlay: (st) => playStation(st, list),
      onFav: (st) => {
        toggleFavorite(st);
        renderLibraryView();
      },
      onDelete: state.libraryTab === 'custom' ? (st) => {
        state.customStations = state.customStations.filter((c) => stationId(c) !== stationId(st));
        saveJSON(STORAGE_KEYS.custom, state.customStations);
        showToast('Custom station deleted');
        renderLibraryView();
      } : null
    });
    container.appendChild(row);
  });
}

export function bindLibraryActions() {
  $$('[data-lib-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      vibrate(6);
      state.libraryTab = btn.dataset.libTab;
      $$('[data-lib-tab]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderLibraryView();
    });
  });

  $('#librarySearch')?.addEventListener('input', () => renderLibraryView());

  $('#customStationForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#customName').value.trim();
    const url = $('#customUrl').value.trim();
    const country = $('#customCountry').value.trim() || 'Custom';
    const tags = $('#customGenre').value.trim() || 'live';
    if (!name || !url || !/^https?:\/\//i.test(url)) {
      showToast('Enter a valid station name and http/https URL');
      return;
    }
    const station = {
      stationuuid: `custom-${Date.now()}`,
      name,
      url,
      url_resolved: url,
      country,
      tags,
      isCustom: true
    };
    state.customStations.unshift(station);
    saveJSON(STORAGE_KEYS.custom, state.customStations);
    $('#customStationForm').reset();
    showToast(`Added ${name}`);
    renderLibraryView();
    playStation(station, state.customStations);
  });
}

/* ========================
   VIEW 4: LIVE PULSE
   ======================== */
let cityClockTimer = null;
export function renderPulseView() {
  const cityGrid = $('#cityGrid');
  if (cityGrid && !cityGrid.children.length) {
    LIVE_CITIES.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'city-card';
      btn.innerHTML = `
        <div class="city-top">
          <span class="city-flag">${flagOf(c.code)}</span>
          <span class="city-time" data-tz="${c.tz}">--:--</span>
        </div>
        <div class="city-name">${c.city}</div>
        <div class="city-meta">${c.country} · ${c.vibe}</div>
      `;
      btn.addEventListener('click', () => {
        vibrate(10);
        navigateToCountryCode(c.code);
      });
      cityGrid.appendChild(btn);
    });
  }
  updateCityClocks();
  if (!cityClockTimer) cityClockTimer = setInterval(updateCityClocks, 30000);

  const langGrid = $('#langGrid');
  if (langGrid && !langGrid.children.length) {
    LANGUAGES.forEach((l) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'genre-chip' + (state.activeLang === l.value ? ' is-active' : '');
      btn.textContent = l.label;
      btn.dataset.lang = l.value;
      btn.addEventListener('click', () => loadLanguageStations(l));
      langGrid.appendChild(btn);
    });
  }
}

function updateCityClocks() {
  if (document.hidden || state.route !== 'pulse') return;
  $$('.city-time[data-tz]').forEach((el) => {
    try {
      const now = new Date();
      const timeStr = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: el.dataset.tz
      }).format(now);
      const hour = Number(timeStr.split(':')[0]);
      const icon = (hour >= 6 && hour < 19) ? '☀' : '☾';
      el.innerHTML = `${timeStr}<span class="city-daynight" aria-hidden="true">${icon}</span>`;
    } catch {
      el.textContent = 'LIVE';
    }
  });
}

async function loadLanguageStations(lang) {
  vibrate(8);
  state.activeLang = lang.value;
  $$('#langGrid .genre-chip').forEach((c) => c.classList.toggle('is-active', c.dataset.lang === lang.value));
  const titleEl = $('#pulseListTitle');
  if (titleEl) titleEl.textContent = `${lang.label} Broadcasts`;
  const listEl = $('#pulseList');
  listEl.innerHTML = renderSkeleton(5);
  try {
    const stations = await fetchStationsByLanguage(lang.value, 30);
    state.pulseStations = stations;
    renderStationContainer(listEl, stations, true);
  } catch {
    listEl.innerHTML = `<div class="empty-box"><strong>Could not load ${lang.label} stations</strong><p>Please try again in a moment.</p></div>`;
  }
}

/* ========================
   VIEW 5: SETTINGS
   ======================== */
export function renderSettingsView() {
  const swatchBox = $('#themeSwatches');
  if (swatchBox && !swatchBox.children.length) {
    THEMES.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch' + (state.settings.theme === t.id ? ' is-active' : '');
      btn.title = t.name;
      btn.setAttribute('aria-label', t.name);
      btn.dataset.themeId = t.id;
      btn.innerHTML = `<span class="swatch-fill" style="background:${t.hex};"></span>`;
      btn.addEventListener('click', () => {
        vibrate(8);
        state.settings.theme = t.id;
        saveJSON(STORAGE_KEYS.settings, state.settings);
        applyTheme(t.id);
        syncGlobeAccent();
        $$('.swatch').forEach((s) => s.classList.toggle('is-active', s.dataset.themeId === t.id));
        showToast(`Theme: ${t.name}`);
      });
      swatchBox.appendChild(btn);
    });
  }

  $('#toggleRotate')?.classList.toggle('is-on', Boolean(state.settings.autoRotate));
  $('#toggleAtmo')?.classList.toggle('is-on', Boolean(state.settings.atmosphere));
  $('#toggleStars')?.classList.toggle('is-on', Boolean(state.settings.stars));
  $('#toggleLabels')?.classList.toggle('is-on', Boolean(state.settings.labels ?? true));
  $('#toggleClouds')?.classList.toggle('is-on', Boolean(state.settings.clouds ?? true));
  const defSleep = $('#defaultSleepSelect');
  if (defSleep) defSleep.value = String(state.settings.defaultSleep || 0);
}

export function bindSettingsActions() {
  $('#toggleRotate')?.addEventListener('click', (e) => {
    state.settings.autoRotate = !state.settings.autoRotate;
    e.currentTarget.classList.toggle('is-on', state.settings.autoRotate);
    $('#rotateToggleBtn')?.classList.toggle('is-active', state.settings.autoRotate);
    setGlobeAutoRotate(state.settings.autoRotate);
    saveJSON(STORAGE_KEYS.settings, state.settings);
    vibrate(8);
  });

  $('#toggleAtmo')?.addEventListener('click', (e) => {
    state.settings.atmosphere = !state.settings.atmosphere;
    e.currentTarget.classList.toggle('is-on', state.settings.atmosphere);
    setGlobeAtmosphere(state.settings.atmosphere);
    saveJSON(STORAGE_KEYS.settings, state.settings);
    vibrate(8);
  });

  $('#toggleStars')?.addEventListener('click', (e) => {
    state.settings.stars = !state.settings.stars;
    e.currentTarget.classList.toggle('is-on', state.settings.stars);
    setGlobeStars(state.settings.stars);
    saveJSON(STORAGE_KEYS.settings, state.settings);
    vibrate(8);
  });

  $('#toggleLabels')?.addEventListener('click', (e) => {
    state.settings.labels = !(state.settings.labels ?? true);
    e.currentTarget.classList.toggle('is-on', state.settings.labels);
    setGlobeLabels(state.settings.labels);
    saveJSON(STORAGE_KEYS.settings, state.settings);
    vibrate(8);
  });

  $('#toggleClouds')?.addEventListener('click', (e) => {
    state.settings.clouds = !(state.settings.clouds ?? true);
    e.currentTarget.classList.toggle('is-on', state.settings.clouds);
    setGlobeClouds(state.settings.clouds);
    saveJSON(STORAGE_KEYS.settings, state.settings);
    vibrate(8);
  });

  $('#defaultSleepSelect')?.addEventListener('change', (e) => {
    const mins = Number(e.target.value) || 0;
    state.settings.defaultSleep = mins;
    saveJSON(STORAGE_KEYS.settings, state.settings);
    setSleepTimer(mins);
  });

  $('#clearCacheBtn')?.addEventListener('click', () => {
    clearSessionCache();
    showToast('Station cache cleared');
  });

  $('#exportFavsBtn')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ favorites: state.favorites, custom: state.customStations }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'wavora-backup.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Backup exported');
  });

  $('#clearRecentBtn')?.addEventListener('click', () => {
    state.recent = [];
    saveJSON(STORAGE_KEYS.recent, []);
    showToast('Recent history cleared');
    renderLibraryView();
  });

  $('#resetAppBtn')?.addEventListener('click', () => {
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    clearSessionCache();
    state.favorites = [];
    state.recent = [];
    state.customStations = [];
    updateSavedBadges();
    showToast('App data reset');
    renderLibraryView();
  });
}

function renderStationContainer(container, items, showCountry = false) {
  if (!container) return;
  if (!items.length) {
    container.innerHTML = `<div class="empty-box"><strong>No stations found</strong><p>Try another filter or explore the globe.</p></div>`;
    return;
  }
  container.innerHTML = '';
  items.forEach((s) => {
    container.appendChild(buildStationRow(s, {
      showCountry,
      onPlay: (st) => playStation(st, items),
      onFav: (st) => toggleFavorite(st)
    }));
  });
}
