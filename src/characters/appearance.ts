/** Aspecto de un personaje caricaturesco (lo usará el creador de personaje en la fase 3). */
export interface Appearance {
  body: 'flaco' | 'normal' | 'fuerte' | 'gordo';
  height: number; // 0.8–1.25
  skin: string;
  hair: 'calvo' | 'corto' | 'rapado' | 'largo' | 'cresta' | 'moño' | 'rizos';
  hairColor: string;
  facialHair: 'nada' | 'bigote' | 'perilla' | 'barba' | 'barba-larga';
  eyes: 'redondos' | 'pequeños' | 'grandes' | 'dormidos';
  eyeColor: string;
  brows: 'finas' | 'gruesas' | 'enfadadas' | 'sorprendidas';
  nose: 'botón' | 'grande' | 'aguileña' | 'chata';
  mouth: 'sonrisa' | 'seria' | 'mueca' | 'abierta';
  ears: 'normales' | 'grandes' | 'enormes';
  glasses: boolean;
  shirt: string;
  pants: string;
  shoes: string;
}

export const SKIN_TONES = ['#f6d7c3', '#eec1a0', '#d9a07a', '#b97a55', '#8d5a3b', '#5e3a26'];

export const DEFAULT_APPEARANCE: Appearance = {
  body: 'normal',
  height: 1,
  skin: SKIN_TONES[1],
  hair: 'corto',
  hairColor: '#3a2a20',
  facialHair: 'nada',
  eyes: 'redondos',
  eyeColor: '#3b2a1a',
  brows: 'gruesas',
  nose: 'botón',
  mouth: 'seria',
  ears: 'normales',
  glasses: false,
  shirt: '#4f6d8f',
  pants: '#2f3441',
  shoes: '#1f1f24',
};

/** Aspecto aleatorio determinista (para NPCs). */
export function randomAppearance(rand: () => number): Appearance {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const palette = ['#d94f4f', '#4f8fd9', '#5fb36b', '#e0b84a', '#9b6bd1', '#e07b39', '#3d3d48', '#eaeaea', '#2c7a7b'];
  return {
    body: pick(['flaco', 'normal', 'normal', 'fuerte', 'gordo'] as const),
    height: 0.85 + rand() * 0.35,
    skin: pick(SKIN_TONES),
    hair: pick(['calvo', 'corto', 'rapado', 'largo', 'cresta', 'moño', 'rizos'] as const),
    hairColor: pick(['#1c1612', '#3a2a20', '#7a4b2a', '#c99b5a', '#e8d38a', '#9a9a9a', '#b5442b']),
    facialHair: pick(['nada', 'nada', 'nada', 'bigote', 'perilla', 'barba', 'barba-larga'] as const),
    eyes: pick(['redondos', 'pequeños', 'grandes', 'dormidos'] as const),
    eyeColor: pick(['#3b2a1a', '#2a5d8f', '#3f7a3f', '#222']),
    brows: pick(['finas', 'gruesas', 'enfadadas', 'sorprendidas'] as const),
    nose: pick(['botón', 'grande', 'aguileña', 'chata'] as const),
    mouth: pick(['sonrisa', 'seria', 'mueca', 'abierta'] as const),
    ears: pick(['normales', 'normales', 'grandes', 'enormes'] as const),
    glasses: rand() < 0.2,
    shirt: pick(palette),
    pants: pick(['#2f3441', '#3b4f7a', '#5a4a3a', '#222', '#6b6b6b']),
    shoes: pick(['#1f1f24', '#eeeeee', '#7a3b2a', '#333']),
  };
}

export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
