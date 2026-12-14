import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint, toon } from '../render/toon';
import type { CharacterRig } from './model';

/**
 * Fusiona un personaje entero en UNA geometría con colores por vértice (1 draw call).
 * Para NPCs lejanos/multitud: se animan con balanceo en vez de mover piernas.
 */
export function bakeCharacter(rig: CharacterRig): THREE.BufferGeometry {
  rig.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(rig.root.matrixWorld).invert();
  const parts: THREE.BufferGeometry[] = [];
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.Material;
    if (!(mat as THREE.MeshToonMaterial).isMeshToonMaterial) return; // sin contornos
    const g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    parts.push(paint(g, (mat as THREE.MeshToonMaterial).color));
  });
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

export function bakedMaterial() {
  return toon('#ffffff', { vertexColors: true });
}
