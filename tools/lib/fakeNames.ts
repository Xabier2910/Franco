/**
 * Nombres INVENTADOS para comercios y empresas. Nunca se usa el `name` real de OSM.
 * La elección es determinista (hash del id de OSM) para que el mapa no cambie entre regeneraciones.
 */
export type PoiCategory =
  | 'supermercado' | 'panaderia' | 'carniceria' | 'fruteria'
  | 'restaurante' | 'bar' | 'cafeteria' | 'kebab' | 'pizzeria' | 'txoko'
  | 'ropa' | 'zapateria' | 'peluqueria'
  | 'concesionario' | 'motos' | 'taller' | 'gasolinera'
  | 'ferreteria' | 'moviles' | 'electronica'
  | 'banco' | 'cajero' | 'estanco' | 'farmacia'
  | 'inmobiliaria' | 'gimnasio' | 'armeria'
  | 'tienda';

const N: Record<PoiCategory, { pre: string[]; core: string[] }> = {
  supermercado: { pre: ['Super', 'Merkatu', 'Hiper'], core: ['Txantxangorri', 'Bolintxo', 'Ahorrón', 'Gozo Gozo', 'La Cesta Feliz', 'Txirrin'] },
  panaderia: { pre: ['Panadería', 'Okindegia'], core: ['Miga de Oro', 'Ogi Beroa', 'Hornotxo', 'La Barra Brava'] },
  carniceria: { pre: ['Carnicería', 'Harategia'], core: ['El Chuletón Feliz', 'Txuleta Jauna', 'Don Filete'] },
  fruteria: { pre: ['Frutería', 'Fruta'], core: ['Sagarrak', 'La Pera Limonera', 'Txerri-Sagar'] },
  restaurante: { pre: ['Restaurante', 'Jatetxea', 'Asador'], core: ['Txingudi Txiki', 'El Plato Volador', 'Sutondo', 'Goxo Goxo', 'La Cazuela Loca', 'Erretegi Haundi'] },
  bar: { pre: ['Bar', 'Taberna', 'Bar'], core: ['Txirene', 'Kirrinkin', 'El Farolillo', 'Zapatones', 'La Bota Alegre', 'Kalimotxo Klub', 'Pintxo Loco', 'Barra Libre'] },
  cafeteria: { pre: ['Cafetería', 'Kafetegia'], core: ['Taza Txiki', 'Kafe Beltza', 'El Cortado Nervioso', 'Croissant Hiria'] },
  kebab: { pre: ['Kebab'], core: ['Turbo', 'Döner Galaxy', 'Rulo Real', 'Pitta Express'] },
  pizzeria: { pre: ['Pizzería'], core: ['Mamma Txiki', 'La Masa Madre', 'Pizza Bomba'] },
  txoko: { pre: ['Txoko'], core: ['Lagunak', 'Sukalde Zaharra', 'Mahai Luzea'] },
  ropa: { pre: ['Moda', 'Boutique', ''], core: ['Kale Style', 'Trapitos', 'Zara-Zarakatz', 'Look Galdakao', 'Txaketa', 'Bizkar Urban'] },
  zapateria: { pre: ['Zapatería', 'Oinetakoak'], core: ['Pisa Fuerte', 'Txanklas', 'El Tacón Rebelde'] },
  peluqueria: { pre: ['Peluquería', 'Ile-apaindegia', 'Barbería'], core: ['Tijeretazo', 'Bigote Fino', 'Melenas', 'Ilea & Co', 'Corte Limpio'] },
  concesionario: { pre: ['Concesionario', 'Autos'], core: ['Motorpaz', 'Ruedas del Norte', 'Kotxe Berri', 'Vroom Bizkaia'] },
  motos: { pre: ['Motos'], core: ['Txirrin Moto', 'Dos Ruedas', 'Brum Brum'] },
  taller: { pre: ['Taller', 'Lantegia'], core: ['El Gato Hidráulico', 'Pistón Loco', 'Tuning Ibaizabal', 'Llave Inglesa'] },
  gasolinera: { pre: ['Gasolinera'], core: ['PetroTxiki', 'Gasoil Galdakao', 'Surtidor 634', 'Benzin Bizi'] },
  ferreteria: { pre: ['Ferretería', 'Burdindegia'], core: ['El Tornillo Feliz', 'Torloju', 'Clavo Ardiendo', 'Todo Herramienta'] },
  moviles: { pre: ['Móviles', 'Telefonía'], core: ['PantallaRota', 'Cobertura Total', 'Mugikor Plus', 'BateríaLlena'] },
  electronica: { pre: ['Electrónica'], core: ['Chispas', 'Enchufe', 'Kable Gune'] },
  banco: { pre: ['Banco', 'Caja'], core: ['Ibaizabal', 'del Monte Txiki', 'Kutxa Berri', 'Interés Simple'] },
  cajero: { pre: ['Cajero'], core: ['24h'] },
  estanco: { pre: ['Estanco'], core: ['nº 3', 'La Colilla', 'Ke Ke'] },
  farmacia: { pre: ['Farmacia'], core: ['Botika', 'Cruz Verde Galdakao', 'Pastillita'] },
  inmobiliaria: { pre: ['Inmobiliaria'], core: ['Etxe Berri', 'Ladrillo Feliz', 'Llave en Mano', 'Pisos Ibaizabal'] },
  gimnasio: { pre: ['Gimnasio', 'Gym'], core: ['Musculitos', 'Indartsu', 'Pesas y Penas', 'Sudor Bizkaia'] },
  armeria: { pre: [''], core: ['Trastero 13'] },
  tienda: { pre: ['Tienda', 'Denda', 'Bazar'], core: ['Txiki', 'De Todo Un Poco', 'Kale Nagusia', 'El Rincón', 'Gauza Asko'] },
};

