/**
 * Genera una zona del mundo a partir de los .osm de tools/cache (o tools/input).
 *   node tools/build-chunk.ts <prefijo-cache> <salida.json> <minX> <minZ> <maxX> <maxZ>
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extractChunk } from './lib/features';
import { fillGroundFloors } from './lib/groundFloors';
import { parseOsmXml, OsmData } from './lib/osm';

const [prefix, out, ...b] = process.argv.slice(2);
const bbox = b.map(Number) as [number, number, number, number];
const files = [...readdirSync('tools/cache').filter((f) => f.startsWith(prefix)).map((f) => 'tools/cache/' + f),
  ...readdirSync('tools/input').filter((f) => f.startsWith(prefix) && f.endsWith('.osm')).map((f) => 'tools/input/' + f)];
const merged: OsmData = { nodes: new Map(), ways: [], relations: [] };
const seenW = new Set<string>(), seenR = new Set<string>();
for (const f of files) {
  const d = parseOsmXml(readFileSync(f, 'utf8'));
  d.nodes.forEach((n, id) => merged.nodes.set(id, n));
  d.ways.forEach((w) => { if (!seenW.has(w.id)) { seenW.add(w.id); merged.ways.push(w); } });
  d.relations.forEach((r) => { if (!seenR.has(r.id)) { seenR.add(r.id); merged.relations.push(r); } });
}
const chunk = extractChunk(merged, bbox);
const filled = fillGroundFloors(chunk, { center: [0, 0], radius: 260, spacing: 11 });
writeFileSync(out, JSON.stringify(chunk));
const est = chunk.buildings.filter((x) => x.levelsSource === 'estimado').length;
console.log(`${files.length} archivos → ${out}`);
console.log(`edificios ${chunk.buildings.length} (plantas estimadas: ${est}) · calles ${chunk.roads.length} · zonas ${chunk.areas.length}`);
console.log(`locales OSM ${chunk.pois.length - filled} + genéricos ${filled} · árboles ${chunk.trees.length} · lugares ${chunk.landmarks.length}`);
