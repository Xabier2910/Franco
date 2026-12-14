import * as THREE from 'three';
import './ui/style.css';
import { audio } from './audio/audio';
import { DEFAULT_APPEARANCE } from './characters/appearance';
import { animateWalk, buildCharacter } from './characters/model';
import { TouchControls } from './input/touchControls';
import { lockDownSafari, onFirstInteraction } from './platform/ipad';
import { Engine } from './render/engine';
import { AutosaveTimer } from './systems/autosave';
import { advanceClock, clockLabel } from './systems/clock';
import { FrameLimiter } from './systems/frameLimiter';
import { GameState, newGameState } from './systems/gameState';
import { SaveManager, SLOT_COUNT } from './systems/save';
import { DEFAULT_SETTINGS, sanitizeSettings, Settings } from './systems/settings';
import { IDBStore, LocalStore, MemoryStore, MirroredStore } from './systems/storage';
import { euros, h, toast } from './ui/dom';
import { BUILD_DATE, VERSION } from './version';
import { createBenchWorld } from './world/benchWorld';
import { OrbitCam, PlayerController } from './world/player';

// ---------- Plataforma ----------
lockDownSafari();
onFirstInteraction(() => {
  audio.unlock();
  audio.setVolumes(settings.volumeMaster, settings.volumeMusic, settings.volumeSfx);
  audio.startAmbience();
});

// ---------- Ajustes y guardado ----------
function loadSettings(): Settings {
  try { return sanitizeSettings(JSON.parse(localStorage.getItem('fg:settings') || 'null')); } catch { return { ...DEFAULT_SETTINGS }; }
}
let settings = loadSettings();
function saveSettings() {
  try { localStorage.setItem('fg:settings', JSON.stringify(settings)); } catch { /* modo privado */ }
  engine.setMode(settings.quality, settings.fpsTarget);
  audio.setVolumes(settings.volumeMaster, settings.volumeMusic, settings.volumeSfx);
}

function makeStore() {
  let ls: Storage | null = null;
  try { ls = window.localStorage; ls.setItem('fg:probe', '1'); } catch { ls = null; }
  const fallback = ls ? new LocalStore(ls) : new MemoryStore();
  try { return new MirroredStore(new IDBStore(indexedDB), fallback); } catch { return fallback; }
}
const saves = new SaveManager(makeStore());

// ---------- Motor ----------
const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui')!;
const engine = new Engine(canvas);
engine.setMode(settings.quality, settings.fpsTarget);

const world = createBenchWorld({ npcCount: 40, treeCount: 1400 });
engine.scene.add(world.group);

const rig = buildCharacter(DEFAULT_APPEARANCE);
engine.scene.add(rig.root);
const player = new PlayerController(world.heightAt, world.colliders);
const orbit = new OrbitCam();
let controls: TouchControls | null = null;

// ---------- Estado de la app ----------
type Mode = 'title' | 'play' | 'pause';
let mode: Mode = 'title';
let benchmark = false;
let state: GameState | null = null;
let slot = 0;
const autosave = new AutosaveTimer(60);
const menuLimiter = new FrameLimiter(12);
const playLimiter = new FrameLimiter(60);
let hudEls: { money: HTMLElement; clock: HTMLElement; stats: HTMLElement } | null = null;

function clearUI() {
  ui.innerHTML = '';
  hudEls = null;
}
const click = () => audio.click();

// ---------- Pantallas ----------
async function showTitle() {
  mode = 'title';
  controls?.dispose();
  controls = null;
  clearUI();
  const last = await saves.lastSlot();
  const list = await saves.list();
  const canContinue = last !== null && list[last] !== null;
  const screen = h('div', { class: 'screen' },
    h('h1', { class: 'title' }, 'FRANCOTIRADOR'),
    h('div', { class: 'subtitle' }, 'GALDAKAO'),
    h('div', { class: 'menu' },
      canContinue ? h('button', { class: 'primary', onClick: () => { click(); continueGame(last!); } }, `Continuar · ${list[last!]!.summary.name}`) : null,
      h('button', { class: canContinue ? '' : 'primary', onClick: () => { click(); showNewGame(); } }, 'Nueva partida'),
      h('button', { onClick: () => { click(); showSlots(); } }, 'Partidas guardadas'),
      h('button', { class: 'primary', onClick: () => { click(); location.href = `${import.meta.env.BASE_URL}estilo.html`; } }, '★ Prueba de estilo (Elexalde real)'),
      h('button', { onClick: () => { click(); startBenchmark(); } }, 'Prueba de rendimiento'),
      h('button', { onClick: () => { click(); showSettings(showTitle); } }, 'Ajustes'),
      h('button', { onClick: () => { click(); showCredits(); } }, 'Créditos'),
    ),
    h('div', { class: 'version' }, `v${VERSION} · ${BUILD_DATE}`),
  );
  ui.append(screen);
}

