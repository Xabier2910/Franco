import * as THREE from 'three';
import './ui/style.css';
import type { WorldChunk } from '../tools/lib/features';
import { centroid, type P } from '../tools/lib/geom';
import { lockDownSafari } from './platform/ipad';
import { buildCity } from './style/cityBuilder';
import { buildLook, CAST, idle, walk } from './style/character';
import { skyDome } from './style/materials';
import { buildTerrain, loadTerrain } from './style/terrain';
import { h } from './ui/dom';
import { VERSION } from './version';

/**
 * PRUEBA DE ESTILO (no es el juego): un trozo real del centro de Galdakao (Elexalde) con datos de OSM
 * y la banda en la plaza, para validar el aspecto antes de aplicarlo a todo el juego.
 */
lockDownSafari();
const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui')!;
const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, params.has('shot') ? 1 : 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 4500);
const DUSK = { top: '#4f9be0', horizon: '#ffd9ad', bottom: '#e8c9a4', fog: '#f4dcbc', sun: '#ffcf96', sunI: 2.5, hemiSky: '#d6e8ff', hemiGround: '#f0d2a8', hemiI: 2.1 };
const NIGHT = { top: '#14204a', horizon: '#4a4f86', bottom: '#1a1d33', fog: '#343a66', sun: '#9fb3ff', sunI: 0.6, hemiSky: '#6577bf', hemiGround: '#3a3350', hemiI: 1.3 };
let sky = skyDome(DUSK.top, DUSK.horizon, DUSK.bottom);
scene.add(sky);
scene.fog = new THREE.Fog(DUSK.fog, 600, 3800);
const hemi = new THREE.HemisphereLight(DUSK.hemiSky, DUSK.hemiGround, DUSK.hemiI);
const sun = new THREE.DirectionalLight(DUSK.sun, DUSK.sunI);
sun.position.set(-160, 110, 90); // atardecer desde el oeste-suroeste
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200, near: 1, far: 600 });
sun.shadow.bias = -0.0006;
sun.shadow.intensity = 0.65;
sun.shadow.normalBias = 0.4;
scene.add(hemi, sun, sun.target);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const chunk: WorldChunk = await (await fetch(`${import.meta.env.BASE_URL}world/elexalde.json`)).json();
const city = buildCity(chunk);
scene.add(city.group);
const grid = await loadTerrain(import.meta.env.BASE_URL);
const terrain = buildTerrain(grid, chunk.bbox, { step: 40, radius: 3900, trees: 5000 });
scene.add(terrain.group);

// La banda en la plaza (Gurutze plaza, junto al Ayuntamiento)
const plaza = chunk.areas.find((a) => a.name === 'Gurutze plaza');
const pc0: P = plaza ? centroid(plaza.poly) : [0, 0];
// el centro geométrico queda pegado a una esquina: la banda se pone en la parte abierta de la plaza
const pc: P = [pc0[0] + 7, pc0[1] + 3];
const cast = ['jugador', 'daniel', 'lukeng', 'oier', 'ibonardo', 'gilliguayo'].map((k, i, arr) => {
  const rig = buildLook(CAST[k]);
  // en semicírculo, mirando hacia la cámara de "La banda"
  rig.root.position.set(pc[0] + (i - (arr.length - 1) / 2) * 1.5, 0.1, pc[1] - 1 - Math.abs(i - (arr.length - 1) / 2) * 0.5);
  rig.root.rotation.y = -(i - (arr.length - 1) / 2) * 0.12;
  scene.add(rig.root);
  return rig;
});
// Un vecino paseando
const walker = buildLook({ ...CAST.oier, name: 'Vecino', top: '#9b59b6', hairColor: '#9a9a9a', hair: 'calvo', beard: 'bigote', width: 1.1, mouth: 'sonrisa' });
scene.add(walker.root);

