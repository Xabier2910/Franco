import { categorize, fakeName, hash32, HOURS, isSensitive, PoiCategory } from './fakeNames';
import { centroid, cleanRing, closestOnSegment, outwardNormal, P, perimeter, signedArea, simplify } from './geom';
import type { OsmData, OsmWay } from './osm';
import { makeProjector, ORIGIN, round2 } from './project';

export interface Building {
  id: string;
  poly: P[]; // antihorario visto desde arriba (+x este, -z norte)
  levels: number;
  levelsSource: 'osm' | 'altura' | 'estimado';
  height: number;
  kind: string;
  roof: 'hip' | 'flat';
  sensitive?: boolean;
  label?: string; // nombre REAL solo para lugares públicos sensibles/institucionales (iglesia, ayuntamiento)
}
export interface Road { id: string; pts: P[]; kind: string; width: number; name?: string; bridge?: boolean; car: boolean }
export interface Area { id: string; kind: 'park' | 'grass' | 'plaza' | 'water' | 'pitch' | 'parking' | 'playground' | 'forest'; poly: P[]; name?: string }
export interface Poi {
  id: string; x: number; z: number; cat: PoiCategory; name: string; hours: [number, number];
  building?: string; facade?: { x: number; z: number; nx: number; nz: number }; generated?: boolean;
}
export interface Landmark { id: string; x: number; z: number; kind: string; name: string; sensitive: boolean }
export interface WorldChunk {
  origin: { lat: number; lon: number };
  bbox: [number, number, number, number]; // minX, minZ, maxX, maxZ
  buildings: Building[];
  roads: Road[];
  areas: Area[];
  pois: Poi[];
  landmarks: Landmark[];
  trees: P[];
  attribution: string;
}

export const ROAD_WIDTH: Record<string, number> = {
  motorway: 15, trunk: 13, primary: 10, secondary: 9, tertiary: 8, unclassified: 6.5, residential: 6.5,
  living_street: 5.5, service: 4, motorway_link: 6, trunk_link: 6, primary_link: 6, secondary_link: 6, tertiary_link: 5.5,
  pedestrian: 5, footway: 2.2, path: 1.8, steps: 2.2, cycleway: 2.5, track: 3,
};
const CAR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);

/** Plantas cuando OSM no las tiene (el catastro las afinará). Determinista por id. */
export function estimateLevels(kind: string, area: number, id: string): number {
  const r = hash32(id) % 4;
  if (['garage', 'garages', 'shed', 'roof', 'carport', 'kiosk', 'hut', 'service', 'toilets'].includes(kind)) return 1;
  if (['house', 'detached', 'farm', 'semidetached_house', 'bungalow'].includes(kind)) return 2 + (r % 2);
  if (['industrial', 'warehouse', 'commercial', 'retail', 'sports_hall'].includes(kind)) return 2;
  if (['church', 'chapel'].includes(kind)) return 4;
  if (area < 35) return 1;
  if (area < 110) return 3 + (r % 2);
  return 5 + r; // bloques de viviendas típicos del centro: 5–8 plantas
}

export function buildingFromTags(id: string, poly: P[], t: Record<string, string>): Building | null {
  let ring = simplify(cleanRing(poly), 0.25);
  if (ring.length < 3) return null;
  const area = signedArea(ring);
  if (Math.abs(area) < 6) return null;
  // Normaliza el sentido (área positiva con la fórmula de signedArea)
  if (area < 0) ring = ring.slice().reverse();
  const kind = t.building === 'yes' || !t.building ? (t['building:part'] ? 'part' : 'yes') : t.building;
  let levels: number;
  let src: Building['levelsSource'];
  const lv = parseFloat(t['building:levels'] ?? '');
  const ht = parseFloat(t.height ?? '');
  if (Number.isFinite(lv) && lv > 0) { levels = Math.round(lv); src = 'osm'; }
  else if (Number.isFinite(ht) && ht > 0) { levels = Math.max(1, Math.round(ht / 3)); src = 'altura'; }
  else { levels = estimateLevels(kind, Math.abs(area), id); src = 'estimado'; }
  const groundH = levels > 2 ? 3.6 : 3;
  const height = Number.isFinite(ht) && ht > 0 ? ht : groundH + (levels - 1) * 3;
  const sensitive = isSensitive({ ...t, building: kind });
  const roof: Building['roof'] = t['roof:shape'] === 'flat' ? 'flat' : ['industrial', 'warehouse', 'retail', 'commercial'].includes(kind) ? 'flat'
    : hash32(id) % 5 === 0 ? 'flat' : 'hip';
  const b: Building = { id, poly: ring.map(([x, z]) => [round2(x), round2(z)] as P), levels, levelsSource: src, height: round2(height), kind, roof };
  if (sensitive) b.sensitive = true;
  if (sensitive || t.amenity === 'townhall') b.label = t.name;
  return b;
}

