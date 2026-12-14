import { describe, expect, it } from 'vitest';
import { extractChunk, estimateLevels } from '../tools/lib/features';
import { categorize, fakeName, isSensitive } from '../tools/lib/fakeNames';
import { outwardNormal, pointInPolygon, shoelace, simplify, type P } from '../tools/lib/geom';
import { fillGroundFloors } from '../tools/lib/groundFloors';
import { parseOsmXml } from '../tools/lib/osm';
import { makeProjector, ORIGIN } from '../tools/lib/project';
import { decodeGrid, encodeGrid, sampleGrid, terrariumHeight, lonLatToTile } from '../tools/lib/terrain';

const proj = makeProjector();
const ll = (x: number, z: number) => proj.toLatLon(x, z);
let nid = 1;
function node(x: number, z: number, tags: Record<string, string> = {}) {
  const [lat, lon] = ll(x, z);
  const id = nid++;
  const t = Object.entries(tags).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('');
  return { id, xml: t ? `<node id="${id}" lat="${lat}" lon="${lon}">${t}</node>` : `<node id="${id}" lat="${lat}" lon="${lon}"/>` };
}
function fixture() {
  nid = 1;
  const parts: string[] = [];
  const sq = (x0: number, z0: number, w: number, d: number) => {
    const ns = [node(x0, z0), node(x0 + w, z0), node(x0 + w, z0 + d), node(x0, z0 + d)];
    parts.push(...ns.map((n) => n.xml));
    return [...ns.map((n) => n.id), ns[0].id];
  };
  const b1 = sq(0, 0, 20, 12); // bloque de viviendas
  const b2 = sq(40, 0, 15, 15); // iglesia (sensible)
  const r1 = [node(-20, 20), node(80, 20)];
  parts.push(...r1.map((n) => n.xml));
  const bar = node(10, 13, { amenity: 'bar', name: 'Bar Pepe Real' });
  const school = node(47, 7, { amenity: 'school', name: 'Ikastola Real' });
  parts.push(bar.xml, school.xml);
  const way = (id: number, refs: number[], tags: Record<string, string>) =>
    `<way id="${id}">${refs.map((r) => `<nd ref="${r}"/>`).join('')}${Object.entries(tags).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('')}</way>`;
  parts.push(way(100, b1, { building: 'apartments', 'building:levels': '6' }));
  parts.push(way(101, b2, { building: 'church', amenity: 'place_of_worship', name: 'Eliza Real' }));
  parts.push(way(102, r1.map((n) => n.id), { highway: 'residential', name: 'Kale Nagusia' }));
  return `<?xml version="1.0"?><osm version="0.6">${parts.join('\n')}</osm>`;
}

describe('proyección', () => {
  it('el origen es (0,0) y es reversible', () => {
    const o = proj.toLocal(ORIGIN.lat, ORIGIN.lon);
    expect(Math.abs(o[0]) + Math.abs(o[1])).toBe(0);
    const [lat, lon] = proj.toLatLon(1234.5, -987.6);
    const [x, z] = proj.toLocal(lat, lon);
    expect(x).toBeCloseTo(1234.5, 1);
    expect(z).toBeCloseTo(-987.6, 1);
  });
  it('norte = -z, este = +x, escala ~111 km por grado', () => {
    const [x, z] = proj.toLocal(ORIGIN.lat + 0.001, ORIGIN.lon + 0.001);
    expect(z).toBeCloseTo(-111.3, 0);
    expect(x).toBeGreaterThan(80);
    expect(x).toBeLessThan(82);
  });
});

describe('lector OSM', () => {
  it('lee nodos, vías y etiquetas (con entidades XML)', () => {
    const d = parseOsmXml(`<osm><node id="1" lat="43.2" lon="-2.8"><tag k="name" v="Txoko &amp; Co"/></node><node id="2" lat="43.3" lon="-2.9"/>
      <way id="5"><nd ref="1"/><nd ref="2"/><tag k="highway" v="residential"/></way></osm>`);
    expect(d.nodes.size).toBe(2);
    expect(d.nodes.get('1')!.tags.name).toBe('Txoko & Co');
    expect(d.ways[0].refs).toEqual(['1', '2']);
    expect(d.ways[0].tags.highway).toBe('residential');
  });
});

