import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32, randomAppearance } from '../characters/appearance';
import { bakeCharacter, bakedMaterial } from '../characters/bake';
import { buildCharacter } from '../characters/model';
import { paint, toon } from '../render/toon';

/**
 * Pueblo de PRUEBA, procedural, para la prueba de rendimiento de la fase 1.
 * Imita la densidad de un centro urbano vasco (bloques de 4–8 plantas, valle con río y montes alrededor).
 * En la fase 2 se sustituye por las teselas reales de Galdakao generadas en /tools.
 */
export interface Box2 { minX: number; maxX: number; minZ: number; maxZ: number; top: number }

export interface BenchWorld {
  group: THREE.Group;
  heightAt(x: number, z: number): number;
  colliders: Box2[];
  update(dt: number, t: number): void;
  stats: { buildings: number; trees: number; npcs: number };
}

const RIVER_Z = -120;

function hills(x: number, z: number) {
  return (
    Math.sin(x * 0.006) * 18 + Math.cos(z * 0.005 + 1) * 22 + Math.sin((x + z) * 0.013) * 6 + Math.cos(x * 0.021 - z * 0.017) * 3
  );
}

export function heightAt(x: number, z: number) {
  const r = Math.hypot(x, z - 40);
  const valley = THREE.MathUtils.smoothstep(r, 330, 650); // 0 en el pueblo, 1 en el monte
  const riverCut = 1 - THREE.MathUtils.smoothstep(Math.abs(z - RIVER_Z), 6, 18);
  return valley * (60 + hills(x, z) * 2.2) - riverCut * 3;
}

