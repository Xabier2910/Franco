export type QualityMode = 'auto' | 'baja' | 'media' | 'alta';

export interface Settings {
  volumeMaster: number;
  volumeMusic: number;
  volumeSfx: number;
  quality: QualityMode;
  fpsTarget: 30 | 60;
  timeSpeed: number;
  effectsIntensity: number;
  vibration: boolean;
  reducedViolence: boolean;
  substanceMechanic: boolean;
  substanceVisuals: number;
  language: 'es' | 'eu' | 'en';
  showFps: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  volumeMaster: 0.8,
  volumeMusic: 0.6,
  volumeSfx: 0.9,
  quality: 'auto',
  fpsTarget: 60,
  timeSpeed: 1,
  effectsIntensity: 1,
  vibration: true,
  reducedViolence: false,
  substanceMechanic: true,
  substanceVisuals: 1,
  language: 'es',
  showFps: false,
};

const clamp = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

/** Mezcla con los valores por defecto y sanea: un ajuste corrupto nunca rompe el arranque. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  const d = DEFAULT_SETTINGS;
  return {
    volumeMaster: clamp(r.volumeMaster, 0, 1, d.volumeMaster),
    volumeMusic: clamp(r.volumeMusic, 0, 1, d.volumeMusic),
    volumeSfx: clamp(r.volumeSfx, 0, 1, d.volumeSfx),
    quality: (['auto', 'baja', 'media', 'alta'] as const).includes(r.quality as QualityMode) ? r.quality! : d.quality,
    fpsTarget: r.fpsTarget === 30 ? 30 : 60,
    timeSpeed: clamp(r.timeSpeed, 0.25, 4, d.timeSpeed),
    effectsIntensity: clamp(r.effectsIntensity, 0, 1, d.effectsIntensity),
    vibration: typeof r.vibration === 'boolean' ? r.vibration : d.vibration,
    reducedViolence: typeof r.reducedViolence === 'boolean' ? r.reducedViolence : d.reducedViolence,
    substanceMechanic: typeof r.substanceMechanic === 'boolean' ? r.substanceMechanic : d.substanceMechanic,
    substanceVisuals: clamp(r.substanceVisuals, 0, 1, d.substanceVisuals),
    language: (['es', 'eu', 'en'] as const).includes(r.language as any) ? r.language! : d.language,
    showFps: typeof r.showFps === 'boolean' ? r.showFps : d.showFps,
  };
}
