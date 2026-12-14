import { SAVE_VERSION } from './gameState';

/** Cada migración convierte datos de la versión `from` a `from + 1`. */
type Migration = (data: any) => any;

export const MIGRATIONS: Record<number, Migration> = {
  // v1 guardaba un único saldo `cash` (todo limpio) y no tenía deuda con Beto.
  1: (d) => {
    const { cash = 0, ...rest } = d;
    return { ...rest, money: { dirty: 0, clean: cash }, debtToBeto: rest.debtToBeto ?? 50000 };
  },
};

export class MigrationError extends Error {}

export function migrate(data: unknown, fromVersion: number, toVersion = SAVE_VERSION): any {
  if (fromVersion > toVersion) {
    throw new MigrationError(`La partida es de una versión más nueva (${fromVersion}) que el juego (${toVersion}).`);
  }
  let d: any = structuredClone(data);
  for (let v = fromVersion; v < toVersion; v++) {
    const m = MIGRATIONS[v];
    if (!m) throw new MigrationError(`Falta la migración v${v} → v${v + 1}.`);
    d = m(d);
  }
  return d;
}
