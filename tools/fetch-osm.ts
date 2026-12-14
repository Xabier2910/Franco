/**
 * Descarga datos de OpenStreetMap de un recuadro (lat/lon) y los guarda en tools/cache/.
 * Usa la API oficial 0.6 (máx. 0,25 grados², 50.000 nodos por petición): los recuadros grandes se trocean.
 * Alternativas si falla: Overpass (overpass-api.de) o un archivo exportado a mano en tools/input/*.osm
 *
 *   node tools/fetch-osm.ts <minLon> <minLat> <maxLon> <maxLat> <nombre>
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const [minLon, minLat, maxLon, maxLat] = process.argv.slice(2, 6).map(Number);
const name = process.argv[6] ?? 'zona';
if (![minLon, minLat, maxLon, maxLat].every(Number.isFinite)) {
  console.error('Uso: node tools/fetch-osm.ts <minLon> <minLat> <maxLon> <maxLat> <nombre>');
  process.exit(1);
}
mkdirSync('tools/cache', { recursive: true });
const STEP = 0.012;
let n = 0;
for (let lon = minLon; lon < maxLon; lon += STEP) {
  for (let lat = minLat; lat < maxLat; lat += STEP) {
    const bbox = [lon, lat, Math.min(lon + STEP, maxLon), Math.min(lat + STEP, maxLat)].map((v) => v.toFixed(5)).join(',');
    const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${bbox}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'francotirador-galdakao-map-pipeline/0.2' } });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const file = `tools/cache/${name}-${n++}.osm`;
    writeFileSync(file, await res.text());
    console.log('ok', file, bbox);
  }
}
