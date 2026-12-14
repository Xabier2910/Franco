/**
 * Estado serializable de la partida. Es lo único que se guarda.
 * Cada vez que cambie su forma: subir SAVE_VERSION y añadir una migración en migrations.ts.
 */
export const SAVE_VERSION = 2;

export interface PlayerState {
  name: string;
  position: [number, number, number];
  heading: number;
}

export interface Money {
  dirty: number;
  clean: number;
}

export interface GameState {
  player: PlayerState;
  money: Money;
  /** Minutos desde el inicio del día 1 a las 7:00. */
  clock: { day: number; minutes: number };
  wanted: number;
  suspicion: number;
  debtToBeto: number;
  xp: number;
  flags: Record<string, boolean>;
  playTimeSec: number;
}

export function newGameState(name = 'Francotirador'): GameState {
  return {
    player: { name, position: [0, 0, 0], heading: 0 },
    money: { dirty: 0, clean: 150 },
    clock: { day: 1, minutes: 0 },
    wanted: 0,
    suspicion: 0,
    debtToBeto: 50000,
    xp: 0,
    flags: {},
    playTimeSec: 0,
  };
}
