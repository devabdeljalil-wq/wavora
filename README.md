# WAVORA — World Radio Globe

A mobile-first, multi-view progressive web app (PWA) for discovering live radio stations across the world on an interactive 3D globe.

## Features
- **3D Globe (`#globe`)** — Interactive Three.js globe with batched borders, Fresnel atmospheric halo, starfield, animated beacon pin, camera fly-to, and a harmonious draggable bottom sheet.
- **Discover (`#discover`)** — Curated spotlight broadcast, mood cards, regional jump links, and global trending stations.
- **Live Pulse (`#pulse`)** — Live local clocks across iconic radio capitals and language-based broadcast discovery.
- **Library (`#library`)** — Saved favorites, recent plays, and custom live stream URLs stored locally.
- **Settings (`#settings`)** — 4 accent themes (synced with the 3D globe beacon), globe visual toggles, sleep timer, cache controls, and JSON backup export.

## Stack
- Vanilla HTML, CSS, ES Modules
- Three.js (3D globe)
- Radio-Browser API & REST Countries API
- Service Worker + Web App Manifest (PWA)
