// Fast cached API client for Radio-Browser & RestCountries
import { STORAGE_KEYS } from './config.js';
import { state, cacheRead, cacheWrite } from './state.js';

export async function getApiHost() {
  if (state.apiHost) return state.apiHost;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.apiHost);
    if (saved && saved.startsWith('https://')) {
      state.apiHost = saved;
      return saved;
    }
  } catch {}
  try {
    const list = await fetch('https://all.api.radio-browser.info/json/servers').then((r) => r.json());
    if (Array.isArray(list) && list.length) {
      state.apiHost = `https://${list[Math.floor(Math.random() * list.length)].name}`;
      try { localStorage.setItem(STORAGE_KEYS.apiHost, state.apiHost); } catch {}
      return state.apiHost;
    }
  } catch {}
  state.apiHost = 'https://de1.api.radio-browser.info';
  return state.apiHost;
}

export async function fetchCountryDetails(name, code) {
  const key = `wavora_meta_${code || name.toLowerCase()}`;
  const cached = cacheRead(key);
  if (cached) return cached;
  try {
    const url = code
      ? `https://restcountries.com/v3.1/alpha/${code}`
      : `https://restcountries.com/v3.1/name/${encodeURIComponent(name)}?fullText=true`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const details = Array.isArray(data) ? data[0] : data;
    if (details) cacheWrite(key, details);
    return details || null;
  } catch {
    return null;
  }
}

export async function fetchStationsByCountry(name, code) {
  const key = `wavora_st_${code || name.toLowerCase()}`;
  const cached = cacheRead(key);
  if (cached) return cached;

  const host = await getApiHost();
  const endpoint = code && /^[A-Z]{2}$/.test(code)
    ? `/json/stations/bycountrycodeexact/${encodeURIComponent(code)}`
    : `/json/stations/bycountryexact/${encodeURIComponent(name)}`;
  const res = await fetch(`${host}${endpoint}?hidebroken=true&limit=600&order=clickcount&reverse=true`);
  if (!res.ok) throw new Error('Directory unreachable');
  let list = await res.json();

  if (!Array.isArray(list) || !list.length) {
    const fb = await fetch(`${host}/json/stations/bycountry/${encodeURIComponent(name)}?hidebroken=true&limit=250&order=clickcount&reverse=true`);
    if (fb.ok) list = await fb.json();
  }
  const clean = Array.isArray(list) ? list : [];
  cacheWrite(key, clean);
  return clean;
}

export async function fetchTrendingStations(limit = 30) {
  const key = `wavora_trending_${limit}`;
  const cached = cacheRead(key);
  if (cached) return cached;
  const host = await getApiHost();
  const res = await fetch(`${host}/json/stations/topclick/${limit}?hidebroken=true`);
  if (!res.ok) throw new Error('Trending unavailable');
  const data = await res.json();
  const clean = Array.isArray(data) ? data : [];
  cacheWrite(key, clean);
  return clean;
}

export async function fetchStationsByTag(tag, limit = 40) {
  const key = `wavora_tag_${tag}_${limit}`;
  const cached = cacheRead(key);
  if (cached) return cached;
  const host = await getApiHost();
  const res = await fetch(`${host}/json/stations/bytag/${encodeURIComponent(tag)}?hidebroken=true&limit=${limit}&order=clickcount&reverse=true`);
  if (!res.ok) throw new Error('Tag unavailable');
  const data = await res.json();
  const clean = Array.isArray(data) ? data : [];
  cacheWrite(key, clean);
  return clean;
}

export async function fetchStationsByLanguage(lang, limit = 40) {
  const key = `wavora_lang_${lang}_${limit}`;
  const cached = cacheRead(key);
  if (cached) return cached;
  const host = await getApiHost();
  const res = await fetch(`${host}/json/stations/bylanguage/${encodeURIComponent(lang)}?hidebroken=true&limit=${limit}&order=clickcount&reverse=true`);
  if (!res.ok) throw new Error('Language unavailable');
  const data = await res.json();
  const clean = Array.isArray(data) ? data : [];
  cacheWrite(key, clean);
  return clean;
}

export function registerStationClick(uuid) {
  if (!uuid || String(uuid).startsWith('custom-')) return;
  getApiHost().then((host) => fetch(`${host}/json/url/${uuid}`).catch(() => {})).catch(() => {});
}
