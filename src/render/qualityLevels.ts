export interface QualityLevel {
  name: string;
  pixelRatio: number;
  drawDistance: number;
  shadows: boolean;
  shadowMapSize: number;
  npcDensity: number;
  propDensity: number;
}

/** De peor a mejor. La calidad automática se mueve por esta escalera. */
export const QUALITY_LEVELS: QualityLevel[] = [
  { name: 'muy baja', pixelRatio: 0.6, drawDistance: 350, shadows: false, shadowMapSize: 0, npcDensity: 0.3, propDensity: 0.4 },
  { name: 'baja', pixelRatio: 0.8, drawDistance: 500, shadows: false, shadowMapSize: 0, npcDensity: 0.5, propDensity: 0.6 },
  { name: 'media', pixelRatio: 1.0, drawDistance: 750, shadows: true, shadowMapSize: 1024, npcDensity: 0.75, propDensity: 0.8 },
  { name: 'alta', pixelRatio: 1.5, drawDistance: 1100, shadows: true, shadowMapSize: 2048, npcDensity: 1, propDensity: 1 },
  { name: 'ultra', pixelRatio: 2.0, drawDistance: 1500, shadows: true, shadowMapSize: 2048, npcDensity: 1, propDensity: 1 },
];

export const PRESET_INDEX = { baja: 1, media: 2, alta: 3 } as const;
