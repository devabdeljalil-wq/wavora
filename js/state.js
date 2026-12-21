// Centralized App State & Storage Helpers
import { STORAGE_KEYS, CACHE_TTL, DEFAULT_SETTINGS } from './config.js';

export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function cacheRead(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() - parsed.ts > CACHE_TTL) {
      sessionStorage.removeItem(key);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function cacheWrite(key, data) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {}
}

export function clearSessionCache() {
  try {
    sessionStorage.clear();
  } catch {}
}

export const state = {
  route: 'globe',
  countries: [],
  selectedFeature: null,
  selectedCode: 'MA',
  stations: [],
  filteredStations: [],
  queue: [],
  renderLimit: 60,
  globeTab: 'explore',
  libraryTab: 'saved',
  activeGenre: 'all',
  searchQuery: '',
  currentStation: null,
  isPlaying: false,
  isBuffering: false,
  favorites: loadJSON(STORAGE_KEYS.favorites, []),
  recent: loadJSON(STORAGE_KEYS.recent, []),
  customStations: loadJSON(STORAGE_KEYS.custom, []),
  settings: { ...DEFAULT_SETTINGS, ...loadJSON(STORAGE_KEYS.settings, {}) },
  requestToken: 0,
  apiHost: null,
  sheetSnap: 'half',
  activeMood: null,
  activeLang: null,
  trendingStations: [],
  moodStations: [],
  pulseStations: [],
  sleepMinutes: 0,
  sleepEndTime: 0,
  sleepInterval: null,
  lastVolume: 0.9
};

export function stationId(s) {
  return s ? (s.stationuuid || s.url_resolved || s.url || '') : '';
}

export function isSaved(station) {
  const id = stationId(station);
  if (!id) return false;
  return state.favorites.some((f) => stationId(f) === id);
}

export function serializeStation(s) {
  return {
    stationuuid: s.stationuuid || `custom-${Date.now()}`,
    name: s.name || 'Live Station',
    url: s.url || s.url_resolved,
    url_resolved: s.url_resolved || s.url,
    favicon: s.favicon || '',
    country: s.country || 'Custom',
    countrycode: s.countrycode || '',
    tags: s.tags || '',
    language: s.language || '',
    codec: s.codec || '',
    bitrate: s.bitrate || 0,
    isCustom: Boolean(s.isCustom)
  };
}
