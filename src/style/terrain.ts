import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { decodeGrid, sampleGrid, type HeightGrid } from '../../tools/lib/terrain';
import { flat } from './materials';

export async function loadTerrain(base: string): Promise<HeightGrid> {
  const meta = await (await fetch(`${base}world/terrain.json`)).json();
  const bin = await (await fetch(`${base}world/terrain.bin`)).arrayBuffer();
  return decodeGrid(meta, bin);
}

/**
 * Terreno low-poly con colores planos. Dentro de la zona urbana cargada se aplana a la cota 0
 * (provisional: cuando haya MDT de 1 m cada edificio se asentará en su cota real).
 */
export function buildTerrain(grid: HeightGrid, flatBox: [number, number, number, number], opts: { step: number; radius: number; trees: number }) {
  const [bx0, bz0, bx1, bz1] = flatBox;
  const flatten = (x: number, z: number, h: number) => {
    const dx = Math.max(bx0 - x, 0, x - bx1), dz = Math.max(bz0 - z, 0, z - bz1);
    const d = Math.hypot(dx, dz);
    const k = THREE.MathUtils.smoothstep(d, 10, 160);
    return h * k - 0.06 * (1 - k);
  };
  const height = (x: number, z: number) => flatten(x, z, sampleGrid(grid, x, z));
  const n = Math.round((opts.radius * 2) / opts.step);
  const geo = new THREE.PlaneGeometry(opts.radius * 2, opts.radius * 2, n, n).rotateX(-Math.PI / 2).toNonIndexed();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const C = {
    town: new THREE.Color('#d5cdbd'), meadow: new THREE.Color('#98d268'), meadow2: new THREE.Color('#8fcc61'),
    forest: new THREE.Color('#4f9e48'), steep: new THREE.Color('#6f9a54'), rock: new THREE.Color('#a49a86'), river: new THREE.Color('#7fbf6a'),
  };
  const c = new THREE.Color();
  const forestMask = (x: number, z: number) => Math.sin(x * 0.006 + Math.cos(z * 0.004) * 2) + Math.cos(z * 0.007 - x * 0.002) * 0.8;
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const ny = (nrm.getY(i) + nrm.getY(i + 1) + nrm.getY(i + 2)) / 3;
    const inTown = x > bx0 - 20 && x < bx1 + 20 && z > bz0 - 20 && z < bz1 + 20;
    if (inTown) c.copy(C.town);
    else if (y > 330 && ny < 0.85) c.copy(C.rock);
    else if (forestMask(x, z) > 0.4 || (ny < 0.8 && y > 40)) c.copy(C.forest);
    else if (ny < 0.88) c.copy(C.steep);
    else c.copy((Math.floor(x / 60) + Math.floor(z / 60)) % 2 ? C.meadow : C.meadow2);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  const mesh = new THREE.Mesh(geo, flat('#ffffff', { vertexColors: true, flatShading: true }));
  mesh.receiveShadow = true;

  // Bosques: árboles redondeados instanciados en las laderas
  const crown = mergeGeometries([new THREE.IcosahedronGeometry(3.2, 1), new THREE.IcosahedronGeometry(2.4, 1).translate(1.8, -0.6, 0.6)].map((g) => g.toNonIndexed()))!;
  crown.computeVertexNormals();
  const trees = new THREE.InstancedMesh(crown, flat('#ffffff'), opts.trees);
  const greens = ['#4f9e48', '#5cb85c', '#3f8f45', '#6cbf4f'].map((h) => new THREE.Color(h));
  let count = 0;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let tries = 0; tries < opts.trees * 6 && count < opts.trees; tries++) {
    const x = (rnd() - 0.5) * opts.radius * 1.9, z = (rnd() - 0.5) * opts.radius * 1.9;
    if (x > bx0 - 60 && x < bx1 + 60 && z > bz0 - 60 && z < bz1 + 60) continue;
    const y = height(x, z);
    if (!(forestMask(x, z) > 0.4 || y > 60) || y > 380) continue;
    const s = 0.8 + rnd() * 0.9;
    trees.setMatrixAt(count, new THREE.Matrix4().compose(new THREE.Vector3(x, y + 3 * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 1.1, s)));
    trees.setColorAt(count, greens[Math.floor(rnd() * greens.length)]);
    count++;
  }
  trees.count = count;
  const group = new THREE.Group();
  group.add(mesh, trees);
  return { group, height };
}