function wayPoly(w: OsmWay, data: OsmData, proj: ReturnType<typeof makeProjector>): P[] | null {
  const pts: P[] = [];
  for (const r of w.refs) {
    const n = data.nodes.get(r);
    if (!n) return null; // tesela incompleta: se ignora
    pts.push(proj.toLocal(n.lat, n.lon));
  }
  return pts;
}

function inBox(p: P, b: [number, number, number, number], m = 0) {
  return p[0] >= b[0] - m && p[0] <= b[2] + m && p[1] >= b[1] - m && p[1] <= b[3] + m;
}

function areaKind(t: Record<string, string>): Area['kind'] | null {
  if (t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'village_green') return 'park';
  if (t.landuse === 'grass' || t.landuse === 'meadow' || t.natural === 'grassland' || t.landuse === 'recreation_ground') return 'grass';
  if (t.landuse === 'forest' || t.natural === 'wood') return 'forest';
  if (t.leisure === 'playground') return 'playground';
  if (t.leisure === 'pitch') return 'pitch';
  if (t.amenity === 'parking' && t.parking !== 'underground') return 'parking';
  if (t.natural === 'water' || t.waterway === 'riverbank' || t.water === 'river') return 'water';
  if (t.place === 'square' || (t.highway === 'pedestrian' && t.area === 'yes') || t['area:highway'] === 'pedestrian') return 'plaza';
  return null;
}