export function createBenchWorld(opts: { npcCount: number; treeCount: number }): BenchWorld {
  const group = new THREE.Group();
  const rand = mulberry32(2910);
  const colliders: Box2[] = [];

  // ---- Terreno ----
  const size = 1800;
  const seg = 90;
  const tg = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2).toNonIndexed();
  const pos = tg.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color('#8cc56b');
  const cMeadow = new THREE.Color('#a8d377');
  const cForest = new THREE.Color('#4f8a4a');
  const cUrban = new THREE.Color('#c9c2b4');
  const cRock = new THREE.Color('#9b9585');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    let cx = 0, cz = 0, cy = 0;
    for (let k = 0; k < 3; k++) {
      const x = pos.getX(i + k), z = pos.getZ(i + k);
      const y = heightAt(x, z);
      pos.setY(i + k, y);
      cx += x; cz += z; cy += y;
    }
    cx /= 3; cz /= 3; cy /= 3;
    const r = Math.hypot(cx, cz - 40);
    if (r < 320) tmp.copy(cUrban);
    else if (cy > 95) tmp.copy(cRock);
    else if (cy > 40 && Math.sin(cx * 0.03) * Math.cos(cz * 0.02) > -0.2) tmp.copy(cForest);
    else tmp.copy(rand() > 0.5 ? cGrass : cMeadow);
    for (let k = 0; k < 3; k++) col.set([tmp.r, tmp.g, tmp.b], (i + k) * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tg.deleteAttribute('uv');
  tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, toon('#ffffff', { vertexColors: true, flat: true }));
  terrain.receiveShadow = true;
  group.add(terrain);

  // ---- Río ----
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(size, 22).rotateX(-Math.PI / 2),
    new THREE.MeshToonMaterial({ color: '#4aa3c7', gradientMap: null }),
  );
  river.position.set(0, -1.2, RIVER_Z);
  group.add(river);

  // ---- Calles (cuadrícula) ----
  const roadParts: THREE.BufferGeometry[] = [];
  const STEP = 46;
  const HALF = 6;
  for (let i = -6; i <= 6; i++) {
    const v = i * STEP;
    roadParts.push(paint(new THREE.BoxGeometry(620, 0.2, 9).translate(0, 0.1, v + 40), '#55575e'));
    roadParts.push(paint(new THREE.BoxGeometry(9, 0.2, 620).translate(v, 0.1, 40), '#55575e'));
    // Aceras
    for (const s of [-1, 1]) {
      roadParts.push(paint(new THREE.BoxGeometry(620, 0.3, 2).translate(0, 0.15, v + 40 + s * 5.5), '#d8d2c6'));
      roadParts.push(paint(new THREE.BoxGeometry(2, 0.3, 620).translate(v + s * 5.5, 0.15, 40), '#d8d2c6'));
    }
  }
  // Puente sobre el río
  roadParts.push(paint(new THREE.BoxGeometry(12, 1, 40).translate(0, 0.5, RIVER_Z), '#9a8f80'));
  const roads = new THREE.Mesh(mergeGeometries(roadParts), toon('#ffffff', { vertexColors: true }));
  roads.receiveShadow = true;
  group.add(roads);

  // ---- Edificios (fusionados en una malla) ----
  const facade = ['#f2e3c6', '#e9c9a1', '#f4f1ea', '#d8a47f', '#c9d6df', '#e6d39a', '#d97c5f', '#b9c99d'];
  const roofs = ['#a8483a', '#8e3b31', '#6b6f78', '#b65a3c'];
  const bParts: THREE.BufferGeometry[] = [];
  let buildings = 0;
  for (let gx = -HALF; gx < HALF; gx++) {
    for (let gz = -HALF; gz < HALF; gz++) {
      const bx = gx * STEP + STEP / 2;
      const bz = gz * STEP + STEP / 2 + 40;
      if (Math.abs(bz - RIVER_Z) < 30) continue; // ribera
      if (gx === 0 && gz === 0) continue; // plaza
      const dist = Math.hypot(bx, bz - 40);
      const block = STEP - 14;
      // 1–4 edificios por manzana
      const split = rand() < 0.5 ? 1 : 2;
      for (let sx = 0; sx < split; sx++) {
        for (let sz = 0; sz < split; sz++) {
          const w = block / split - 2;
          const d = block / split - 2;
          const cx = bx - block / 2 + (sx + 0.5) * (block / split);
          const cz = bz - block / 2 + (sz + 0.5) * (block / split);
          const floors = Math.max(2, Math.round((dist < 150 ? 6 : dist < 260 ? 4 : 2) + rand() * 3 - 1));
          const fh = 3;
          const h = floors * fh;
          const color = facade[Math.floor(rand() * facade.length)];
          bParts.push(paint(new THREE.BoxGeometry(w, h, d).translate(cx, h / 2, cz), color));
          // Bajo comercial más oscuro
          bParts.push(paint(new THREE.BoxGeometry(w + 0.1, 3.2, d + 0.1).translate(cx, 1.6, cz), '#6d5a4a'));
          // Franjas de ventanas por planta
          for (let f = 1; f < floors; f++) {
            bParts.push(paint(new THREE.BoxGeometry(w + 0.12, 1.2, d + 0.12).translate(cx, f * fh + 1.6, cz), '#3e5a72'));
          }
          // Tejado
          const roofColor = roofs[Math.floor(rand() * roofs.length)];
          if (rand() < 0.6) {
            const roof = new THREE.CylinderGeometry(0.01, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4);
            roof.scale(w * 1.08, 3 + rand() * 1.5, d * 1.08);
            bParts.push(paint(roof.translate(cx, h + 1.5, cz), roofColor));
          } else {
            bParts.push(paint(new THREE.BoxGeometry(w + 0.6, 0.6, d + 0.6).translate(cx, h + 0.3, cz), '#8a8a8a'));
          }
          colliders.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, top: h });
          buildings++;
        }
      }
    }
  }
  const bMesh = new THREE.Mesh(mergeGeometries(bParts), toon('#ffffff', { vertexColors: true }));
  bMesh.castShadow = true;
  bMesh.receiveShadow = true;
  group.add(bMesh);
  bParts.forEach((g) => g.dispose());

  // ---- Árboles (instanciados) ----
  const crownGeo = new THREE.IcosahedronGeometry(2.6, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 2.4, 5).translate(0, 1.2, 0);
  const crowns = new THREE.InstancedMesh(crownGeo, toon('#ffffff', { flat: true }), opts.treeCount);
  const trunks = new THREE.InstancedMesh(trunkGeo, toon('#7a5236'), opts.treeCount);
  crowns.castShadow = true;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const tp = new THREE.Vector3();
  const greens = ['#5f9e4c', '#4c8a45', '#78b257', '#3f7a3d'].map((c) => new THREE.Color(c));
  for (let i = 0; i < opts.treeCount; i++) {
    let x = 0, z = 0;
    for (let tries = 0; tries < 10; tries++) {
      x = (rand() - 0.5) * size * 0.9;
      z = (rand() - 0.5) * size * 0.9;
      if (Math.hypot(x, z - 40) > 320 && Math.abs(z - RIVER_Z) > 15) break;
    }
    const y = heightAt(x, z);
    const s = 0.7 + rand() * 0.8;
    sc.set(s, s * (1 + rand() * 0.6), s);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI);
    m4.compose(tp.set(x, y + 2.4 * s + 2, z), q, sc);
    crowns.setMatrixAt(i, m4);
    crowns.setColorAt(i, greens[Math.floor(rand() * greens.length)]);
    m4.compose(tp.set(x, y, z), q, sc.set(s, s, s));
    trunks.setMatrixAt(i, m4);
  }
  group.add(crowns, trunks);

  // ---- Farolas (instanciadas) ----
  const lampPost = new THREE.CylinderGeometry(0.08, 0.1, 5, 5).translate(0, 2.5, 0);
  const lampHead = new THREE.BoxGeometry(0.5, 0.25, 0.5).translate(0, 5.1, 0);
  const lampPositions: THREE.Vector3[] = [];
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j += 1) {
    if (Math.abs(j * STEP + 40 + STEP / 2 - RIVER_Z) < 20) continue;
    lampPositions.push(new THREE.Vector3(i * STEP + 6.5, 0, j * STEP + 40 + STEP / 2));
  }
  const posts = new THREE.InstancedMesh(lampPost, toon('#3a3d44'), lampPositions.length);
  const heads = new THREE.InstancedMesh(lampHead, new THREE.MeshBasicMaterial({ color: '#ffe9a8' }), lampPositions.length);
  lampPositions.forEach((p, i) => {
    m4.makeTranslation(p.x, p.y, p.z);
    posts.setMatrixAt(i, m4);
    heads.setMatrixAt(i, m4);
  });
  group.add(posts, heads);

  // ---- Plaza con kiosko ----
  const kiosk = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.5, 0.8, 8), toon('#d9cfbf'));
  base.position.y = 0.4;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(8, 3, 8), toon('#a8483a'));
  roof.position.y = 6;
  kiosk.add(base, roof);
  for (let i = 0; i < 8; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 4.4, 5), toon('#f4f1ea'));
    const a = (i / 8) * Math.PI * 2;
    c.position.set(Math.cos(a) * 6, 3, Math.sin(a) * 6);
    kiosk.add(c);
  }
  kiosk.position.set(STEP / 2, 0, STEP / 2 + 40);
  colliders.push({ minX: STEP / 2 - 6.5, maxX: STEP / 2 + 6.5, minZ: STEP / 2 + 33.5, maxZ: STEP / 2 + 46.5, top: 0.8 });
  kiosk.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  group.add(kiosk);

  // ---- NPCs (fusionados, 1 draw call cada uno) ----
  const npcMat = bakedMaterial();
  const npcs: { mesh: THREE.Mesh; axis: 'x' | 'z'; line: number; t: number; speed: number; dir: number }[] = [];
  for (let i = 0; i < opts.npcCount; i++) {
    const rig = buildCharacter(randomAppearance(rand));
    const geo = bakeCharacter(rig);
    const m = new THREE.Mesh(geo, npcMat);
    m.castShadow = true;
    const axis = rand() < 0.5 ? 'x' : 'z';
    const line = Math.floor(rand() * 13 - 6) * STEP + (axis === 'x' ? 40 : 0) + (rand() < 0.5 ? -5.5 : 5.5);
    npcs.push({ mesh: m, axis, line, t: (rand() - 0.5) * 560, speed: 1 + rand() * 0.8, dir: rand() < 0.5 ? -1 : 1 });
    group.add(m);
  }

  // Bandera para ver el viento
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 8, 5), toon('#dddddd'));
  pole.position.set(STEP / 2 + 12, 4, STEP / 2 + 52);
  const flagGeo = new THREE.PlaneGeometry(2.4, 1.4, 8, 1);
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshToonMaterial({ color: '#d63c3c', side: THREE.DoubleSide, gradientMap: null }));
  flag.position.set(STEP / 2 + 13.2, 7.2, STEP / 2 + 52);
  group.add(pole, flag);
  const flagBase = Float32Array.from(flagGeo.attributes.position.array as Float32Array);

  return {
    group,
    heightAt,
    colliders,
    stats: { buildings, trees: opts.treeCount, npcs: opts.npcCount },
    update(dt, t) {
      for (const n of npcs) {
        n.t += n.speed * n.dir * dt;
        if (Math.abs(n.t) > 280) n.dir *= -1;
        const x = n.axis === 'x' ? n.t : n.line;
        const z = n.axis === 'x' ? n.line : n.t + 40;
        n.mesh.position.set(x, Math.abs(Math.sin(t * 6 + n.line)) * 0.08, z);
        n.mesh.rotation.y = n.axis === 'x' ? (n.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : n.dir > 0 ? 0 : Math.PI;
        n.mesh.rotation.z = Math.sin(t * 6 + n.line) * 0.06;
      }
      const p = flagGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x0 = flagBase[i * 3];
        const k = (x0 + 1.2) / 2.4;
        p.setZ(i, Math.sin(t * 5 + x0 * 2.5) * 0.25 * k);
      }
      p.needsUpdate = true;
    },
  };
}
