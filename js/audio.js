// Audio Engine: Playback, Visualizer, Favorites, Recent, Sleep Timer, MediaSession
import { STORAGE_KEYS } from './config.js';
import { state, stationId, isSaved, saveJSON, serializeStation } from './state.js';
import { registerStationClick } from './api.js';
import { $, $$, flagOf, monogram, tileGradient, escapeHTML, showToast, vibrate } from './ui.js';

let audioEl = null;
let onStateChange = () => {};
const vizBars = [];
const VIZ_COUNT = 28;

export function initAudio(el, callback) {
  audioEl = el;
  onStateChange = callback || (() => {});
  audioEl.volume = state.settings.defaultVolume ?? 0.9;
  state.lastVolume = audioEl.volume;

  const volSlider = $('#volumeSlider');
  if (volSlider) {
    volSlider.value = audioEl.volume;
    $('#volumeLabel').textContent = `${Math.round(audioEl.volume * 100)}%`;
  }

  // Build visualizer bars
  const vizEl = $('#npVisualizer');
  if (vizEl && !vizEl.children.length) {
    for (let i = 0; i < VIZ_COUNT; i++) {
      const span = document.createElement('span');
      vizEl.appendChild(span);
      vizBars.push(span);
    }
  }
  requestAnimationFrame(tickVisualizer);

  audioEl.addEventListener('playing', () => {
    state.isBuffering = false;
    state.isPlaying = true;
    updatePlayerUI();
    onStateChange();
  });

  audioEl.addEventListener('waiting', () => {
    state.isBuffering = true;
    updatePlayerUI();
  });

  audioEl.addEventListener('pause', () => {
    state.isBuffering = false;
    state.isPlaying = false;
    updatePlayerUI();
    onStateChange();
  });

  audioEl.addEventListener('error', () => {
    state.isBuffering = false;
    state.isPlaying = false;
    if (state.currentStation) {
      updatePlayerUI();
      showToast('Stream offline — try another station');
      onStateChange();
    }
  });
}

function tickVisualizer(t = 0) {
  requestAnimationFrame(tickVisualizer);
  if (document.hidden) return;
  const open = $('#nowPlaying')?.classList.contains('is-open');
  if (!open) return;

  for (let i = 0; i < vizBars.length; i++) {
    if (!state.isPlaying) {
      vizBars[i].style.height = '5px';
      continue;
    }
    const center = 1 - Math.abs(i - (VIZ_COUNT - 1) / 2) / (VIZ_COUNT / 2);
    const wave = Math.sin(t * 0.0052 + i * 0.48) * 0.5 + 0.5;
    const ripple = Math.cos(t * 0.0085 - i * 0.72) * 0.5 + 0.5;
    const h = 5 + (wave * 0.65 + ripple * 0.35) * 28 * (0.4 + center * 0.65);
    vizBars[i].style.height = `${h.toFixed(1)}px`;
  }
}

export function playStation(station, queue) {
  const url = station?.url_resolved || station?.url;
  if (!url || !audioEl) {
    showToast('Stream URL unavailable');
    return;
  }
  vibrate(12);
  if (Array.isArray(queue) && queue.length) state.queue = queue;

  state.currentStation = station;
  state.isBuffering = true;
  state.isPlaying = false;
  pushRecent(station);
  updatePlayerUI();
  onStateChange();

  audioEl.setAttribute('crossorigin', 'anonymous');
  audioEl.src = url;
  audioEl.play().catch(() => {
    // Fallback for radio servers without CORS headers
    audioEl.removeAttribute('crossorigin');
    audioEl.src = url;
    audioEl.play().catch(() => {
      state.isBuffering = false;
      state.isPlaying = false;
      updatePlayerUI();
      showToast('Stream could not play — try another');
      onStateChange();
    });
  });

  registerStationClick(station.stationuuid);
}

export function togglePlayPause() {
  if (!state.currentStation) {
    const fallbackList = state.queue.length ? state.queue : (state.filteredStations.length ? state.filteredStations : state.stations);
    if (fallbackList.length) playStation(fallbackList[0], fallbackList);
    else showToast('Tap a station to start listening');
    return;
  }
  vibrate(10);
  if (audioEl.paused) {
    state.isBuffering = true;
    updatePlayerUI();
    audioEl.play().catch(() => {
      state.isBuffering = false;
      updatePlayerUI();
      showToast('Could not resume stream');
    });
  } else {
    audioEl.pause();
  }
}