export function extractChunk(data: OsmData, bboxLocal: [number, number, number, number], origin = ORIGIN): WorldChunk {
  const proj = makeProjector(origin);
  const buildings: Building[] = [];
  const roads: Road[] = [];
  const areas: Area[] = [];
  const landmarks: Landmark[] = [];
  const trees: P[] = [];
  const rawPois: { id: string; p: P; t: Record<string, string> }[] = [];

  for (const w of data.ways) {
    const t = w.tags;
    const pts = wayPoly(w, data, proj);
    if (!pts || pts.length < 2) continue;
    const c = centroid(pts);
    const closed = w.refs[0] === w.refs[w.refs.length - 1];
    if ((t.building || t['building:part']) && closed) {
      if (!inBox(c, bboxLocal)) continue;
      if (t.location === 'underground' || t.layer?.startsWith('-')) continue;
      const b = buildingFromTags(w.id, pts, t);
      if (b) buildings.push(b);
      if (categorize(t)) rawPois.push({ id: 'w' + w.id, p: c, t });
      if (t.name && (isSensitive(t) || t.amenity === 'townhall')) landmarks.push({ id: 'w' + w.id, x: round2(c[0]), z: round2(c[1]), kind: t.amenity ?? t.building, name: t.name, sensitive: isSensitive(t) });
      continue;
    }
    const ak = closed ? areaKind(t) : null;
    if (ak) {
      if (!inBox(c, bboxLocal, 60)) continue;
      areas.push({ id: w.id, kind: ak, poly: cleanRing(pts), name: t.name });
      if ((isSensitive(t) || t.amenity === 'townhall') && t.name) landmarks.push({ id: 'w' + w.id, x: round2(c[0]), z: round2(c[1]), kind: t.amenity ?? 'zona', name: t.name, sensitive: isSensitive(t) });
      continue;
    }
    if (closed && isSensitive(t) && t.name) {
      landmarks.push({ id: 'w' + w.id, x: round2(c[0]), z: round2(c[1]), kind: t.amenity ?? 'zona', name: t.name, sensitive: true });
    }
    if (t.highway && ROAD_WIDTH[t.highway] && t.area !== 'yes') {
      if (t.tunnel === 'yes' || t.tunnel === 'building_passage' && false) continue;
      if (!pts.some((p) => inBox(p, bboxLocal, 80))) continue;
      const width = parseFloat(t.width ?? '') || ROAD_WIDTH[t.highway] * (t.oneway === 'yes' && CAR.has(t.highway) && t.highway !== 'motorway' ? 0.7 : 1);
      roads.push({ id: w.id, pts: simplify(pts, 0.3), kind: t.highway, width: round2(width), name: t.name, bridge: t.bridge === 'yes' || undefined, car: CAR.has(t.highway) });
    }
    if (t.waterway === 'river' || t.waterway === 'stream') {
      if (!pts.some((p) => inBox(p, bboxLocal, 80))) continue;
      roads.push({ id: w.id, pts: simplify(pts, 0.5), kind: 'waterway', width: t.waterway === 'river' ? 25 : 3, name: t.name, car: false });
    }
  }
  // Edificios multipolígono (solo el anillo exterior)
  for (const r of data.relations) {
    if (r.tags.type !== 'multipolygon' || !r.tags.building) continue;
    const outer = r.members.find((m) => m.type === 'way' && m.role === 'outer');
    const w = outer && data.ways.find((x) => x.id === outer.ref);
    const pts = w && wayPoly(w, data, proj);
    if (!pts || !inBox(centroid(pts), bboxLocal)) continue;
    const b = buildingFromTags('r' + r.id, pts, r.tags);
    if (b) buildings.push(b);
  }
  for (const n of data.nodes.values()) {
    if (!Object.keys(n.tags).length) continue;
    const p = proj.toLocal(n.lat, n.lon);
    if (!inBox(p, bboxLocal)) continue;
    if (n.tags.natural === 'tree') trees.push(p);
    if (categorize(n.tags)) rawPois.push({ id: 'n' + n.id, p, t: n.tags });
    if ((isSensitive(n.tags) || n.tags.amenity === 'townhall') && n.tags.name) {
      landmarks.push({ id: 'n' + n.id, x: p[0], z: p[1], kind: n.tags.amenity ?? 'lugar', name: n.tags.name, sensitive: isSensitive(n.tags) });
    }
  }
  const pois = rawPois.map(({ id, p, t }) => {
    const cat = categorize(t)!;
    const poi: Poi = { id, x: round2(p[0]), z: round2(p[1]), cat, name: fakeName(cat, id, t.name ?? t.brand ?? ''), hours: HOURS[cat] };
    attachToFacade(poi, buildings);
    return poi;
  });
  return { origin, bbox: bboxLocal, buildings, roads, areas, pois, landmarks, trees, attribution: '© colaboradores de OpenStreetMap (ODbL)' };
}

/** Engancha el local a la fachada más cercana (para poner escaparate, toldo y cartel). */
export function attachToFacade(poi: Poi, buildings: Building[], maxDist = 25) {
  let best: { d: number; b: Building; p: P; n: P } | null = null;
  for (const b of buildings) {
    if (b.sensitive || b.levels < 2) continue;
    const [cx, cz] = centroid(b.poly);
    if (Math.abs(cx - poi.x) > 120 || Math.abs(cz - poi.z) > 120) continue;
    for (let i = 0; i < b.poly.length; i++) {
      const a = b.poly[i], c = b.poly[(i + 1) % b.poly.length];
      if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 4) continue;
      const r = closestOnSegment([poi.x, poi.z], a, c);
      if (r.dist < maxDist && (!best || r.dist < best.d)) {
        best = { d: r.dist, b, p: r.point, n: outwardNormal(b.poly, i) };
      }
    }
  }
  if (best) {
    poi.building = best.b.id;
    poi.facade = { x: round2(best.p[0]), z: round2(best.p[1]), nx: round2(best.n[0]), nz: round2(best.n[1]) };
  }
}

export { perimeter };
