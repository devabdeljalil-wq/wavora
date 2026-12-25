// WAVORA Configuration & Curated Content
export const STORAGE_KEYS = {
  favorites: 'wavora_favorites_v3',
  recent: 'wavora_recent_v3',
  custom: 'wavora_custom_v3',
  settings: 'wavora_settings_v3',
  apiHost: 'wavora_api_host_v3'
};

export const CACHE_TTL = 10 * 60 * 1000;

export const QUICK_HUBS = [
  { name: 'Morocco', code: 'MA' },
  { name: 'France', code: 'FR' },
  { name: 'Japan', code: 'JP' },
  { name: 'United Kingdom', code: 'GB' },
  { name: 'United States of America', label: 'USA', code: 'US' },
  { name: 'Brazil', code: 'BR' },
  { name: 'Egypt', code: 'EG' },
  { name: 'Spain', code: 'ES' },
  { name: 'South Korea', code: 'KR' },
  { name: 'Germany', code: 'DE' },
  { name: 'Turkey', code: 'TR' },
  { name: 'India', code: 'IN' }
];

export const MOODS = [
  { id: 'lofi', emoji: '🌙', name: 'Late Night', desc: 'Lo-fi & ambient', bg: 'linear-gradient(145deg, #16233a, #0b111d)', tag: 'lofi' },
  { id: 'chill', emoji: '☕', name: 'Focus & Study', desc: 'Calm instrumentals', bg: 'linear-gradient(145deg, #153130, #0b191c)', tag: 'chill' },
  { id: 'jazz', emoji: '🎷', name: 'Classic Jazz', desc: 'Smooth & vinyl', bg: 'linear-gradient(145deg, #3a2a1d, #161210)', tag: 'jazz' },
  { id: 'pop', emoji: '⚡', name: 'Morning Energy', desc: 'Upbeat hits', bg: 'linear-gradient(145deg, #1d3540, #0f1b24)', tag: 'pop' },
  { id: 'news', emoji: '🎙️', name: 'World News', desc: 'Live journalism', bg: 'linear-gradient(145deg, #2b2938, #12121a)', tag: 'news' },
  { id: 'electronic', emoji: '🎛️', name: 'Electronic', desc: 'Deep & house', bg: 'linear-gradient(145deg, #173440, #0a1720)', tag: 'electronic' },
  { id: 'rock', emoji: '🎸', name: 'Road Trip', desc: 'Rock & indie', bg: 'linear-gradient(145deg, #3c2222, #170f10)', tag: 'rock' },
  { id: 'arabic', emoji: '🕌', name: 'Arabic & Maghreb', desc: 'Regional classics', bg: 'linear-gradient(145deg, #2d3020, #13160f)', tag: 'arabic' }
];

export const REGIONS = [
  { name: 'Africa', hubCode: 'MA' },
  { name: 'Europe', hubCode: 'FR' },
  { name: 'Asia', hubCode: 'JP' },
  { name: 'North America', hubCode: 'US' },
  { name: 'South America', hubCode: 'BR' },
  { name: 'Oceania', hubCode: 'AU' }
];

export const LIVE_CITIES = [
  { city: 'Casablanca', country: 'Morocco', code: 'MA', tz: 'Africa/Casablanca', vibe: 'Maghreb · Pop' },
  { city: 'Paris', country: 'France', code: 'FR', tz: 'Europe/Paris', vibe: 'Culture · Electro' },
  { city: 'Tokyo', country: 'Japan', code: 'JP', tz: 'Asia/Tokyo', vibe: 'J-Pop · City Pop' },
  { city: 'London', country: 'UK', code: 'GB', tz: 'Europe/London', vibe: 'Indie · News' },
  { city: 'New York', country: 'USA', code: 'US', tz: 'America/New_York', vibe: 'Hip-Hop · Jazz' },
  { city: 'Cairo', country: 'Egypt', code: 'EG', tz: 'Africa/Cairo', vibe: 'Arabic · Classics' },
  { city: 'São Paulo', country: 'Brazil', code: 'BR', tz: 'America/Sao_Paulo', vibe: 'MPB · Samba' },
  { city: 'Seoul', country: 'South Korea', code: 'KR', tz: 'Asia/Seoul', vibe: 'K-Pop · Chill' }
];

export const LANGUAGES = [
  { label: 'Arabic', value: 'arabic' },
  { label: 'French', value: 'french' },
  { label: 'English', value: 'english' },
  { label: 'Spanish', value: 'spanish' },
  { label: 'Japanese', value: 'japanese' },
  { label: 'Portuguese', value: 'portuguese' },
  { label: 'German', value: 'german' },
  { label: 'Korean', value: 'korean' }
];

export const THEMES = [
  { id: 'teal', name: 'Signal Teal', hex: '#49dfc2' },
  { id: 'amber', name: 'Sahara Amber', hex: '#f0b65e' },
  { id: 'cyan', name: 'Ocean Cyan', hex: '#56ccf2' },
  { id: 'coral', name: 'Crimson Air', hex: '#ff7a6b' }
];

export const DEFAULT_SETTINGS = {
  theme: 'teal',
  autoRotate: true,
  atmosphere: true,
  stars: true,
  labels: true,
  clouds: true,
  defaultVolume: 0.9,
  defaultSleep: 0
};