export function playAdjacent(step) {
  const list = state.queue.length ? state.queue : state.stations;
  if (!list.length) return;
  const curId = stationId(state.currentStation);
  const idx = list.findIndex((s) => stationId(s) === curId);
  const nextIdx = idx < 0 ? 0 : (idx + step + list.length) % list.length;
  playStation(list[nextIdx], list);
}

export function playRandom() {
  const list = state.queue.length ? state.queue : (state.trendingStations.length ? state.trendingStations : state.stations);
  if (!list.length) return;
  playStation(list[Math.floor(Math.random() * list.length)], list);
}

export function toggleFavorite(station) {
  if (!station) return;
  vibrate(10);
  const id = stationId(station);
  const idx = state.favorites.findIndex((f) => stationId(f) === id);
  if (idx >= 0) {
    state.favorites.splice(idx, 1);
    showToast('Removed from Saved');
  } else {
    state.favorites.unshift(serializeStation(station));
    showToast('Saved to Favorites');
  }
  saveJSON(STORAGE_KEYS.favorites, state.favorites);
  updateSavedBadges();
  syncFavButtons();
  onStateChange();
}

function pushRecent(station) {
  const id = stationId(station);
  state.recent = state.recent.filter((r) => stationId(r) !== id);
  state.recent.unshift(serializeStation(station));
  state.recent = state.recent.slice(0, 45);
  saveJSON(STORAGE_KEYS.recent, state.recent);
}

export function updateSavedBadges() {
  const n = state.favorites.length;
  const ids = ['#savedCount', '#libSavedCount', '#sideSavedCount'];
  ids.forEach((sel) => {
    const el = $(sel);
    if (el) el.textContent = n;
  });
  const navBadge = $('#navSavedBadge');
  if (navBadge) {
    navBadge.textContent = n > 99 ? '99+' : n;
    navBadge.classList.toggle('is-visible', n > 0);
  }
}

export function syncFavButtons() {
  const saved = isSaved(state.currentStation);
  const miniFav = $('#miniFavBtn');
  if (miniFav) {
    miniFav.style.color = saved ? 'var(--accent-2)' : '';
    miniFav.querySelector('svg')?.setAttribute('fill', saved ? 'currentColor' : 'none');
  }
  const npFav = $('#npFavBtn');
  if (npFav) {
    npFav.classList.toggle('is-saved', saved);
    npFav.querySelector('svg')?.setAttribute('fill', saved ? 'currentColor' : 'none');
  }
}

export function updatePlayIcons() {
  const pauseSvg = '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>';
  const playSvg = '<path d="M8 5.5v13l11-6.5z"/>';
  const spinSvg = '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-dasharray="38 20" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite"/></circle>';

  const markup = state.isBuffering ? spinSvg : (state.isPlaying ? pauseSvg : playSvg);
  const miniIcon = $('#miniPlayIcon');
  const npIcon = $('#npPlayIcon');
  if (miniIcon) miniIcon.innerHTML = markup;
  if (npIcon) npIcon.innerHTML = markup;
  $('#nowPlaying')?.classList.toggle('is-playing', state.isPlaying);
  $('#miniPlayer')?.classList.toggle('is-playing', state.isPlaying);
  const topStatus = $('#topStatusText');
  if (topStatus) topStatus.textContent = state.isPlaying ? 'ON AIR' : 'LIVE WORLD';
}