/** Horario [abre, cierra] en horas (cierra > 24 = de madrugada). */
export const HOURS: Record<PoiCategory, [number, number]> = {
  supermercado: [9, 21.5], panaderia: [7, 14.5], carniceria: [9, 14], fruteria: [9, 20],
  restaurante: [13, 23.5], bar: [8, 25], cafeteria: [7, 20], kebab: [12, 26], pizzeria: [13, 24], txoko: [19, 26],
  ropa: [10, 20.5], zapateria: [10, 20], peluqueria: [9.5, 19],
  concesionario: [9, 20], motos: [9, 20], taller: [8, 19], gasolinera: [6, 23],
  ferreteria: [9, 20], moviles: [10, 21], electronica: [10, 21],
  banco: [8.5, 14.5], cajero: [0, 24], estanco: [9, 21], farmacia: [9, 21.5],
  inmobiliaria: [9.5, 19.5], gimnasio: [7, 23], armeria: [22, 28], tienda: [10, 20.5],
};

export function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

/** Nombre inventado. Si por casualidad coincide con el nombre real, se elige otro. */
export function fakeName(cat: PoiCategory, id: string, realName = ''): string {
  const n = N[cat];
  const h = hash32(id + cat);
  for (let k = 0; k < 12; k++) {
    const pre = n.pre[(h + k) % n.pre.length];
    const core = n.core[((h >>> 8) + k * 7) % n.core.length];
    const name = (pre ? `${pre} ${core}` : core).trim();
    if (!realName || (!norm(realName).includes(norm(core)) && norm(name) !== norm(realName))) return name;
  }
  return `${n.pre[0] || 'Local'} ${id.slice(-3)}`;
}