// ---- Cámaras ----
const lookAt = new THREE.Vector3(pc[0], 1.2, pc[1] - 1);
const VIEWS: { name: string; pos: [number, number, number]; target: [number, number, number] }[] = [
  { name: 'La banda', pos: [pc[0] - 1.5, 2.3, pc[1] + 7.2], target: [pc[0], 1.3, pc[1] - 1.5] },
  { name: 'Caras', pos: [pc[0] + 0.2, 1.75, pc[1] + 3.4], target: [pc[0], 1.45, pc[1] - 1.2] },
  { name: 'Plaza', pos: [pc[0] + 26, 9, pc[1] + 30], target: [pc[0], 3, pc[1] - 4] },
  { name: 'Calle', pos: [0, 0, 0], target: [0, 0, 0] },
  { name: 'Desde arriba', pos: [pc[0] + 120, 95, pc[1] + 140], target: [pc[0], 0, pc[1] - 10] },
  { name: 'Montes', pos: [pc[0] + 700, 260, pc[1] + 900], target: [pc[0], 40, pc[1] - 400] },
];
// Vista de calle: la fachada con más locales, mirando a lo largo de la calle
{
  const shops = chunk.pois.filter((p) => p.facade && !p.generated);
  const s = shops.sort((a, b) => Math.hypot(a.x - pc[0], a.z - pc[1]) - Math.hypot(b.x - pc[0], b.z - pc[1]))[0] ?? chunk.pois[0];
  const f = s.facade!;
  const along = [-f.nz, f.nx];
  const street = VIEWS.find((v) => v.name === 'Calle')!;
  street.pos = [f.x + f.nx * 9 + along[0] * 16, 2.4, f.z + f.nz * 9 + along[1] * 16];
  street.target = [f.x - along[0] * 6, 3, f.z - along[1] * 6];
}
const orbit = { yaw: 0, pitch: 0, dist: 1, target: lookAt.clone() };
function setView(i: number) {
  const v = VIEWS[i];
  orbit.target.set(...v.target);
  const d = new THREE.Vector3(...v.pos).sub(orbit.target);
  orbit.dist = d.length();
  orbit.yaw = Math.atan2(d.x, d.z);
  orbit.pitch = Math.asin(d.y / orbit.dist);
}
function applyOrbit() {
  orbit.pitch = Math.max(0.03, Math.min(1.45, orbit.pitch));
  camera.position.set(
    orbit.target.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist,
    orbit.target.y + Math.sin(orbit.pitch) * orbit.dist,
    orbit.target.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist,
  );
  camera.lookAt(orbit.target);
  sun.position.set(orbit.target.x - 160, 110, orbit.target.z + 90);
  const big = orbit.dist > 400;
  const sc = big ? 1200 : 200;
  if (sun.shadow.camera.right !== sc) { Object.assign(sun.shadow.camera, { left: -sc, right: sc, top: sc, bottom: -sc, far: big ? 3000 : 600 }); sun.shadow.camera.updateProjectionMatrix(); }
  if (big) sun.position.set(orbit.target.x - 900, 700, orbit.target.z + 500);
  sun.target.position.copy(orbit.target);
}
setView(Number(params.get('cam') ?? 0));

// Arrastrar = girar · pellizcar/rueda = zoom
const pts = new Map<number, { x: number; y: number }>();
let pinch0 = 0, dist0 = 0;
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = orbit.dist; } });
canvas.addEventListener('pointermove', (e) => {
  const p = pts.get(e.pointerId);
  if (!p) return;
  if (pts.size === 1) { orbit.yaw -= (e.clientX - p.x) * 0.005; orbit.pitch += (e.clientY - p.y) * 0.004; }
  p.x = e.clientX; p.y = e.clientY;
  if (pts.size === 2) { const [a, b] = [...pts.values()]; orbit.dist = Math.max(2, Math.min(400, dist0 * pinch0 / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)))); }
});
const up = (e: PointerEvent) => pts.delete(e.pointerId);
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', (e) => { orbit.dist = Math.max(2, Math.min(400, orbit.dist * (1 + e.deltaY * 0.001))); });

let night = params.get('t') === 'noche';
function setTime(n: boolean) {
  night = n;
  const P = n ? NIGHT : DUSK;
  scene.remove(sky);
  sky = skyDome(P.top, P.horizon, P.bottom);
  scene.add(sky);
  (scene.fog as THREE.Fog).color.set(P.fog);
  sun.color.set(P.sun); sun.intensity = P.sunI;
  hemi.color.set(P.hemiSky); hemi.groundColor.set(P.hemiGround); hemi.intensity = P.hemiI;
  city.setNight(n);
}
setTime(night);

// ---- UI ----
if (!params.has('shot')) {
  const bar = h('div', { class: 'hud-top' },
    h('div', { class: 'chip' }, `Prueba de estilo · Elexalde (datos reales OSM) · v${VERSION}`),
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end' },
      ...VIEWS.map((v, i) => h('button', { onClick: () => setView(i) }, v.name)),
      h('button', { class: 'primary', onClick: () => setTime(!night) }, 'Día / Noche'),
    ));
  ui.append(bar);
}
ui.append(h('div', { class: 'version', style: 'left:12px;right:auto' }, '© colaboradores de OpenStreetMap'));
(window as any).__stats = city.stats;

// ---- Bucle ----
const clock = new THREE.Clock();
let t = 0;
const pathA = new THREE.Vector3(pc[0] - 14, 0.1, pc[1] - 7), pathB = new THREE.Vector3(pc[0] + 14, 0.1, pc[1] - 8);
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  t += dt;
  cast.forEach((r, i) => idle(r, t, i * 1.7));
  // el vecino va y viene
  const k = (Math.sin(t * 0.18) + 1) / 2;
  walker.root.position.lerpVectors(pathA, pathB, k);
  walker.root.rotation.y = Math.cos(t * 0.18) > 0 ? Math.PI / 2 : -Math.PI / 2;
  walk(walker, 1.3, dt);
  applyOrbit();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
(window as any).__ready = true;
