import { fakeName, hash32, HOURS, PoiCategory } from './fakeNames';
import { closestOnSegment, outwardNormal, P } from './geom';
import type { Poi, WorldChunk } from './features';
import { round2 } from './project';

/** Locales genéricos coherentes para los bajos del centro donde OSM no tiene comercios. */
const FILL: PoiCategory[] = ['bar', 'bar', 'cafeteria', 'tienda', 'peluqueria', 'ropa', 'panaderia', 'restaurante', 'moviles',
  'estanco', 'ferreteria', 'inmobiliaria', 'supermercado', 'kebab', 'zapateria', 'farmacia', 'banco', 'txoko', 'gimnasio', 'pizzeria'];

export function fillGroundFloors(chunk: WorldChunk, opts: { center: P; radius: number; spacing: number }) {
  const carRoads = chunk.roads.filter((r) => r.car && r.kind !== 'service' && !r.kind.startsWith('motorway'));
  const taken = chunk.pois.filter((p) => p.facade).map((p) => [p.facade!.x, p.facade!.z] as P);
  const added: Poi[] = [];
  for (const b of chunk.buildings) {
    if (b.sensitive || b.levels < 3) continue;
    for (let i = 0; i < b.poly.length; i++) {
      const a = b.poly[i], c = b.poly[(i + 1) % b.poly.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 7) continue;
      const n = outwardNormal(b.poly, i);
      // un local cada `spacing` metros de fachada
      const count = Math.floor(len / opts.spacing);
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const p: P = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
        if (Math.hypot(p[0] - opts.center[0], p[1] - opts.center[1]) > opts.radius) continue;
        // la fachada tiene que dar a una calle con coches (a menos de 14 m delante)
        const front: P = [p[0] + n[0] * 6, p[1] + n[1] * 6];
        const faces = carRoads.some((r) => r.pts.some((q, j) => j > 0 && closestOnSegment(front, r.pts[j - 1], q).dist < 8 + r.width / 2));
        if (!faces) continue;
        if (taken.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 8)) continue;
        const id = `g${b.id}-${i}-${k}`;
        const cat = FILL[hash32(id) % FILL.length];
        added.push({ id, x: round2(p[0] + n[0]), z: round2(p[1] + n[1]), cat, name: fakeName(cat, id), hours: HOURS[cat], building: b.id,
          facade: { x: round2(p[0]), z: round2(p[1]), nx: round2(n[0]), nz: round2(n[1]) }, generated: true });
        taken.push(p);
      }
    }
  }
  chunk.pois.push(...added);
  return added.length;
}