/** Clasifica las etiquetas de OSM en una categoría del juego (o null si no es un negocio jugable). */
export function categorize(t: Record<string, string>): PoiCategory | null {
  const s = t.shop, a = t.amenity, l = t.leisure, o = t.office;
  if (s === 'supermarket' || s === 'convenience' || s === 'deli' || s === 'frozen_food') return 'supermercado';
  if (s === 'bakery' || s === 'pastry' || s === 'confectionery') return 'panaderia';
  if (s === 'butcher') return 'carniceria';
  if (s === 'greengrocer') return 'fruteria';
  if (a === 'fast_food') return /kebab|doner|turkish/.test(t.cuisine ?? '') ? 'kebab' : /pizza/.test(t.cuisine ?? '') ? 'pizzeria' : 'kebab';
  if (a === 'restaurant') return /pizza/.test(t.cuisine ?? '') ? 'pizzeria' : 'restaurante';
  if (a === 'bar' || a === 'pub' || a === 'biergarten' || a === 'nightclub') return 'bar';
  if (a === 'cafe' || a === 'ice_cream') return 'cafeteria';
  if (a === 'social_club' || t.club === 'gastronomic') return 'txoko';
  if (s === 'clothes' || s === 'boutique' || s === 'fashion' || s === 'fashion_accessories' || s === 'bag') return 'ropa';
  if (s === 'shoes') return 'zapateria';
  if (s === 'hairdresser' || s === 'beauty' || s === 'barber' || s === 'cosmetics') return 'peluqueria';
  if (s === 'car') return 'concesionario';
  if (s === 'motorcycle') return 'motos';
  if (s === 'car_repair' || s === 'tyres' || s === 'car_parts' || a === 'car_wash') return 'taller';
  if (a === 'fuel') return 'gasolinera';
  if (s === 'hardware' || s === 'doityourself' || s === 'paint' || s === 'trade') return 'ferreteria';
  if (s === 'mobile_phone' || s === 'telecommunication') return 'moviles';
  if (s === 'electronics' || s === 'computer' || s === 'appliance') return 'electronica';
  if (a === 'bank' || a === 'bureau_de_change') return 'banco';
  if (a === 'atm') return 'cajero';
  if (s === 'tobacco' || s === 'e-cigarette') return 'estanco';
  if (a === 'pharmacy' || s === 'chemist') return 'farmacia';
  if (o === 'estate_agent' || s === 'estate_agent') return 'inmobiliaria';
  if (l === 'fitness_centre' || l === 'sports_centre' || s === 'sports') return 'gimnasio';
  if (s && s !== 'vacant' && s !== 'no') return 'tienda';
  return null;
}

/** Lugares sensibles: existen en el mapa pero NUNCA son escenario de misiones ni tiroteos. */
export function isSensitive(t: Record<string, string>): boolean {
  const a = t.amenity, b = t.building, h = t.healthcare;
  return (
    ['hospital', 'clinic', 'doctors', 'school', 'kindergarten', 'college', 'university', 'place_of_worship', 'childcare'].includes(a ?? '') ||
    ['hospital', 'school', 'church', 'chapel', 'cathedral', 'kindergarten', 'university', 'college'].includes(b ?? '') ||
    ['hospital', 'clinic', 'centre', 'doctor'].includes(h ?? '')
  );
}

export const CATEGORY_LABEL: Record<PoiCategory, string> = {
  supermercado: 'Supermercado', panaderia: 'Panadería', carniceria: 'Carnicería', fruteria: 'Frutería',
  restaurante: 'Restaurante', bar: 'Bar', cafeteria: 'Cafetería', kebab: 'Kebab', pizzeria: 'Pizzería', txoko: 'Txoko',
  ropa: 'Ropa', zapateria: 'Zapatería', peluqueria: 'Peluquería', concesionario: 'Concesionario', motos: 'Motos',
  taller: 'Taller', gasolinera: 'Gasolinera', ferreteria: 'Ferretería', moviles: 'Móviles', electronica: 'Electrónica',
  banco: 'Banco', cajero: 'Cajero', estanco: 'Estanco', farmacia: 'Farmacia', inmobiliaria: 'Inmobiliaria',
  gimnasio: 'Gimnasio', armeria: 'Armería', tienda: 'Tienda',
};
