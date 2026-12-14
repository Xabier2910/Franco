import { checksumOf } from './checksum';
import { GameState, SAVE_VERSION } from './gameState';
import { migrate } from './migrations';
import type { KVStore } from './storage';

export const SLOT_COUNT = 3;
export const SAVE_FORMAT = 'francotirador-galdakao-save';

export interface SaveEnvelope {
  format: typeof SAVE_FORMAT;
  version: number;
  savedAt: string;
  slot: number;
  summary: SlotSummary;
  checksum: string;
  data: GameState;
}

export interface SlotSummary {
  name: string;
  day: number;
  clean: number;
  dirty: number;
  playTimeSec: number;
}

export type LoadResult =
  | { ok: true; state: GameState; source: 'main' | 'backup'; migratedFrom?: number }
  | { ok: false; reason: 'empty' | 'corrupt' | 'incompatible'; message: string };

const mainKey = (slot: number) => `save:${slot}`;
const backupKey = (slot: number) => `save:${slot}:backup`;

function summarize(s: GameState): SlotSummary {
  return {
    name: s.player.name,
    day: s.clock.day,
    clean: s.money.clean,
    dirty: s.money.dirty,
    playTimeSec: Math.floor(s.playTimeSec),
  };
}

export function makeEnvelope(state: GameState, slot: number, now = new Date()): SaveEnvelope {
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    savedAt: now.toISOString(),
    slot,
    summary: summarize(state),
    checksum: checksumOf(state),
    data: state,
  };
}

/** Valida un sobre (de disco o importado) y lo migra a la versión actual. */
export function openEnvelope(raw: string): LoadResult {
  let env: any;
  try {
    env = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'corrupt', message: 'El archivo no es JSON válido.' };
  }
  if (!env || env.format !== SAVE_FORMAT || typeof env.version !== 'number' || !env.data) {
    return { ok: false, reason: 'corrupt', message: 'No es una partida de Francotirador: Galdakao.' };
  }
  if (checksumOf(env.data) !== env.checksum) {
    return { ok: false, reason: 'corrupt', message: 'La partida está dañada (checksum incorrecto).' };
  }
  try {
    const state = migrate(env.data, env.version) as GameState;
    return env.version === SAVE_VERSION
      ? { ok: true, state, source: 'main' }
      : { ok: true, state, source: 'main', migratedFrom: env.version };
  } catch (e) {
    return { ok: false, reason: 'incompatible', message: (e as Error).message };
  }
}

export class SaveManager {
  constructor(private store: KVStore) {}

  private check(slot: number) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) throw new RangeError(`Ranura inválida: ${slot}`);
  }

  /** Guarda; la versión anterior de la ranura pasa a ser la copia de seguridad. */
  async save(slot: number, state: GameState, now = new Date()): Promise<SaveEnvelope> {
    this.check(slot);
    const prev = await this.store.get(mainKey(slot));
    if (prev && openEnvelope(prev).ok) await this.store.set(backupKey(slot), prev);
    const env = makeEnvelope(state, slot, now);
    await this.store.set(mainKey(slot), JSON.stringify(env));
    await this.store.set('lastSlot', String(slot));
    return env;
  }

  async load(slot: number): Promise<LoadResult> {
    this.check(slot);
    const main = await this.store.get(mainKey(slot));
    const backup = await this.store.get(backupKey(slot));
    if (!main && !backup) return { ok: false, reason: 'empty', message: 'Ranura vacía.' };
    if (main) {
      const r = openEnvelope(main);
      if (r.ok) return r;
      if (!backup) return r;
    }
    const b = openEnvelope(backup!);
    return b.ok ? { ...b, source: 'backup' } : b;
  }

  async list(): Promise<Array<{ slot: number; savedAt: string; summary: SlotSummary } | null>> {
    const out = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const raw = (await this.store.get(mainKey(i))) ?? (await this.store.get(backupKey(i)));
      if (!raw) { out.push(null); continue; }
      try {
        const env = JSON.parse(raw) as SaveEnvelope;
        out.push({ slot: i, savedAt: env.savedAt, summary: env.summary });
      } catch {
        out.push(null);
      }
    }
    return out;
  }

  async lastSlot(): Promise<number | null> {
    const v = await this.store.get('lastSlot');
    return v === null ? null : Number(v);
  }

  async remove(slot: number) {
    this.check(slot);
    await this.store.del(mainKey(slot));
    await this.store.del(backupKey(slot));
  }

  /** Texto JSON listo para descargar/compartir. */
  async exportSlot(slot: number): Promise<string | null> {
    this.check(slot);
    return this.store.get(mainKey(slot));
  }

  /** Importa una partida exportada en una ranura (la valida y migra antes). */
  async importToSlot(slot: number, raw: string): Promise<LoadResult> {
    const r = openEnvelope(raw);
    if (r.ok) await this.save(slot, r.state);
    return r;
  }
}
