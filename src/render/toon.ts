import * as THREE from 'three';

let gradient: THREE.DataTexture | null = null;

/** Rampa de 3 tonos para el cel-shading suave (sombra, medio, luz). */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

const cache = new Map<string, THREE.MeshToonMaterial>();

/** Material toon compartido por color (menos cambios de estado = más fps). */
export function toon(color: THREE.ColorRepresentation, opts: { vertexColors?: boolean; flat?: boolean } = {}) {
  const key = `${new THREE.Color(color).getHexString()}|${opts.vertexColors ? 1 : 0}|${opts.flat ? 1 : 0}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color,
      gradientMap: toonGradient(),
      vertexColors: !!opts.vertexColors,
    });
    (m as any).flatShading = !!opts.flat;
    cache.set(key, m);
  }
  return m;
}

/** Contorno barato por "casco invertido": solo para personajes, que es donde más se nota. */
export function outlineMaterial() {
  return new THREE.MeshBasicMaterial({ color: 0x1d1a22, side: THREE.BackSide });
}

/** Pinta toda la geometría de un color como atributo de vértice (para fusionar mallas en una sola). */
export function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
