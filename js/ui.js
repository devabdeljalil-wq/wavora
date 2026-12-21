// UI Utilities: Toasts, Ripples, Formatting, Station Row Builder, Skeletons
import { state, stationId, isSaved } from './state.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function vibrate(ms = 9) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch {}
}

export function escapeHTML(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

export function flagOf(code) {
  if (!code || code.length !== 2) return '🌐';
  return [...code.toUpperCase()].map((c) => String.fromCodePoint(127397 + c.charCodeAt(0))).join('');
}

export function nameOf(f) {
  return f?.properties?.ADMIN || f?.properties?.name || f?.properties?.NAME || 'Selected country';
}

export function isoOf(f) {
  const p = f?.properties || {};
  for (const k of ['ISO3166-1-Alpha-2', 'ISO_A2', 'iso_a2', 'WB_A2', 'POSTAL']) {
    const v = String(p[k] || '').toUpperCase();
    if (/^[A-Z]{2}$/.test(v) && v !== '-99') return v;
  }
  return '';
}

export function monogram(name) {
  const parts = String(name || 'W').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase() || 'W';
}

export function tileGradient(seed) {
  const palettes = [
    ['#143d44', '#0b1c24'],
    ['#26384d', '#101824'],
    ['#3d2e22', '#191412'],
    ['#1b3d33', '#0b1b17'],
    ['#352b44', '#14111c'],
    ['#1c3547', '#0e1923']
  ];
  let hash = 0;
  const s = String(seed || 'W');
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) | 0;
  const [a, b] = palettes[Math.abs(hash) % palettes.length];
  return `linear-gradient(145deg, ${a}, ${b})`;
}

let toastTimer = null;
export function showToast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2500);
}

export function renderSkeleton(count = 6) {
  let html = '';
  for (let i = 0; i < count; i++) {
    html += `<div class="skel-row"><div class="skel-box skel-art"></div><div class="skel-lines"><div class="skel-box skel-l1"></div><div class="skel-box skel-l2"></div></div><div class="skel-box skel-btn"></div></div>`;
  }
  return html;
}

export function createArtEl(station, cls = 'st-art') {
  const box = document.createElement('div');
  box.className = cls;
  box.style.background = tileGradient(station.name || 'W');
  const fallback = () => { box.textContent = monogram(station.name); };
  if (station.favicon) {
    const img = document.createElement('img');
    img.src = station.favicon;
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = fallback;
    box.appendChild(img);
  } else {
    fallback();
  }
  return box;
}

export function buildStationRow(station, { showCountry = false, onPlay, onFav, onDelete } = {}) {
  const id = stationId(station);
  const currentId = stationId(state.currentStation);
  const active = id && id === currentId;
  const saved = isSaved(station);

  const row = document.createElement('div');
  row.className = 'station-item' + (active ? ' is-playing' : '');
  row.dataset.sid = id;
  row.addEventListener('click', () => onPlay?.(station));

  const art = createArtEl(station, 'st-art');

  const body = document.createElement('div');
  body.className = 'st-body';
  const title = document.createElement('div');
  title.className = 'st-title';
  title.textContent = station.name || 'Live Station';
  const meta = document.createElement('div');
  meta.className = 'st-meta';
  const tags = String(station.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 2).join(' · ');
  meta.textContent = [
    showCountry ? station.country : null,
    tags,
    station.codec ? station.codec.toUpperCase() : null,
    station.bitrate ? `${station.bitrate}k` : null
  ].filter(Boolean).join('  •  ') || 'LIVE STREAM';
  body.append(title, meta);

  const actions = document.createElement('div');
  actions.className = 'st-actions';

  if (onDelete) {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'st-fav';
    delBtn.setAttribute('aria-label', 'Delete custom station');
    delBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>`;
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onDelete(station);
    });
    actions.appendChild(delBtn);
  }

  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = 'st-fav' + (saved ? ' is-saved' : '');
  favBtn.setAttribute('aria-label', 'Save station');
  favBtn.innerHTML = `<svg width="17" height="17" viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-4.5-9.5-8.5C.5 9 2.5 5 6.8 5c2.1 0 3.7 1.1 5.2 2.8C13.5 6.1 15.1 5 17.2 5 21.5 5 23.5 9 21.5 12.5 19 16.5 12 21 12 21Z"/></svg>`;
  favBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onFav?.(station);
    const nowSaved = isSaved(station);
    favBtn.classList.toggle('is-saved', nowSaved);
    favBtn.classList.remove('heart-pop');
    void favBtn.offsetWidth;
    favBtn.classList.add('heart-pop');
    favBtn.querySelector('svg').setAttribute('fill', nowSaved ? 'currentColor' : 'none');
  });

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'st-play';
  playBtn.setAttribute('aria-label', `Play ${station.name}`);
  playBtn.innerHTML = active
    ? `<span class="eq-bars${state.isPlaying ? '' : ' is-paused'}"><i></i><i></i><i></i></span>`
    : `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>`;

  actions.append(favBtn, playBtn);
  row.append(art, body, actions);
  return row;
}

export function initRipples() {
  const SELECTOR = 'button, .quick-chip, .genre-chip, .tab-btn, .country-tile, .station-item, .mini-tap, .mood-card, .city-card, .region-chip, .nav-item, .side-link';
  document.addEventListener('pointerdown', (e) => {
    const target = e.target.closest(SELECTOR);
    if (!target || target.disabled) return;
    if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
    target.classList.add('has-ripple');
    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 0.9;
    const dot = document.createElement('span');
    dot.className = 'ripple-dot';
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    dot.style.left = `${e.clientX - rect.left - size / 2}px`;
    dot.style.top = `${e.clientY - rect.top - size / 2}px`;
    target.appendChild(dot);
    setTimeout(() => dot.remove(), 560);
  }, { passive: true });
}

export function applyTheme(themeId) {
  if (themeId === 'teal') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', themeId);
}