async function showNewGame() {
  clearUI();
  const list = await saves.list();
  const input = h('input', { type: 'text', value: 'Francotirador', maxlength: 20, autocomplete: 'off', autocapitalize: 'words' });
  let chosen = list.findIndex((s) => s === null);
  if (chosen < 0) chosen = 0;
  const slotsBox = h('div', {});
  const renderSlots = () => {
    slotsBox.innerHTML = '';
    for (let i = 0; i < SLOT_COUNT; i++) {
      const s = list[i];
      slotsBox.append(h('div', { class: 'slot' },
        h('div', { class: 'info' }, h('b', {}, `Ranura ${i + 1}`), h('br'), s ? `Ocupada: ${s.summary.name} · día ${s.summary.day} (se sobrescribirá)` : 'Vacía'),
        h('div', { class: 'acts' }, h('button', { class: i === chosen ? 'primary' : '', onClick: () => { click(); chosen = i; renderSlots(); } }, i === chosen ? '✓ Elegida' : 'Elegir')),
      ));
    }
  };
  renderSlots();
  ui.append(h('div', { class: 'screen' }, h('div', { class: 'panel scroll' },
    h('h2', {}, 'Nueva partida'),
    h('p', { class: 'small' }, 'Eres un francotirador retirado. Le debes 50.000 € a Beto. Empiezas en un piso cutre de alquiler con lo puesto.'),
    h('div', { class: 'row' }, h('label', {}, 'Nombre'), h('div', { class: 'ctrl', style: 'flex:1;max-width:360px' }, input)),
    h('p', {}, 'Ranura de guardado:'), slotsBox,
    h('p', { class: 'small' }, 'El creador de personaje completo llega en la versión 0.3.'),
    h('div', { class: 'menu back', style: 'grid-template-columns:1fr 1fr;width:100%' },
      h('button', { onClick: () => { click(); showTitle(); } }, 'Volver'),
      h('button', { class: 'primary', onClick: async () => {
        click();
        slot = chosen;
        state = newGameState((input as HTMLInputElement).value.trim() || 'Francotirador');
        await saves.save(slot, state);
        startPlay(false);
      } }, 'Empezar'),
    ),
  )));
}

async function continueGame(i: number) {
  const r = await saves.load(i);
  if (!r.ok) { toast(ui, r.message); return; }
  slot = i;
  state = r.state;
  startPlay(false);
  if (r.source === 'backup') toast(ui, 'Partida dañada: recuperada de la copia de seguridad');
  else if (r.migratedFrom) toast(ui, `Partida actualizada desde la v${r.migratedFrom}`);
}

