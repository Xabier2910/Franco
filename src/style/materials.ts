import * as THREE from 'three';

/**
 * Estilo "Schedule I": colores planos y saturados, sin texturas, sombreado Lambert suave
 * (no bandas duras de toon) y luz cálida de atardecer. Un material por color, compartido.
 */
const cache = new Map<string, THREE.MeshLambertMaterial>();
export function flat(color: THREE.ColorRepresentation, opts: { flatShading?: boolean; vertexColors?: boolean; emissive?: THREE.ColorRepresentation } = {}) {
  const key = `${new THREE.Color(color).getHexString()}|${opts.flatShading ? 1 : 0}|${opts.vertexColors ? 1 : 0}|${opts.emissive ?? ''}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: !!opts.flatShading, vertexColors: !!opts.vertexColors });
    if (opts.emissive) m.emissive = new THREE.Color(opts.emissive);
    cache.set(key, m);
  }
  return m;
}

/** Cielo con degradado (cénit → horizonte cálido). */
export function skyDome(top: string, horizon: string, bottom: string) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) }, bottom: { value: new THREE.Color(bottom) } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.55, h), 0.8)) : mix(horizon, bottom, smoothstep(0.0, 0.2, -h));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 12), mat);
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}

/** Pinta una geometría con un color por vértice (para fusionar muchas piezas en una malla). */
export function painted(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}

export const PALETTE = {
  facades: ['#f3e6cf', '#f0d29b', '#f2b591', '#e8907a', '#a9d3e6', '#bfe0b4', '#fbf6ee', '#f7dd7a', '#e3c6e8', '#d9b48f', '#9fc8c0'],
  base: ['#cbbca4', '#c2b49c', '#b9c0c7', '#d6c7ad', '#bfae93'],
  roofs: ['#d9583b', '#c44a35', '#e0703f', '#8f4a3a', '#6d6f7d'],
  frames: ['#ffffff', '#ffffff', '#3a4a5c', '#7a4b2e', '#2f6b5a'],
  glass: '#5f9fcc',
  asphalt: '#5d6170',
  sidewalk: '#e6dfd1',
  paving: '#eadcc0',
  grass: '#8fd16a',
  park: '#7cc75b',
  ground: '#d5cdbd',
  water: '#4fb6e0',
};