describe('extracción de la zona', () => {
  const chunk = extractChunk(parseOsmXml(fixture()), [-100, -100, 100, 100]);
  it('edificios con su huella real y sus plantas de OSM', () => {
    const b = chunk.buildings.find((x) => x.id === '100')!;
    expect(b.levels).toBe(6);
    expect(b.levelsSource).toBe('osm');
    expect(b.poly).toHaveLength(4);
    expect(b.height).toBeCloseTo(3.6 + 5 * 3);
  });
  it('marca la iglesia y el colegio como sensibles', () => {
    expect(chunk.buildings.find((x) => x.id === '101')!.sensitive).toBe(true);
    expect(chunk.landmarks.some((l) => l.name === 'Ikastola Real' && l.sensitive)).toBe(true);
  });
  it('el bar real se convierte en un negocio con nombre INVENTADO, pegado a su fachada', () => {
    const bar = chunk.pois.find((p) => p.cat === 'bar')!;
    expect(bar.name).not.toMatch(/pepe/i);
    expect(bar.facade).toBeDefined();
    expect(bar.building).toBe('100');
    // la normal de la fachada apunta hacia fuera (hacia el bar, que está al sur del bloque)
    expect(bar.facade!.nz).toBeGreaterThan(0.9);
  });
  it('las calles conservan el nombre real', () => {
    expect(chunk.roads.find((r) => r.name === 'Kale Nagusia')?.car).toBe(true);
  });
  it('los locales genéricos de relleno nunca van en edificios sensibles', () => {
    const c = extractChunk(parseOsmXml(fixture()), [-100, -100, 100, 100]);
    fillGroundFloors(c, { center: [0, 0], radius: 500, spacing: 6 });
    const sens = new Set(c.buildings.filter((b) => b.sensitive).map((b) => b.id));
    expect(c.pois.every((p) => !p.building || !sens.has(p.building))).toBe(true);
  });
});

describe('nombres inventados', () => {
  it('nunca devuelve el nombre real', () => {
    for (let i = 0; i < 300; i++) {
      const real = fakeName('bar', String(i));
      expect(fakeName('bar', String(i), real)).not.toBe(real);
    }
  });
  it('son deterministas', () => {
    expect(fakeName('farmacia', 'n42')).toBe(fakeName('farmacia', 'n42'));
  });
  it('categorías del juego', () => {
    expect(categorize({ shop: 'car' })).toBe('concesionario');
    expect(categorize({ amenity: 'fast_food', cuisine: 'kebab' })).toBe('kebab');
    expect(categorize({ amenity: 'pharmacy' })).toBe('farmacia');
    expect(categorize({ shop: 'hairdresser' })).toBe('peluqueria');
    expect(categorize({ amenity: 'bench' })).toBeNull();
  });
  it('lugares sensibles', () => {
    for (const t of <Record<string, string>[]>[{ amenity: 'hospital' }, { amenity: 'school' }, { amenity: 'kindergarten' }, { amenity: 'clinic' }, { amenity: 'place_of_worship' }, { building: 'church' }]) {
      expect(isSensitive(t)).toBe(true);
    }
    expect(isSensitive({ amenity: 'bar' })).toBe(false);
  });
});

describe('geometría', () => {
  it('normal exterior en ambos sentidos de giro', () => {
    const ccw: P[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const cw = [...ccw].reverse();
    expect(shoelace(ccw)).toBeGreaterThan(0);
    // arista inferior (z=0) de un cuadrado de 0..10: exterior = -z
    expect(outwardNormal(ccw, 0)[1]).toBeCloseTo(-1);
    const i = cw.findIndex((p, k) => p[1] === 0 && cw[(k + 1) % 4][1] === 0);
    expect(outwardNormal(cw, i)[1]).toBeCloseTo(-1);
  });
  it('punto en polígono y simplificación', () => {
    expect(pointInPolygon([5, 5], [[0, 0], [10, 0], [10, 10], [0, 10]])).toBe(true);
    expect(pointInPolygon([15, 5], [[0, 0], [10, 0], [10, 10], [0, 10]])).toBe(false);
    expect(simplify([[0, 0], [5, 0.01], [10, 0]], 0.1)).toEqual([[0, 0], [10, 0]]);
  });
  it('plantas estimadas razonables', () => {
    expect(estimateLevels('garage', 30, 'x')).toBe(1);
    const l = estimateLevels('yes', 400, 'x');
    expect(l).toBeGreaterThanOrEqual(5);
    expect(l).toBeLessThanOrEqual(8);
  });
});

describe('terreno', () => {
  it('decodifica Terrarium', () => {
    expect(terrariumHeight(128, 0, 0)).toBe(0);
    expect(terrariumHeight(128, 100, 128)).toBeCloseTo(100.5);
  });
  it('tesela de Galdakao a z13', () => {
    const [x, y] = lonLatToTile(ORIGIN.lon, ORIGIN.lat, 13);
    expect(Math.floor(x)).toBe(4031);
    expect(Math.floor(y)).toBe(3002);
  });
  it('codifica/decodifica la rejilla y muestrea con bilineal', () => {
    const g = { minX: 0, minZ: 0, step: 10, cols: 2, rows: 2, originElevation: 50, data: new Float32Array([0, 10, 20, 30]) };
    const { meta, bin } = encodeGrid(g);
    const d = decodeGrid(meta, bin.buffer.slice(0) as ArrayBuffer);
    expect(sampleGrid(d, 5, 5)).toBeCloseTo(15);
    expect(sampleGrid(d, -100, -100)).toBeCloseTo(0);
  });
});