async function showSlots() {
  clearUI();
  const list = await saves.list();
  const box = h('div', {});
  for (let i = 0; i < SLOT_COUNT; i++) {
    const s = list[i];
    const fileInput = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden' }) as HTMLInputElement;
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      const r = await saves.importToSlot(i, await f.text());
      toast(ui, r.ok ? `Importada en la ranura ${i + 1}` : r.message);
      if (r.ok) showSlots();
    });
    box.append(h('div', { class: 'slot' },
      h('div', { class: 'info' }, h('b', {}, `Ranura ${i + 1}`), h('br'),
        s ? `${s.summary.name} · día ${s.summary.day} · ${euros(s.summary.clean)} limpio · ${euros(s.summary.dirty)} sucio · ${new Date(s.savedAt).toLocaleString('es-ES')}` : 'Vacía'),
      h('div', { class: 'acts' },
        s ? h('button', { class: 'primary', onClick: () => { click(); continueGame(i); } }, 'Cargar') : null,
        s ? h('button', { onClick: () => { click(); exportSlot(i); } }, 'Exportar') : null,
        h('button', { onClick: () => { click(); fileInput.click(); } }, 'Importar'), fileInput,
        s ? h('button', { class: 'danger', onClick: async () => {
          if (confirm(`¿Borrar la ranura ${i + 1}? No se puede deshacer.`)) { await saves.remove(i); showSlots(); }
        } }, 'Borrar') : null,
      ),
    ));
  }
  ui.append(h('div', { class: 'screen' }, h('div', { class: 'panel scroll' },
    h('h2', {}, 'Partidas guardadas'),
    h('p', { class: 'small' }, 'Se guardan en el iPad (IndexedDB + copia en localStorage) con copia de seguridad automática. Exporta para guardarlas en Archivos o iCloud.'),
    box,
    h('button', { class: 'back', onClick: () => { click(); showTitle(); } }, 'Volver'),
  )));
}

