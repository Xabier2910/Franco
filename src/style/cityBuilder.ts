import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Poi, Road, WorldChunk } from '../../tools/lib/features';
import { CATEGORY_LABEL, hash32, PoiCategory } from '../../tools/lib/fakeNames';
import { outwardNormal, pointInPolygon, type P } from '../../tools/lib/geom';
import { flat, painted, PALETTE } from './materials';

/** Colores de toldo y cartel por tipo de local (reconocibles de lejos). */
const CAT_COLOR: Partial<Record<PoiCategory, string>> & { default: string } = {
  default: '#3d7dd8', bar: '#d9443a', restaurante: '#c2502e', cafeteria: '#8a5a3c', kebab: '#f08a24', pizzeria: '#2f9a4a', txoko: '#7a3b2e',
  supermercado: '#2fa35a', panaderia: '#e0a43a', carniceria: '#b52d3a', fruteria: '#68b83a', ropa: '#b04ad1', zapateria: '#7a5bd1',
  peluqueria: '#e45fa8', concesionario: '#1f5fbf', motos: '#202a3a', taller: '#5a6270', gasolinera: '#e8c21f', ferreteria: '#d47a1f',
  moviles: '#14a3b8', electronica: '#2477d6', banco: '#1d4f8f', cajero: '#1d4f8f', estanco: '#8f2d2d', farmacia: '#24a149',
  inmobiliaria: '#e86b2a', gimnasio: '#222222', tienda: '#3d7dd8',
};
export const catColor = (c: PoiCategory) => CAT_COLOR[c] ?? CAT_COLOR.default;

const rng = (id: string, salt: string) => hash32(id + salt) / 4294967296;
const pick = <T,>(arr: T[], id: string, salt: string) => arr[Math.floor(rng(id, salt) * arr.length)];

function shapeOf(poly: P[]) {
  // Shape en (x, -z) para que tras rotateX(-90°) quede en (x, z) del mundo
  return new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
}

