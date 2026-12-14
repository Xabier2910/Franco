/** Lector mínimo de OSM XML (formato de la API 0.6 / Overpass `out xml`). Sin dependencias. */
export interface OsmNode { id: string; lat: number; lon: number; tags: Record<string, string> }
export interface OsmWay { id: string; refs: string[]; tags: Record<string, string> }
export interface OsmRelation { id: string; members: { type: string; ref: string; role: string }[]; tags: Record<string, string> }
export interface OsmData { nodes: Map<string, OsmNode>; ways: OsmWay[]; relations: OsmRelation[] }

const attr = (s: string, name: string) => {
  const m = s.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? decodeXml(m[1]) : '';
};
const decodeXml = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function readTags(body: string): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const m of body.matchAll(/<tag\s+k="([^"]*)"\s+v="([^"]*)"\s*\/>/g)) tags[decodeXml(m[1])] = decodeXml(m[2]);
  return tags;
}

export function parseOsmXml(xml: string): OsmData {
  const nodes = new Map<string, OsmNode>();
  const ways: OsmWay[] = [];
  const relations: OsmRelation[] = [];
  // Nodos: autocerrados <node .../> o con cuerpo <node ...>...</node>
  for (const m of xml.matchAll(/<node\b([^>]*?)(\/>|>([\s\S]*?)<\/node>)/g)) {
    const head = m[1];
    if (attr(head, 'visible') === 'false') continue;
    nodes.set(attr(head, 'id'), {
      id: attr(head, 'id'),
      lat: Number(attr(head, 'lat')),
      lon: Number(attr(head, 'lon')),
      tags: m[3] ? readTags(m[3]) : {},
    });
  }
  for (const m of xml.matchAll(/<way\b([^>]*?)>([\s\S]*?)<\/way>/g)) {
    if (attr(m[1], 'visible') === 'false') continue;
    ways.push({
      id: attr(m[1], 'id'),
      refs: [...m[2].matchAll(/<nd\s+ref="(\d+)"/g)].map((x) => x[1]),
      tags: readTags(m[2]),
    });
  }
  for (const m of xml.matchAll(/<relation\b([^>]*?)>([\s\S]*?)<\/relation>/g)) {
    relations.push({
      id: attr(m[1], 'id'),
      members: [...m[2].matchAll(/<member\s+type="(\w+)"\s+ref="(\d+)"\s+role="([^"]*)"/g)].map((x) => ({ type: x[1], ref: x[2], role: x[3] })),
      tags: readTags(m[2]),
    });
  }
  return { nodes, ways, relations };
}
