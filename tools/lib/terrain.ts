/** Utilidades de terreno (puras, testeables). */

/** Decodifica un píxel Terrarium (AWS Terrain Tiles) a metros. */
export function terrariumHeight(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Coordenadas de tesela slippy-map (fraccionarias) para lat/lon. */
export function lonLatToTile(lon: number, lat: number, z: number): [number, number] {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const lr = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * n;
  return [x, y];
}

/** Rejilla de alturas regular en coordenadas locales del juego. */
export interface HeightGrid {
  minX: number; minZ: number; step: number; cols: number; rows: number;
  /** alturas en metros sobre el origen del juego (puede ser negativa) */
  data: Float32Array;
  originElevation: number;
}

/** Interpolación bilineal; fuera de la rejilla devuelve el borde más cercano. */
export function sampleGrid(g: HeightGrid, x: number, z: number): number {
  const fx = Math.max(0, Math.min(g.cols - 1.001, (x - g.minX) / g.step));
  const fz = Math.max(0, Math.min(g.rows - 1.001, (z - g.minZ) / g.step));
  const ix = Math.floor(fx), iz = Math.floor(fz);
  const tx = fx - ix, tz = fz - iz;
  const at = (c: number, r: number) => g.data[r * g.cols + c];
  const a = at(ix, iz) * (1 - tx) + at(ix + 1, iz) * tx;
  const b = at(ix, iz + 1) * (1 - tx) + at(ix + 1, iz + 1) * tx;
  return a * (1 - tz) + b * tz;
}

/** Serializa a binario compacto: Int16 en decímetros (±3276 m). */
export function encodeGrid(g: HeightGrid): { meta: Omit<HeightGrid, 'data'>; bin: Uint8Array } {
  const out = new Int16Array(g.data.length);
  for (let i = 0; i < g.data.length; i++) out[i] = Math.round(g.data[i] * 10);
  const { data: _d, ...meta } = g;
  return { meta, bin: new Uint8Array(out.buffer) };
}

export function decodeGrid(meta: Omit<HeightGrid, 'data'>, bin: ArrayBuffer): HeightGrid {
  const i16 = new Int16Array(bin);
  const data = new Float32Array(i16.length);
  for (let i = 0; i < i16.length; i++) data[i] = i16[i] / 10;
  return { ...meta, data };
}