function area(poly: P[]) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a / 2);
}
function perim(poly: P[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += Math.hypot(poly[(i + 1) % poly.length][0] - poly[i][0], poly[(i + 1) % poly.length][1] - poly[i][1]);
  return s;
}

export interface City {
  group: THREE.Group;
  setNight(night: boolean): void;
  colliders: { poly: P[]; top: number }[];
  stats: Record<string, number>;
}

export function buildCity(chunk: WorldChunk): City {
  const group = new THREE.Group();
  const stats: Record<string, number> = {};
  const bodyParts: THREE.BufferGeometry[] = [];
  const roofParts: THREE.BufferGeometry[] = [];
  const doorParts: THREE.BufferGeometry[] = [];
  type Inst = { m: THREE.Matrix4; c: THREE.Color };
  const windows: Inst[] = [];
  const frames: Inst[] = [];
  const balconies: Inst[] = [];
  const railings: Inst[] = [];
  const colliders: City['colliders'] = [];
  const tmpQ = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const shopFacades = new Map<string, Poi[]>();
  for (const p of chunk.pois) if (p.building) shopFacades.set(p.building, [...(shopFacades.get(p.building) ?? []), p]);

  // ---------------- Edificios ----------------
  for (const b of chunk.buildings) {
    const shape = shapeOf(b.poly);
    const facade = b.sensitive && b.kind === 'church' ? '#efe6d6' : pick(PALETTE.facades, b.id, 'f');
    const baseCol = pick(PALETTE.base, b.id, 'b');
    const groundH = b.levels > 2 ? 3.6 : 3;
    const h = b.height;
    // Bajo (zócalo de piedra) + cuerpo
    const base = new THREE.ExtrudeGeometry(shape, { depth: Math.min(groundH, h), bevelEnabled: false }).rotateX(-Math.PI / 2);
    bodyParts.push(painted(base, b.levels > 1 ? baseCol : facade));
    if (h > groundH) {
      const upper = new THREE.ExtrudeGeometry(shape, { depth: h - groundH, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, groundH, 0);
      bodyParts.push(painted(upper, facade));
      // cornisa entre bajo y plantas
      const corn = new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.18, bevelSegments: 1 })
        .rotateX(-Math.PI / 2).translate(0, groundH - 0.15, 0);
      bodyParts.push(painted(corn, '#f7f2e8'));
    }
    // Tejado: a cuatro aguas (truco del biselado) o plano con pretil
    const inset = Math.min(6, 0.85 * (area(b.poly) / perim(b.poly)));
    if (b.roof === 'hip' && inset > 0.8) {
      const rh = inset * 0.55;
      const roof = new THREE.ExtrudeGeometry(shape, {
        depth: 0.02, bevelEnabled: true, bevelThickness: rh, bevelSize: inset + 0.45, bevelOffset: -inset, bevelSegments: 1,
      }).rotateX(-Math.PI / 2).translate(0, h, 0);
      roofParts.push(painted(roof, b.sensitive ? '#9a4a36' : pick(PALETTE.roofs, b.id, 'r')));
    } else {
      const slab = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.12, bevelSegments: 1 })
        .rotateX(-Math.PI / 2).translate(0, h, 0);
      roofParts.push(painted(slab, '#b9b4ab'));
    }
    colliders.push({ poly: b.poly, top: h });

    // Ventanas (bloques), balcones y portal
    const frameCol = new THREE.Color(pick(PALETTE.frames, b.id, 'w'));
    const hasBalc = b.levels >= 4 && rng(b.id, 'bal') < 0.5;
    const shops = shopFacades.get(b.id) ?? [];
    let doorDone = false;
    for (let i = 0; i < b.poly.length; i++) {
      const a = b.poly[i], c = b.poly[(i + 1) % b.poly.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 2.6) continue;
      const n = outwardNormal(b.poly, i);
      const rotY = Math.atan2(n[0], n[1]);
      tmpQ.setFromAxisAngle(up, rotY);
      const cols = Math.max(1, Math.floor((len - 1) / 3.1));
      for (let k = 0; k < cols; k++) {
        const t = (k + 0.5) / cols;
        const px = a[0] + (c[0] - a[0]) * t, pz = a[1] + (c[1] - a[1]) * t;
        for (let f = 1; f < b.levels; f++) {
          const y = groundH + (f - 1) * 3 + 1.55;
          if (y + 1 > h) break;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(px + n[0] * 0.06, y, pz + n[1] * 0.06), tmpQ, new THREE.Vector3(1, 1, 1));
          frames.push({ m, c: frameCol });
          windows.push({ m: m.clone(), c: new THREE.Color(PALETTE.glass) });
          if (hasBalc && f >= 1 && k % 3 === 1 && len > 8) {
            const mb = new THREE.Matrix4().compose(new THREE.Vector3(px + n[0] * 0.55, y - 1.0, pz + n[1] * 0.55), tmpQ, new THREE.Vector3(1, 1, 1));
            balconies.push({ m: mb, c: new THREE.Color('#f4efe6') });
            railings.push({ m: mb.clone(), c: new THREE.Color(pick(['#2f3540', '#ffffff', '#ffffff', '#5b4a3a'], b.id, 'rail')) });
          }
        }
        // Portal: una puerta por edificio en una fachada sin tienda
        if (!doorDone && b.levels >= 2 && len > 5 && k === Math.floor(cols / 2) &&
          !shops.some((s) => s.facade && Math.hypot(s.facade.x - px, s.facade.z - pz) < 4)) {
          const door = new RoundedBoxGeometry(1.5, 2.4, 0.3, 2, 0.06).applyQuaternion(tmpQ).translate(px + n[0] * 0.1, 1.2, pz + n[1] * 0.1);
          doorParts.push(painted(door, pick(['#7a4b2e', '#5a3a26', '#2f4f6f', '#8a2f2f'], b.id, 'door')));
          const step = new THREE.BoxGeometry(2.2, 0.15, 0.8).applyQuaternion(tmpQ).translate(px + n[0] * 0.4, 0.075, pz + n[1] * 0.4);
          doorParts.push(painted(step, '#cfc7b6'));
          doorDone = true;
        }
      }
    }
  }
  stats.buildings = chunk.buildings.length;
  const bodies = new THREE.Mesh(mergeGeometries(bodyParts), flat('#ffffff', { vertexColors: true, flatShading: true }));
  bodies.castShadow = bodies.receiveShadow = true;
  const roofs = new THREE.Mesh(mergeGeometries(roofParts), flat('#ffffff', { vertexColors: true, flatShading: true }));
  roofs.castShadow = roofs.receiveShadow = true;
  const doors = new THREE.Mesh(mergeGeometries(doorParts), flat('#ffffff', { vertexColors: true }));
  group.add(bodies, roofs, doors);

  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, list: Inst[], shadow = false) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
    im.count = list.length;
    im.castShadow = shadow;
    im.receiveShadow = true;
    group.add(im);
    return im;
  };
  instanced(new RoundedBoxGeometry(1.45, 1.75, 0.22, 2, 0.05), flat('#ffffff'), frames);
  const glassMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const glassIM = instanced(new THREE.BoxGeometry(1.1, 1.4, 0.28), glassMat, windows);
  instanced(new RoundedBoxGeometry(2.2, 0.18, 1.0, 1, 0.05), flat('#ffffff'), balconies, true);
  const railGeo = mergeGeometries([
    new THREE.BoxGeometry(2.2, 0.07, 0.07).translate(0, 0.95, 0.47),
    ...[-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05].map((x) => new THREE.BoxGeometry(0.05, 0.85, 0.05).translate(x, 0.5, 0.47)),
  ])!;
  instanced(railGeo, flat('#ffffff'), railings);
  stats.windows = windows.length;

  // ---------------- Locales: escaparate, toldo y cartel ----------------
  const shopParts: THREE.BufferGeometry[] = [];
  const shopGlassParts: THREE.BufferGeometry[] = [];
  const awningParts: THREE.BufferGeometry[] = [];
  const signPois = chunk.pois.filter((p) => p.facade);
  const atlas = makeSignAtlas(signPois);
  const signGeos: THREE.BufferGeometry[] = [];
  signPois.forEach((p, idx) => {
    const f = p.facade!;
    const rotY = Math.atan2(f.nx, f.nz);
    tmpQ.setFromAxisAngle(up, rotY);
    const at = (dx: number, y: number, dz: number) => new THREE.Vector3(f.x + f.nx * dz + Math.cos(rotY) * dx, y, f.z + f.nz * dz - Math.sin(rotY) * dx);
    const col = catColor(p.cat);
    // marco del escaparate
    shopParts.push(painted(new RoundedBoxGeometry(4.2, 3.0, 0.3, 2, 0.06).applyQuaternion(tmpQ).translate(...at(0, 1.5, 0.08).toArray()), '#2d2f36'));
    shopGlassParts.push(painted(new THREE.BoxGeometry(3.6, 2.3, 0.34).applyQuaternion(tmpQ).translate(...at(0, 1.35, 0.08).toArray()), '#ffe7b0'));
    // toldo inclinado a rayas (dos colores)
    for (let s = 0; s < 6; s++) {
      const stripe = new THREE.BoxGeometry(0.7, 0.08, 1.5).rotateX(0.38).applyQuaternion(tmpQ)
        .translate(...at(-1.75 + s * 0.7, 3.05, 0.8).toArray());
      awningParts.push(painted(stripe, s % 2 ? '#ffffff' : col));
    }
    // cartel con nombre (atlas de texto)
    const g = new THREE.PlaneGeometry(4.0, 1.0);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const r = atlas.rect(idx);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, r.u0 + uv.getX(i) * (r.u1 - r.u0), r.v0 + uv.getY(i) * (r.v1 - r.v0));
    g.applyQuaternion(tmpQ).translate(...at(0, 4.15, 0.22).toArray());
    signGeos.push(g);
    shopParts.push(painted(new RoundedBoxGeometry(4.3, 1.2, 0.25, 2, 0.08).applyQuaternion(tmpQ).translate(...at(0, 4.15, 0.06).toArray()), col));
  });
  if (shopParts.length) {
    group.add(new THREE.Mesh(mergeGeometries(shopParts), flat('#ffffff', { vertexColors: true })));
    const sg = new THREE.Mesh(mergeGeometries(shopGlassParts), new THREE.MeshBasicMaterial({ vertexColors: true }));
    group.add(sg);
    const aw = new THREE.Mesh(mergeGeometries(awningParts), flat('#ffffff', { vertexColors: true }));
    aw.castShadow = true;
    group.add(aw);
    group.add(new THREE.Mesh(mergeGeometries(signGeos), new THREE.MeshBasicMaterial({ map: atlas.texture, transparent: false })));
  }
  stats.shops = signPois.length;

  // ---------------- Suelo, zonas y calles ----------------
  const [minX, minZ, maxX, maxZ] = chunk.bbox;
  void minX; void minZ; void maxX; void maxZ; // el suelo lo pone el terreno
  const areaParts: THREE.BufferGeometry[] = [];
  const AREA_COL: Record<string, [string, number]> = {
    park: [PALETTE.park, 0.06], grass: [PALETTE.grass, 0.05], forest: ['#5aa64a', 0.05], plaza: [PALETTE.paving, 0.09],
    pitch: ['#4fb36a', 0.07], playground: ['#f0b46a', 0.08], parking: ['#9a9ca4', 0.04], water: [PALETTE.water, 0.03],
  };
  const parkPolys: P[][] = [];
  for (const a of chunk.areas) {
    if (a.poly.length < 3) continue;
    const [col, y] = AREA_COL[a.kind];
    const g = new THREE.ShapeGeometry(shapeOf(a.poly)).rotateX(-Math.PI / 2).translate(0, y, 0);
    areaParts.push(painted(g, col));
    if (a.kind === 'park' || a.kind === 'grass') parkPolys.push(a.poly);
  }
  const roadParts: THREE.BufferGeometry[] = [];
  const lineParts: THREE.BufferGeometry[] = [];
  const lamps: THREE.Matrix4[] = [];
  const cars: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const order = (r: Road) => (r.car ? 2 : r.kind === 'waterway' ? 0 : 1);
  for (const r of [...chunk.roads].sort((a, b) => order(a) - order(b))) {
    if (r.kind === 'waterway') { roadParts.push(...ribbon(r.pts, r.width, 0.02, PALETTE.water)); continue; }
    if (r.car) {
      roadParts.push(...ribbon(r.pts, r.width + 4.2, 0.12, PALETTE.sidewalk));
      roadParts.push(...ribbon(r.pts, r.width, 0.16, PALETTE.asphalt));
      if (r.width >= 6) lineParts.push(...dashes(r.pts, 0.2, 0.17));
      lamps.push(...alongRoad(r.pts, 24, r.width / 2 + 1.4, r.id));
      if (['residential', 'living_street', 'tertiary', 'unclassified'].includes(r.kind)) cars.push(...parkedCars(r, chunk));
    } else {
      const col = r.kind === 'steps' ? '#cfc4b0' : r.kind === 'cycleway' ? '#c9735a' : PALETTE.paving;
      roadParts.push(...ribbon(r.pts, r.width, 0.1, col));
    }
  }
  const areasMesh = new THREE.Mesh(mergeGeometries(areaParts), flat('#ffffff', { vertexColors: true }));
  areasMesh.receiveShadow = true;
  const roadsMesh = new THREE.Mesh(mergeGeometries(roadParts), flat('#ffffff', { vertexColors: true }));
  roadsMesh.receiveShadow = true;
  group.add(areasMesh, roadsMesh);
  if (lineParts.length) group.add(new THREE.Mesh(mergeGeometries(lineParts), flat('#f4f1e6')));
  stats.roads = chunk.roads.length;

  // ---------------- Árboles redondeados (parques + OSM) ----------------
  const treePts: P[] = [...chunk.trees];
  for (const poly of parkPolys) {
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
    for (let x = Math.min(...xs) + 3; x < Math.max(...xs); x += 8) {
      for (let z = Math.min(...zs) + 3; z < Math.max(...zs); z += 8) {
        const jx = x + (rng(`${x}`, `${z}`) - 0.5) * 5, jz = z + (rng(`${z}`, `${x}`) - 0.5) * 5;
        if (pointInPolygon([jx, jz], poly) && rng(`${jx}`, 't') < 0.55 && !colliders.some((c) => pointInPolygon([jx, jz], c.poly))) treePts.push([jx, jz]);
      }
    }
  }
  const crownGeo = mergeGeometries([
    new THREE.IcosahedronGeometry(2.2, 1).translate(0, 0, 0),
    new THREE.IcosahedronGeometry(1.6, 1).translate(1.3, -0.4, 0.5),
    new THREE.IcosahedronGeometry(1.5, 1).translate(-1.1, -0.5, -0.6),
  ].map((g) => g.toNonIndexed()))!;
  crownGeo.computeVertexNormals();
  const crowns = new THREE.InstancedMesh(crownGeo, flat('#ffffff'), Math.max(1, treePts.length));
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.32, 3, 7).translate(0, 1.5, 0), flat('#8a5a3a'), Math.max(1, treePts.length));
  const greens = ['#5cb85c', '#4fae4f', '#7ac74f', '#3f9e55', '#8bcf5a'].map((c) => new THREE.Color(c));
  treePts.forEach(([x, z], i) => {
    const s = 0.8 + rng(`${x}${z}`, 's') * 0.6;
    const q = new THREE.Quaternion().setFromAxisAngle(up, rng(`${x}`, 'r') * 6.28);
    crowns.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 3 * s + 1.8 * s, z), q, new THREE.Vector3(s, s, s)));
    crowns.setColorAt(i, greens[Math.floor(rng(`${z}`, 'g') * greens.length)]);
    trunks.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s)));
  });
  crowns.count = trunks.count = treePts.length;
  crowns.castShadow = trunks.castShadow = true;
  group.add(crowns, trunks);
  stats.trees = treePts.length;

  // ---------------- Farolas ----------------
  const posts = new THREE.InstancedMesh(
    mergeGeometries([new THREE.CylinderGeometry(0.09, 0.13, 4.6, 8).translate(0, 2.3, 0), new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6).rotateZ(Math.PI / 2).translate(0.4, 4.55, 0)])!,
    flat('#2f3640'), Math.max(1, lamps.length));
  const lampMat = new THREE.MeshLambertMaterial({ color: '#fff4cf', emissive: '#000000' });
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 12, 8).scale(1, 0.7, 1).translate(0.85, 4.45, 0), lampMat, Math.max(1, lamps.length));
  lamps.forEach((m, i) => { posts.setMatrixAt(i, m); heads.setMatrixAt(i, m); });
  posts.count = heads.count = lamps.length;
  posts.castShadow = true;
  const poolMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(5, 20).rotateX(-Math.PI / 2).translate(0.85, 0.2, 0), poolMat, Math.max(1, lamps.length));
  lamps.forEach((m, i) => pools.setMatrixAt(i, m));
  pools.count = lamps.length;
  group.add(posts, heads, pools);

  // ---------------- Coches aparcados (redondeados, colores alegres) ----------------
  const body = new THREE.InstancedMesh(
    mergeGeometries([new RoundedBoxGeometry(1.8, 0.75, 4.0, 3, 0.3).translate(0, 0.72, 0), new RoundedBoxGeometry(1.6, 0.65, 2.1, 3, 0.25).translate(0, 1.32, -0.2)])!,
    flat('#ffffff'), Math.max(1, cars.length));
  const glass = new THREE.InstancedMesh(new RoundedBoxGeometry(1.64, 0.45, 2.0, 2, 0.15).translate(0, 1.36, -0.2), flat('#3a4f66'), Math.max(1, cars.length));
  const wheelsGeo = mergeGeometries([-1, 1].flatMap((sx) => [-1, 1].map((sz) =>
    new THREE.CylinderGeometry(0.36, 0.36, 0.3, 12).rotateZ(Math.PI / 2).translate(sx * 0.82, 0.36, sz * 1.3))))!;
  const wheels = new THREE.InstancedMesh(wheelsGeo, flat('#222428'), Math.max(1, cars.length));
  cars.forEach((c, i) => { body.setMatrixAt(i, c.m); body.setColorAt(i, c.c); glass.setMatrixAt(i, c.m); wheels.setMatrixAt(i, c.m); });
  body.count = glass.count = wheels.count = cars.length;
  body.castShadow = true;
  group.add(body, glass, wheels);
  stats.cars = cars.length;

  // Ventanas iluminadas de noche (≈ 35 %)
  const dayCol = new THREE.Color(PALETTE.glass);
  const litCol = new THREE.Color('#ffd27a');
  const darkCol = new THREE.Color('#25324a');
  return {
    group,
    colliders,
    stats,
    setNight(night: boolean) {
      windows.forEach((_, i) => glassIM.setColorAt(i, night ? (rng(String(i), 'lit') < 0.35 ? litCol : darkCol) : dayCol));
      glassIM.instanceColor!.needsUpdate = true;
      glassMat.emissive.set(night ? '#000000' : '#000000');
      glassIM.material = night ? new THREE.MeshBasicMaterial({ color: '#ffffff' }) : glassMat;
      lampMat.emissive.set(night ? '#ffd27a' : '#000000');
      poolMat.opacity = night ? 0.35 : 0;
    },
  };

  // ---- auxiliares de calles ----
  function ribbon(pts: P[], w: number, y: number, color: string): THREE.BufferGeometry[] {
    const out: THREE.BufferGeometry[] = [];
    const pos: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = (-(bz - az) / len) * (w / 2), nz = ((bx - ax) / len) * (w / 2);
      pos.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, ax - nx, y, az - nz);
      pos.push(bx + nx, y, bz + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // orientación: que la cara mire hacia arriba
    g.computeVertexNormals();
    const nrm = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
    fixWinding(g);
    out.push(painted(g, color));
    // uniones redondeadas
    for (let i = 0; i < pts.length; i++) {
      out.push(painted(new THREE.CircleGeometry(w / 2, 10).rotateX(-Math.PI / 2).translate(pts[i][0], y, pts[i][1]), color));
    }
    return out;
  }
  function dashes(pts: P[], w: number, y: number) {
    const out: THREE.BufferGeometry[] = [];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const len = Math.hypot(bx - ax, bz - az);
      const ang = Math.atan2(bx - ax, bz - az);
      for (let d = 2; d < len - 1.5; d += 6) {
        const t = d / len;
        out.push(new THREE.BoxGeometry(w, 0.02, 2.4).rotateY(ang).translate(ax + (bx - ax) * t, y, az + (bz - az) * t));
      }
    }
    return out;
  }
  function alongRoad(pts: P[], every: number, off: number, id: string) {
    const out: THREE.Matrix4[] = [];
    let acc = rng(id, 'l') * every;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const len = Math.hypot(bx - ax, bz - az);
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      for (; acc < len; acc += every) {
        const side = Math.floor(acc / every) % 2 ? 1 : -1;
        const x = ax + ((bx - ax) * acc) / len + nx * off * side, z = az + ((bz - az) * acc) / len + nz * off * side;
        if (colliders.some((c) => pointInPolygon([x, z], c.poly))) continue;
        const rot = Math.atan2(-nx * side, -nz * side) - Math.PI / 2;
        out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.12, z), new THREE.Quaternion().setFromAxisAngle(up, rot), new THREE.Vector3(1, 1, 1)));
      }
      acc -= len;
    }
    return out;
  }
  function parkedCars(r: Road, c: WorldChunk) {
    const out: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const colors = ['#e2533b', '#3b7be2', '#f2c230', '#ffffff', '#2fa35a', '#9b59b6', '#ff8a3d', '#5fc6d9', '#e8e8e8', '#30343f'];
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 10) continue;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const ang = Math.atan2(bx - ax, bz - az);
      for (let d = 5; d < len - 5; d += 5.6) {
        const key = `${r.id}-${i}-${d}`;
        if (rng(key, 'car') > 0.45) continue;
        const side = rng(key, 'side') < 0.5 ? -1 : 1;
        const off = r.width / 2 - 1.1;
        const x = ax + ((bx - ax) * d) / len + nx * off * side, z = az + ((bz - az) * d) / len + nz * off * side;
        if (c.buildings.some((b) => pointInPolygon([x, z], b.poly))) continue;
        out.push({
          m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0.16, z), new THREE.Quaternion().setFromAxisAngle(up, ang + (side > 0 ? Math.PI : 0)), new THREE.Vector3(1, 1, 1)),
          c: new THREE.Color(colors[Math.floor(rng(key, 'col') * colors.length)]),
        });
      }
    }
    return out;
  }
}