export function updatePlayerUI() {
  const s = state.currentStation;
  if (!s) {
    updatePlayIcons();
    syncFavButtons();
    return;
  }

  $('#miniPlayer')?.classList.add('has-stream');
  $('#miniTitle').textContent = s.name || 'Live Station';
  const statusLabel = state.isBuffering ? 'CONNECTING' : (state.isPlaying ? 'LIVE' : 'PAUSED');
  $('#miniSub').innerHTML = `<span class="state-tag">${statusLabel}</span><span>${escapeHTML(s.country || 'World Radio')}</span>`;

  renderArtBox($('#miniArt'), s);
  renderArtBox($('#npDisc'), s);

  $('#npTitle').textContent = s.name || 'Live Station';
  $('#npCountry').textContent = `${flagOf(s.countrycode)} ${s.country || 'Global Broadcast'}`;

  const badges = [`<span class="np-badge is-live">${state.isBuffering ? 'Buffering' : (state.isPlaying ? 'On Air' : 'Paused')}</span>`];
  if (s.codec) badges.push(`<span class="np-badge">${escapeHTML(s.codec)}</span>`);
  if (s.bitrate) badges.push(`<span class="np-badge">${escapeHTML(s.bitrate)} kbps</span>`);
  const tag = String(s.tags || '').split(',')[0]?.trim();
  if (tag) badges.push(`<span class="np-badge">${escapeHTML(tag)}</span>`);
  $('#npBadges').innerHTML = badges.join('');

  syncFavButtons();
  updatePlayIcons();

  // Sync active equalizer state on visible rows without full re-render
  const curId = stationId(s);
  $$('.station-item').forEach((row) => {
    const active = row.dataset.sid && row.dataset.sid === curId;
    row.classList.toggle('is-playing', active);
    const btn = row.querySelector('.st-play');
    if (btn) {
      btn.innerHTML = active
        ? `<span class="eq-bars${state.isPlaying ? '' : ' is-paused'}"><i></i><i></i><i></i></span>`
        : `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>`;
    }
  });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: s.name || 'WAVORA Radio',
        artist: s.country || 'Live World Broadcast',
        album: 'WAVORA',
        artwork: s.favicon ? [{ src: s.favicon, sizes: '256x256', type: 'image/png' }] : []
      });
      navigator.mediaSession.setActionHandler('play', () => audioEl.play());
      navigator.mediaSession.setActionHandler('pause', () => audioEl.pause());
      navigator.mediaSession.setActionHandler('nexttrack', () => playAdjacent(1));
      navigator.mediaSession.setActionHandler('previoustrack', () => playAdjacent(-1));
    } catch {}
  }
}

function renderArtBox(el, s) {
  if (!el) return;
  el.innerHTML = '';
  el.style.background = tileGradient(s.name || 'W');
  if (s.favicon) {
    const img = document.createElement('img');
    img.src = s.favicon;
    img.alt = '';
    img.onerror = () => { el.textContent = monogram(s.name); };
    el.appendChild(img);
  } else {
    el.textContent = monogram(s.name);
  }
}

export function setVolume(v) {
  if (!audioEl) return;
  audioEl.volume = v;
  if (v > 0) state.lastVolume = v;
  const slider = $('#volumeSlider');
  if (slider) slider.value = v;
  const label = $('#volumeLabel');
  if (label) label.textContent = `${Math.round(v * 100)}%`;
}

export function cycleSleepTimer() {
  const STEPS = [0, 15, 30, 60];
  const next = STEPS[(STEPS.indexOf(state.sleepMinutes) + 1) % STEPS.length];
  setSleepTimer(next);
}

export function setSleepTimer(minutes) {
  state.sleepMinutes = minutes;
  clearInterval(state.sleepInterval);
  const btn = $('#sleepTimerBtn');
  if (minutes === 0) {
    btn?.classList.remove('is-active');
    if (btn) btn.textContent = 'Sleep';
    showToast('Sleep timer off');
    return;
  }
  state.sleepEndTime = Date.now() + minutes * 60000;
  btn?.classList.add('is-active');
  if (btn) btn.textContent = `${minutes}m left`;
  showToast(`Sleep timer set for ${minutes} min`);
  state.sleepInterval = setInterval(() => {
    const leftMs = state.sleepEndTime - Date.now();
    if (leftMs <= 0) {
      clearInterval(state.sleepInterval);
      audioEl?.pause();
      state.sleepMinutes = 0;
      btn?.classList.remove('is-active');
      if (btn) btn.textContent = 'Sleep';
      showToast('Sleep timer ended');
    } else if (btn) {
      btn.textContent = `${Math.ceil(leftMs / 60000)}m left`;
    }
  }, 15000);
}
