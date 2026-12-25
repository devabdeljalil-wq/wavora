// Realistic, Lightweight 3D Globe Module with Dynamic Zoom-Aware Country Labels
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { state } from './state.js';
import { $, vibrate, nameOf, isoOf } from './ui.js';

let scene, camera, renderer, controls, earthGroup, earthMesh, cloudMesh;
let borderGroup, highlightGroup, beaconGroup, beaconDot, beaconRing, starField, atmosphere;
let atmoUniforms;
let labelLayer = null;
let labelItems = [];
let targetCamDir = null;
let isFlying = false;
let pulsePhase = 0;
let onSelectCountry = () => {};
let lastProjUpdate = 0;

// Priority countries always legible even from higher altitudes
const PRIORITY_CODES = new Set([
  'MA', 'FR', 'ES', 'GB', 'DE', 'IT', 'PT', 'NL', 'TR', 'GR', 'PL', 'SE', 'NO', 'UA', 'RU',
  'US', 'CA', 'MX', 'BR', 'AR', 'CO', 'CL', 'PE',
  'EG', 'DZ', 'TN', 'NG', 'ZA', 'KE', 'ET', 'SA', 'AE', 'IQ', 'IR',
  'IN', 'CN', 'JP', 'KR', 'ID', 'TH', 'VN', 'PH', 'PK', 'AU', 'NZ'
]);

const SHORT_NAMES = {
  'United States of America': 'USA',
  'United Kingdom': 'UK',
  'United Arab Emirates': 'UAE',
  'Russian Federation': 'Russia',
  'South Korea': 'S. Korea',
  'Democratic Republic of the Congo': 'DR Congo',
  'Central African Republic': 'CAR',
  'Republic of the Congo': 'Congo',
  'Bosnia and Herzegovina': 'Bosnia',
  'Dominican Republic': 'Dom. Rep.',
  'Saudi Arabia': 'Saudi Arabia',
  'South Africa': 'South Africa'
};

