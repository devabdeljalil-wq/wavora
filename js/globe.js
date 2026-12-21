// Interactive 3D Globe Module (Three.js, batched borders, Fresnel glow, beacon, fly-to)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { state } from './state.js';
import { $, vibrate } from './ui.js';

let scene, camera, renderer, controls, earthGroup, earthMesh;
let borderGroup, highlightGroup, beaconGroup, beaconDot, beaconRing, starField, atmosphere;
let targetCamDir = null;
let isFlying = false;
let pulsePhase = 0;
let onSelectCountry = () => {};

export function initGlobe(canvas, stage, selectCallback) {
  onSelectCountry = selectCallback || (() => {});
  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0.55, 3.45);

  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.75 : 2));

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.minDistance = 2.15;
  controls.maxDistance = 4.9;
  controls.autoRotate = Boolean(state.settings.autoRotate);
  controls.autoRotateSpeed = 0.35;
  controls.rotateSpeed = 0.65;

  controls.addEventListener('start', () => {
    isFlying = false;
    targetCamDir = null;
  });

  earthGroup = new THREE.Group();
  scene.add(earthGroup);

  // Starfield
  const starGeo = new THREE.BufferGeometry();
  const starCount = 850;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 9 + Math.random() * 14;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starField = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xd9e8f0,
    size: 0.045,
    transparent: true,
    opacity: 0.45,
    depthWrite: false
  }));
  starField.visible = Boolean(state.settings.stars);
  scene.add(starField);

  // Earth
  const earthMat = new THREE.MeshPhongMaterial({ color: 0x3b5868, specular: 0x1a3842, shininess: 14 });
  earthMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 64), earthMat);
  earthGroup.add(earthMesh);

  const texLoader = new THREE.TextureLoader();
  texLoader.crossOrigin = 'anonymous';
  texLoader.load(
    'https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg',
    (tex) => {
      earthMat.map = tex;
      earthMat.color.set(0xc7dce3);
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

  scene.add(new THREE.AmbientLight(0x6e98a8, 1.35));
  const keyLight = new THREE.DirectionalLight(0xeef9ff, 2.0);
  keyLight.position.set(4, 3, 5);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x49dfc2, 0.7);
  rimLight.position.set(-4, -2, -3);
  scene.add(rimLight);

  // Fresnel Atmospheric Halo
  const atmoMat = new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vNormal; void main(){ vNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vNormal; void main(){ float i = pow(0.68 - dot(vNormal, vec3(0.0,0.0,1.0)), 3.2); gl_FragColor = vec4(0.28, 0.87, 0.76, 0.52) * i; }`,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false
  });
  atmosphere = new THREE.Mesh(new THREE.SphereGeometry(1.13, 48, 48), atmoMat);
  atmosphere.visible = Boolean(state.settings.atmosphere);
  scene.add(atmosphere);

  borderGroup = new THREE.Group();
  highlightGroup = new THREE.Group();
  earthGroup.add(borderGroup, highlightGroup);

  // Signal Beacon
  beaconGroup = new THREE.Group();
  beaconGroup.visible = false;
  beaconDot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 16), new THREE.MeshBasicMaterial({ color: 0x49dfc2 }));
  beaconRing = new THREE.Mesh(new THREE.RingGeometry(0.022, 0.036, 32), new THREE.MeshBasicMaterial({ color: 0x49dfc2, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  beaconGroup.add(beaconDot, beaconRing);
  earthGroup.add(beaconGroup);

  const resize = () => {
    const w = stage.clientWidth || window.innerWidth;
    const h = stage.clientHeight || window.innerHeight * 0.47;
    if (w === 0 || h === 0) return;
    camera.aspect = w / h;
    camera.fov = w < 600 ? 40 : 35;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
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
  function loop() {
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

    if (starField.visible) starField.rotation.y += dt * 0.006;
    controls.update();
    renderer.render(scene, camera);
  }
  loop();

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

export function syncGlobeAccent() {
  const hex = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#49dfc2';
  const c = new THREE.Color(hex);
  if (beaconDot) beaconDot.material.color.copy(c);
  if (beaconRing) beaconRing.material.color.copy(c);
  if (highlightGroup?.children[0]) highlightGroup.children[0].material.color.copy(c);
}

function toVec3(lon, lat, r = 1.006) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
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
          const va = toVec3(a[0], a[1], 1.004);
          const vb = toVec3(b[0], b[1], 1.004);
          verts.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  borderGroup.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x6bc9c3, transparent: true, opacity: 0.28 })));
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
          const va = toVec3(a[0], a[1], 1.011);
          const vb = toVec3(b[0], b[1], 1.011);
          verts.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const hex = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#49dfc2';
    highlightGroup.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.96 })));
  }

  const [lat, lon] = approxCentroid(feature);
  const pos = toVec3(lon, lat, 1.015);
  beaconGroup.position.copy(pos);
  beaconGroup.lookAt(pos.clone().multiplyScalar(2));
  beaconGroup.visible = true;

  targetCamDir = toVec3(lon, lat, 1).normalize();
  isFlying = true;
  updateHudCoords(lat, lon);
}

function approxCentroid(feature) {
  const g = feature?.geometry;
  if (!g) return [0, 0];
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let best = polys[0]?.[0] || [];
  for (const p of polys) if ((p[0]?.length || 0) > best.length) best = p[0];
  let sLon = 0, sLat = 0, n = 0;
  for (const pt of best) {
    if (Number.isFinite(pt[0]) && Number.isFinite(pt[1])) { sLon += pt[0]; sLat += pt[1]; n++; }
  }
  return n ? [sLat / n, sLon / n] : [0, 0];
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