/** Asegura que los triángulos miren hacia +y (si no, no se ven con backface culling). */
function fixWinding(g: THREE.BufferGeometry) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) {
    const ax = p.getX(i), az = p.getZ(i), bx = p.getX(i + 1), bz = p.getZ(i + 1), cx = p.getX(i + 2), cz = p.getZ(i + 2);
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (ny < 0) {
      const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1);
      p.setXYZ(i + 1, cx, p.getY(i + 2), cz);
      p.setXYZ(i + 2, x, y, z);
    }
  }
}

/** Atlas de carteles: un único canvas con todos los nombres (1 textura, 1 draw call). */
function makeSignAtlas(pois: Poi[]) {
  const W = 512, H = 128;
  const cols = 8;
  const rows = Math.max(1, Math.ceil(pois.length / cols));
  const canvas = document.createElement('canvas');
  canvas.width = W * cols;
  canvas.height = H * rows;
  const ctx = canvas.getContext('2d')!;
  pois.forEach((p, i) => {
    const x = (i % cols) * W, y = Math.floor(i / cols) * H;
    ctx.fillStyle = catColor(p.cat);
    ctx.fillRect(x, y, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 8, y + 8, W - 16, H - 16);
    ctx.fillStyle = catColor(p.cat);
    ctx.fillRect(x + 14, y + 14, W - 28, H - 28);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = 54;
    ctx.font = `900 ${size}px -apple-system, "Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif`;
    const name = p.name.toUpperCase();
    while (ctx.measureText(name).width > W - 50 && size > 22) { size -= 2; ctx.font = `900 ${size}px -apple-system, "Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif`; }
    ctx.fillText(name, x + W / 2, y + H / 2 - 10);
    ctx.font = `700 22px -apple-system, Arial, sans-serif`;
    ctx.fillText(CATEGORY_LABEL[p.cat].toUpperCase(), x + W / 2, y + H - 28);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return {
    texture,
    rect(i: number) {
      const cx = i % cols, cy = Math.floor(i / cols);
      return { u0: cx / cols, u1: (cx + 1) / cols, v0: 1 - (cy + 1) / rows, v1: 1 - cy / rows };
    },
  };
}