export function initGlobe(canvas, stage, selectCallback) {
  onSelectCountry = selectCallback || (() => {});
  labelLayer = $('#globeLabels');
  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0.55, 3.35);

  renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.75 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.068;
  controls.enablePan = false;
  controls.minDistance = 1.68; // Allow close zoom to inspect small countries & names
  controls.maxDistance = 4.9;
  controls.autoRotate = Boolean(state.settings.autoRotate);
  controls.autoRotateSpeed = 0.28;
  controls.rotateSpeed = 0.62;
  controls.zoomSpeed = 0.78;

  controls.addEventListener('start', () => {
    isFlying = false;
    targetCamDir = null;
  });

  earthGroup = new THREE.Group();
  scene.add(earthGroup);

  // Deep-space starfield with subtle warmth & blue variation
  const starGeo = new THREE.BufferGeometry();
  const starCount = 950;
  const starPos = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 10 + Math.random() * 14;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = 0.8 + Math.random() * 0.2;
    const warm = Math.random() > 0.72;
    starColors[i * 3] = warm ? 1.0 * tint : 0.82 * tint;
    starColors[i * 3 + 1] = 0.92 * tint;
    starColors[i * 3 + 2] = warm ? 0.82 * tint : 1.0 * tint;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  starField = new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: 0.048,
    vertexColors: true,
    transparent: true,
    opacity: 0.56,
    depthWrite: false
  }));
  starField.visible = Boolean(state.settings.stars);
  scene.add(starField);

  // Realistic Earth Material (Albedo + Specular Ocean Mask + Subtle Topology)
  const earthMat = new THREE.MeshPhongMaterial({
    color: 0x3b5868,
    specular: 0x2c5666,
    shininess: 22,
    bumpScale: 0.018
  });
  earthMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 72), earthMat);
  earthGroup.add(earthMesh);

  const texLoader = new THREE.TextureLoader();
  texLoader.crossOrigin = 'anonymous';

  texLoader.load(
    'https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg',
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
      earthMat.map = tex;
      earthMat.bumpMap = tex;
      earthMat.color.set(0xd2e5ec);
      earthMat.needsUpdate = true;
      const fb = $('#globeFallback');
      if (fb) fb.style.display = 'none';
    },
    undefined,
    () => {
      const fb = $('#globeFallback');
      if (fb) fb.style.display = 'none';
    }
  );

  // Ocean specular reflection map (keeps continents matte and oceans luminous)
  texLoader.load(
    'https://threejs.org/examples/textures/planets/earth_specular_2048.jpg',
    (spec) => {
      earthMat.specularMap = spec;
      earthMat.needsUpdate = true;
    },
    undefined,
    () => {}
  );

  // Soft drifting cloud veil (1 ultra-light transparent draw call)
  const cloudMat = new THREE.MeshPhongMaterial({
    color: 0xe6f3f8,
    transparent: true,
    opacity: 0.22,
    depthWrite: false
  });
  cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(1.018, 48, 48), cloudMat);
  cloudMesh.visible = Boolean(state.settings.clouds ?? true);
  earthGroup.add(cloudMesh);

  texLoader.load(
    'https://threejs.org/examples/textures/planets/earth_clouds_1024.png',
    (clouds) => {
      cloudMat.map = clouds;
      cloudMat.alphaMap = clouds;
      cloudMat.needsUpdate = true;
    },
    undefined,
    () => { cloudMesh.visible = false; }
  );

  // Balanced cinematic lighting
  scene.add(new THREE.AmbientLight(0x7ca2b5, 1.38));
  const keyLight = new THREE.DirectionalLight(0xf6fcff, 2.25);
  keyLight.position.set(4.5, 3.2, 5.2);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x49dfc2, 0.85);
  rimLight.position.set(-4.5, -1.8, -3.5);
  scene.add(rimLight);
  const fillLight = new THREE.DirectionalLight(0x3a6485, 0.55);
  fillLight.position.set(-2, 4, 2);
  scene.add(fillLight);

  // Theme-reactive Fresnel Atmospheric Halo
  atmoUniforms = {
    uColor: { value: new THREE.Color(0x49dfc2) }
  };
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: atmoUniforms,
    vertexShader: `
      varying vec3 vNormal;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vNormal;
      void main() {
        float i = pow(0.69 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.1);
        gl_FragColor = vec4(mix(vec3(0.24, 0.62, 0.82), uColor, 0.45), 0.56) * i;
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false
  });
  atmosphere = new THREE.Mesh(new THREE.SphereGeometry(1.135, 48, 48), atmoMat);
  atmosphere.visible = Boolean(state.settings.atmosphere);
  scene.add(atmosphere);

  borderGroup = new THREE.Group();
  highlightGroup = new THREE.Group();
  earthGroup.add(borderGroup, highlightGroup);

  // Animated Signal Beacon
  beaconGroup = new THREE.Group();
  beaconGroup.visible = false;
  beaconDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.017, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0x49dfc2 })
  );
  beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(0.022, 0.036, 32),
    new THREE.MeshBasicMaterial({ color: 0x49dfc2, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  );
  beaconGroup.add(beaconDot, beaconRing);
  earthGroup.add(beaconGroup);

  const resize = () => {
    const w = stage.clientWidth || window.innerWidth;
    const h = stage.clientHeight || window.innerHeight * 0.48;
    if (w === 0 || h === 0) return;
    camera.aspect = w / h;
    camera.fov = w < 600 ? 40 : 35;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    updateCountryLabels(true);
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  // Pointer picking
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = { x: 0, y: 0 };

  canvas.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(earthMesh)[0];
    if (!hit) return;
    const local = earthGroup.worldToLocal(hit.point.clone()).normalize();
    const lat = 90 - Math.acos(THREE.MathUtils.clamp(local.y, -1, 1)) * (180 / Math.PI);
    const lon = ((Math.atan2(-local.z, local.x) * 180 / Math.PI + 540) % 360) - 180;
    updateHudCoords(lat, lon);
    const match = findCountryAt(lon, lat);
    if (match) {
      vibrate(12);
      onSelectCountry(match);
    }
  });

  const clock = new THREE.Clock();
  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden || state.route !== 'globe') return;
    const dt = Math.min(clock.getDelta(), 0.05);

    if (isFlying && targetCamDir) {
      const dist = camera.position.length();
      const cur = camera.position.clone().normalize();
      cur.lerp(targetCamDir, 1 - Math.exp(-5.4 * dt)).normalize();
      camera.position.copy(cur.multiplyScalar(dist));
      if (cur.distanceTo(targetCamDir) < 0.008) isFlying = false;
    }

    if (beaconGroup.visible) {
      pulsePhase += dt * 2.2;
      const t = pulsePhase % 1;
      beaconRing.scale.setScalar(1 + t * 2.8);
      beaconRing.material.opacity = (1 - t) * 0.85;
    }

    if (cloudMesh && cloudMesh.visible) {
      cloudMesh.rotation.y += dt * 0.011;
    }
    if (starField.visible) starField.rotation.y += dt * 0.005;

    controls.update();
    renderer.render(scene, camera);

    // Update projected 2D country labels smoothly (~30fps on mobile for silky performance)
    if (now - lastProjUpdate > 28) {
      lastProjUpdate = now;
      updateCountryLabels(false);
    }
  }
  requestAnimationFrame(loop);

  syncGlobeAccent();
}

export function setGlobeAutoRotate(on) {
  if (controls) controls.autoRotate = Boolean(on);
}

export function setGlobeAtmosphere(on) {
  if (atmosphere) atmosphere.visible = Boolean(on);
}

export function setGlobeStars(on) {
  if (starField) starField.visible = Boolean(on);
}

export function setGlobeClouds(on) {
  if (cloudMesh) cloudMesh.visible = Boolean(on);
}

export function setGlobeLabels(on) {
  if (!labelLayer) return;
  labelLayer.style.display = on ? 'block' : 'none';
  if (on) updateCountryLabels(true);
}

export function syncGlobeAccent() {
  const hex = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#49dfc2';
  const c = new THREE.Color(hex);
  if (beaconDot) beaconDot.material.color.copy(c);
  if (beaconRing) beaconRing.material.color.copy(c);
  if (highlightGroup?.children[0]) highlightGroup.children[0].material.color.copy(c);
  if (atmoUniforms?.uColor) atmoUniforms.uColor.value.copy(c);
}

function toVec3(lon, lat, r = 1.006) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
}

function updateHudCoords(lat, lon) {
  const el = $('#hudCoords');
  if (el) el.textContent = `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(1)}° ${lon >= 0 ? 'E' : 'W'}`;
}

export function drawAllBorders(features) {
  if (!borderGroup) return;
  const verts = [];
  for (const f of features) {
    const g = f.geometry;
    if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const poly of polys) {
      for (const ring of poly) {
        for (let i = 0; i < ring.length - 1; i++) {
          const a = ring[i], b = ring[i + 1];
          if (!a || !b || !Number.isFinite(a[0]) || !Number.isFinite(a[1]) || !Number.isFinite(b[0]) || !Number.isFinite(b[1])) continue;
          const va = toVec3(a[0], a[1], 1.005);
          const vb = toVec3(b[0], b[1], 1.005);
          verts.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  borderGroup.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9ce3e2, transparent: true, opacity: 0.28 })));

  // Build zoom-aware country label pool
  buildCountryLabels(features);
}

function buildCountryLabels(features) {
  if (!labelLayer) return;
  labelLayer.innerHTML = '';
  labelItems = [];

  const candidates = features.map((f) => {
    const fullName = nameOf(f);
    const code = isoOf(f);
    const [lat, lon, span] = approxCentroidAndSpan(f);
    const isPriority = PRIORITY_CODES.has(code);
    const shortName = SHORT_NAMES[fullName] || fullName;
    if (shortName.length > 22) return null;
    // Rank score: priority nations + larger geographic span
    const score = (isPriority ? 1000 : 0) + span;
    const tier = isPriority ? 1 : (span > 11 ? 2 : 3);
    return { feature: f, name: shortName, code, lat, lon, pos3: toVec3(lon, lat, 1.022), score, tier };
  }).filter(Boolean).sort((a, b) => b.score - a.score);

  // Limit DOM pool to top 115 countries for ultra-fast mobile compositing
  const selectedPool = candidates.slice(0, 115);

  selectedPool.forEach((item) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'globe-label' + (item.tier === 1 ? ' is-major' : '');
    el.textContent = item.name;
    el.dataset.code = item.code;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      vibrate(10);
      onSelectCountry(item.feature);
    });
    labelLayer.appendChild(el);
    item.el = el;
    item.widthEstimate = Math.max(42, item.name.length * 6.8 + 14);
    labelItems.push(item);
  });

  labelLayer.style.display = (state.settings.labels ?? true) ? 'block' : 'none';
  updateCountryLabels(true);
}

const _tmpVec = new THREE.Vector3();
const _camDir = new THREE.Vector3();

function updateCountryLabels(force) {
  if (!labelLayer || !labelItems.length || !(state.settings.labels ?? true)) return;
  if (!camera || !renderer) return;

  const w = renderer.domElement.clientWidth;
  const h = renderer.domElement.clientHeight;
  if (!w || !h) return;

  const dist = camera.position.length();
  _camDir.copy(camera.position).normalize();

  // Dynamic Zoom Level-of-Detail (more countries appear smoothly as you zoom in!)
  const maxTier = dist <= 2.45 ? 3 : (dist <= 3.15 ? 2 : 1);
  const selectedCode = state.selectedCode;

  // Sort so currently selected country gets first dibs on screen space
  const placed = [];

  for (let i = 0; i < labelItems.length; i++) {
    const item = labelItems[i];
    const isSelected = Boolean(selectedCode && item.code === selectedCode);

    if (!isSelected && item.tier > maxTier) {
      item.el.style.opacity = '0';
      item.el.style.pointerEvents = 'none';
      continue;
    }

    // Back-face hemisphere culling
    const dot = item.pos3.dot(_camDir);
    if (dot < (isSelected ? 0.08 : 0.28)) {
      item.el.style.opacity = '0';
      item.el.style.pointerEvents = 'none';
      continue;
    }

    _tmpVec.copy(item.pos3).project(camera);
    const sx = (_tmpVec.x * 0.5 + 0.5) * w;
    const sy = (-_tmpVec.y * 0.5 + 0.5) * h;

    // Keep clear of top bar and quick strip edges
    if (sx < 26 || sx > w - 26 || sy < 72 || sy > h - 46) {
      item.el.style.opacity = '0';
      item.el.style.pointerEvents = 'none';
      continue;
    }

    // 2D collision culling so names NEVER overlap
    const hw = item.widthEstimate * 0.5;
    const hh = 11;
    let collides = false;
    if (!isSelected) {
      for (let j = 0; j < placed.length; j++) {
        const p = placed[j];
        if (Math.abs(sx - p.x) < hw + p.hw && Math.abs(sy - p.y) < hh + p.hh) {
          collides = true;
          break;
        }
      }
    }

    if (collides) {
      item.el.style.opacity = '0';
      item.el.style.pointerEvents = 'none';
      continue;
    }

    placed.push({ x: sx, y: sy, hw, hh });
    const fade = THREE.MathUtils.clamp((dot - 0.16) / 0.35, 0.35, 1);
    item.el.classList.toggle('is-selected', isSelected);
    item.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
    item.el.style.opacity = isSelected ? '1' : fade.toFixed(2);
    item.el.style.pointerEvents = 'auto';
  }
}

export function focusCountryOnGlobe(feature) {
  if (!feature || !highlightGroup) return;
  highlightGroup.clear();
  const g = feature.geometry;
  if (g) {
    const verts = [];
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const poly of polys) {
      for (const ring of poly) {
        for (let i = 0; i < ring.length - 1; i++) {
          const a = ring[i], b = ring[i + 1];
          if (!a || !b || !Number.isFinite(a[0]) || !Number.isFinite(a[1]) || !Number.isFinite(b[0]) || !Number.isFinite(b[1])) continue;
          const va = toVec3(a[0], a[1], 1.012);
          const vb = toVec3(b[0], b[1], 1.012);
          verts.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const hex = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#49dfc2';
    highlightGroup.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.98 })));
  }

  const [lat, lon] = approxCentroidAndSpan(feature);
  const pos = toVec3(lon, lat, 1.015);
  beaconGroup.position.copy(pos);
  beaconGroup.lookAt(pos.clone().multiplyScalar(2));
  beaconGroup.visible = true;

  targetCamDir = toVec3(lon, lat, 1).normalize();
  isFlying = true;
  updateHudCoords(lat, lon);
  updateCountryLabels(true);
}

function approxCentroidAndSpan(feature) {
  const g = feature?.geometry;
  if (!g) return [0, 0, 0];
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let best = polys[0]?.[0] || [];
  for (const p of polys) if ((p[0]?.length || 0) > best.length) best = p[0];
  let sLon = 0, sLat = 0, n = 0;
  let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
  for (const pt of best) {
    if (Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
      sLon += pt[0]; sLat += pt[1]; n++;
      if (pt[0] < minLon) minLon = pt[0];
      if (pt[0] > maxLon) maxLon = pt[0];
      if (pt[1] < minLat) minLat = pt[1];
      if (pt[1] > maxLat) maxLat = pt[1];
    }
  }
  const span = Math.max(0, maxLon - minLon) + Math.max(0, maxLat - minLat);
  return n ? [sLat / n, sLon / n, span] : [0, 0, 0];
}

function pointInRing(pt, ring) {
  let inside = false;
  const [x, y] = pt;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

function findCountryAt(lon, lat) {
  return state.countries.find((f) => {
    const g = f.geometry;
    if (!g) return false;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    return polys.some((poly) => pointInRing([lon, lat], poly[0]) && !poly.slice(1).some((h) => pointInRing([lon, lat], h)));
  });
}
