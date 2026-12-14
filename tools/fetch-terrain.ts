/**
 * Terreno real alrededor de Galdakao.
 * Fuente provisional: AWS Terrain Tiles (Terrarium, Open Data; en Europa derivan de EU-DEM/SRTM), ~14 m/píxel a z13.
 * Se sustituirá por el MDT de 1 m del Gobierno Vasco (geoEuskadi) en cuanto su servidor de descargas sea accesible.
 *
 *   npx tsx tools/fetch-terrain.ts <semiancho_m> <paso_m> <salida-sin-extensión>
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { makeProjector, ORIGIN } from './lib/project';
import { encodeGrid, lonLatToTile, terrariumHeight, type HeightGrid } from './lib/terrain';

const half = Number(process.argv[2] ?? 4000);
const step = Number(process.argv[3] ?? 20);
const out = process.argv[4] ?? 'public/world/terrain';
const Z = 13;
const proj = makeProjector();
mkdirSync('tools/cache/terrarium', { recursive: true });

const tiles = new Map<string, PNG>();
async function tile(x: number, y: number) {
  const key = `${x}/${y}`;
  if (tiles.has(key)) return tiles.get(key)!;
  const file = `tools/cache/terrarium/${Z}-${x}-${y}.png`;
  let buf: Buffer;
  if (existsSync(file)) buf = readFileSync(file);
  else {
    const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(file, buf);
    console.log('descargada', url);
  }
  const png = PNG.sync.read(buf);
  tiles.set(key, png);
  return png;
}

async function elevation(lat: number, lon: number) {
  const [fx, fy] = lonLatToTile(lon, lat, Z);
  const tx = Math.floor(fx), ty = Math.floor(fy);
  const png = await tile(tx, ty);
  // bilineal dentro de la tesela (256 px)
  const px = Math.min(254.999, (fx - tx) * 256 - 0.5), py = Math.min(254.999, (fy - ty) * 256 - 0.5);
  const x0 = Math.max(0, Math.floor(px)), y0 = Math.max(0, Math.floor(py));
  const ax = Math.max(0, px - x0), ay = Math.max(0, py - y0);
  const h = (x: number, y: number) => { const i = (y * 256 + x) * 4; return terrariumHeight(png.data[i], png.data[i + 1], png.data[i + 2]); };
  const a = h(x0, y0) * (1 - ax) + h(x0 + 1, y0) * ax;
  const b = h(x0, y0 + 1) * (1 - ax) + h(x0 + 1, y0 + 1) * ax;
  return a * (1 - ay) + b * ay;
}

const cols = Math.round((2 * half) / step) + 1;
const data = new Float32Array(cols * cols);
const originElevation = await elevation(ORIGIN.lat, ORIGIN.lon);
for (let r = 0; r < cols; r++) {
  for (let c = 0; c < cols; c++) {
    const x = -half + c * step, z = -half + r * step;
    const [lat, lon] = proj.toLatLon(x, z);
    data[r * cols + c] = (await elevation(lat, lon)) - originElevation;
  }
}
const grid: HeightGrid = { minX: -half, minZ: -half, step, cols, rows: cols, data, originElevation };
const { meta, bin } = encodeGrid(grid);
writeFileSync(out + '.bin', bin);
writeFileSync(out + '.json', JSON.stringify({ ...meta, source: 'AWS Terrain Tiles (Terrarium) z13 — provisional hasta el MDT 1 m de geoEuskadi' }));
let mn = Infinity, mx = -Infinity;
data.forEach((v) => { mn = Math.min(mn, v); mx = Math.max(mx, v); });
console.log(`${cols}×${cols} · cota origen ${originElevation.toFixed(1)} m · relieve ${mn.toFixed(0)}…+${mx.toFixed(0)} m → ${out}.bin (${bin.length} B)`);