async function exportSlot(i: number) {
  const txt = await saves.exportSlot(i);
  if (!txt) return;
  const name = `francotirador-galdakao-ranura${i + 1}-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([txt], name, { type: 'application/json' });
  // En iPad: hoja de Compartir → "Guardar en Archivos"
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch { /* cancelado */ }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function showSettings(back: () => void) {
  clearUI();
  const seg = <T extends string | number>(opts: [T, string][], get: () => T, set: (v: T) => void) => {
    const box = h('div', { class: 'seg' });
    const render = () => {
      box.innerHTML = '';
      for (const [v, label] of opts) box.append(h('button', { class: get() === v ? 'on' : '', onClick: () => { click(); set(v); saveSettings(); render(); } }, label));
    };
    render();
    return box;
  };
  const slider = (get: () => number, set: (v: number) => void, min = 0, max = 1, step = 0.05) => {
    const r = h('input', { type: 'range', min, max, step, value: get() }) as HTMLInputElement;
    r.addEventListener('input', () => { set(Number(r.value)); saveSettings(); });
    return r;
  };
  const toggle = (get: () => boolean, set: (v: boolean) => void) => seg<'1' | '0'>([['1', 'Sí'], ['0', 'No']], () => (get() ? '1' : '0'), (v) => set(v === '1'));
  const row = (label: string, ctrl: Node) => h('div', { class: 'row' }, h('label', {}, label), h('div', { class: 'ctrl' }, ctrl));
  const s = settings;
  ui.append(h('div', { class: 'screen' }, h('div', { class: 'panel scroll' },
    h('h2', {}, 'Ajustes'),
    row('Calidad gráfica', seg([['auto', 'Auto'], ['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta']], () => s.quality, (v) => (s.quality = v))),
    row('Fotogramas por segundo', seg<30 | 60>([[30, '30 (batería)'], [60, '60']], () => s.fpsTarget, (v) => (s.fpsTarget = v))),
    row('Volumen general', slider(() => s.volumeMaster, (v) => (s.volumeMaster = v))),
    row('Música y ambiente', slider(() => s.volumeMusic, (v) => (s.volumeMusic = v))),
    row('Efectos', slider(() => s.volumeSfx, (v) => (s.volumeSfx = v))),
    row('Velocidad del tiempo', seg<number>([[0.5, '×0.5'], [1, '×1'], [2, '×2']], () => s.timeSpeed, (v) => (s.timeSpeed = v))),
    row('Intensidad de efectos', slider(() => s.effectsIntensity, (v) => (s.effectsIntensity = v))),
    row('Vibración', toggle(() => s.vibration, (v) => (s.vibration = v))),
    row('Violencia reducida (K.O.)', toggle(() => s.reducedViolence, (v) => (s.reducedViolence = v))),
    row('Mecánica de alcohol y sustancias', toggle(() => s.substanceMechanic, (v) => (s.substanceMechanic = v))),
    row('Efectos visuales de sustancias', slider(() => s.substanceVisuals, (v) => (s.substanceVisuals = v))),
    row('Idioma', seg([['es', 'Castellano']], () => s.language, (v) => (s.language = v))),
    row('Mostrar FPS', toggle(() => s.showFps, (v) => (s.showFps = v))),
    h('button', { class: 'back primary', onClick: () => { click(); back(); } }, 'Listo'),
  )));
}

function showCredits() {
  clearUI();
  ui.append(h('div', { class: 'screen' }, h('div', { class: 'panel scroll credits' },
    h('h2', {}, 'Créditos'),
    h('p', {}, h('b', {}, 'Francotirador: Galdakao'), ` · v${VERSION}`),
    h('p', {}, 'Juego, código y arte 3D originales, generados de forma procedural. Todos los personajes, bandas, comercios, empresas y marcas son inventados. Cualquier parecido con personas reales es pura coincidencia.'),
    h('p', {}, h('b', {}, 'Datos del mapa (a partir de la v0.2):')),
    h('p', {}, 'Calles, edificios, río y usos del suelo: © colaboradores de OpenStreetMap, disponible bajo la Open Database License (ODbL 1.0) — openstreetmap.org/copyright'),
    h('p', {}, 'Terreno (provisional): AWS Terrain Tiles / Mapzen, Open Data (derivado de EU-DEM y SRTM).'),
    h('p', {}, 'Modelo digital del terreno de 1 m (cuando esté disponible): © Gobierno Vasco / geoEuskadi (CC BY 4.0).'),
    h('p', {}, 'Edificios: Catastro de Bizkaia, Diputación Foral de Bizkaia (servicios INSPIRE), cuando se use.'),
    h('p', {}, 'Motor 3D: three.js (MIT).'),
    h('button', { class: 'back', onClick: () => { click(); showTitle(); } }, 'Volver'),
  )));
}

function showPause() {
  mode = 'pause';
  controls?.show(false);
  const overlay = h('div', { class: 'screen' }, h('div', { class: 'menu' },
    h('h2', { class: 'title', style: 'font-size:48px' }, 'PAUSA'),
    h('button', { class: 'primary', onClick: () => { click(); overlay.remove(); resume(); } }, 'Continuar'),
    !benchmark ? h('button', { onClick: async () => { click(); await doSave(); toast(ui, 'Partida guardada'); } }, 'Guardar') : null,
    h('button', { onClick: () => { click(); overlay.remove(); showSettings(() => { buildHUD(); showPause(); }); } }, 'Ajustes'),
    h('button', { onClick: async () => { click(); if (!benchmark) await doSave(); showTitle(); } }, benchmark ? 'Salir' : 'Guardar y salir al título'),
  ));
  ui.append(overlay);
}

function resume() {
  mode = 'play';
  controls?.show(true);
}

// ---------- Juego ----------
function buildHUD() {
  clearUI();
  controls?.dispose();
  controls = new TouchControls(ui);
  controls.setButtons([
    { id: 'jump', label: 'SALTAR', size: 'big' },
    { id: 'run', label: 'CORRER', kind: 'hold' },
  ]);
  const money = h('div', { class: 'chip' });
  const clock = h('div', { class: 'chip' });
  const stats = h('div', { class: 'stats' });
  ui.append(h('div', { class: 'hud-top' },
    h('div', {}, money, h('br'), stats),
    h('div', { style: 'display:flex;gap:10px' }, clock, h('button', { onClick: () => { click(); showPause(); } }, '❚❚')),
  ));
  hudEls = { money, clock, stats };
}

function startPlay(isBenchmark: boolean) {
  benchmark = isBenchmark;
  mode = 'play';
  buildHUD();
  const st = state;
  if (st && !isBenchmark && st.player.position.some((v) => v !== 0)) {
    player.pos.fromArray(st.player.position);
    player.heading = st.player.heading;
  } else {
    player.pos.set(0, 0, 63);
    player.heading = Math.PI;
  }
  orbit.yaw = player.heading;
  autosave.reset();
  playLimiter.reset();
  if (isBenchmark) toast(ui, 'Prueba de rendimiento: camina por el pueblo');
}

function startBenchmark() {
  state = null;
  startPlay(true);
}

async function doSave() {
  if (!state || benchmark) return;
  state.player.position = player.pos.toArray() as [number, number, number];
  state.player.heading = player.heading;
  try { await saves.save(slot, state); } catch { toast(ui, 'No se pudo guardar'); }
}

// Guardar al salir o al pasar a segundo plano (Safari puede matar la pestaña sin avisar)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode !== 'title') doSave();
  if (document.hidden && mode === 'play') showPause();
});
window.addEventListener('pagehide', () => { if (mode !== 'title') doSave(); });

// ---------- Bucle ----------
let lastFrame = performance.now();
let simTime = 0;
let stepAcc = 0;
let statsTimer = 0;
const tmpTarget = new THREE.Vector3();

function frame(now: number) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const limiter = mode === 'play' ? playLimiter : menuLimiter;
  playLimiter.maxFps = settings.fpsTarget;
  if (!limiter.shouldRender(now)) return;
  const frameMs = now - lastFrame;
  lastFrame = now;
  const dt = Math.min(frameMs / 1000, 0.1);
  simTime += dt;

  if (mode === 'title') {
    // Cámara lenta orbitando el pueblo (12 fps para ahorrar batería)
    const a = simTime * 0.05;
    engine.camera.position.set(Math.sin(a) * 260, 120, 40 + Math.cos(a) * 260);
    engine.camera.lookAt(0, 10, 40);
    world.update(dt, simTime);
    engine.followShadow(tmpTarget.set(0, 0, 40));
    engine.render();
    return;
  }

  if (mode === 'play' && controls) {
    const look = controls.consumeLook();
    orbit.yaw -= look.x;
    orbit.pitch += look.y;
    if (controls.consumeTap('menu')) showPause();
    player.update(dt, { move: controls.getMove(), run: controls.isHeld('run'), jump: controls.consumeTap('jump') }, orbit.yaw);
    if (player.onGround && player.speed > 0.5) {
      stepAcc += dt * player.speed;
      if (stepAcc > 1.6) { stepAcc = 0; audio.step(); }
    }
    if (state) {
      state.playTimeSec += dt;
      if (advanceClock(state.clock, dt, settings.timeSpeed)) {
        // 4:00 → te desmayas (en la fase 10 con todas sus consecuencias)
        state.clock.day += 1;
        state.clock.minutes = 0;
        toast(ui, `Te has desmayado. Día ${state.clock.day}`);
      }
      if (autosave.tick(dt)) doSave();
    }
  }

  rig.root.position.copy(player.pos);
  rig.root.rotation.y = player.heading;
  animateWalk(rig, player.speed, dt);
  world.update(dt, simTime);
  orbit.apply(engine.camera, player.pos, dt, world.colliders, world.heightAt);
  engine.followShadow(player.pos);
  engine.render();
  engine.sampleFrame(frameMs, dt);

  statsTimer += dt;
  if (hudEls && statsTimer > 0.25) {
    statsTimer = 0;
    if (state) {
      hudEls.money.innerHTML = `<span class="dirty">💵 ${euros(state.money.dirty)}</span><span class="clean">🏦 ${euros(state.money.clean)}</span>`;
      hudEls.clock.textContent = `Día ${state.clock.day} · ${clockLabel(state.clock.minutes)}`;
    } else {
      hudEls.money.textContent = 'Prueba de rendimiento';
      hudEls.clock.textContent = '';
    }
    const show = benchmark || settings.showFps;
    hudEls.stats.classList.toggle('hidden', !show);
    if (show) {
      const info = engine.renderer.info.render;
      hudEls.stats.textContent =
        `${engine.auto.fps.toFixed(0)} fps (${engine.auto.averageMs.toFixed(1)} ms) · objetivo ${settings.fpsTarget}\n` +
        `calidad: ${engine.level.name}${settings.quality === 'auto' ? ' (auto)' : ''} · píxel ×${engine.renderer.getPixelRatio().toFixed(2)}\n` +
        `draw calls: ${info.calls} · triángulos: ${(info.triangles / 1000).toFixed(0)}k\n` +
        `edificios ${world.stats.buildings} · árboles ${world.stats.trees} · NPCs ${world.stats.npcs}`;
    }
  }
}

showTitle();
requestAnimationFrame(frame);
