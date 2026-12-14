/** Día de juego estilo Schedule I: de 7:00 a 4:00 (21 h = 1260 min). */
export const DAY_START_HOUR = 7;
export const DAY_LENGTH_MIN = 21 * 60;

export function clockLabel(minutes: number): string {
  const total = (DAY_START_HOUR * 60 + Math.floor(minutes)) % (24 * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 1 minuto de juego por segundo real × velocidad del tiempo. Devuelve true si se llega a las 4:00. */
export function advanceClock(clock: { day: number; minutes: number }, dtSec: number, speed = 1): boolean {
  clock.minutes += dtSec * speed;
  return clock.minutes >= DAY_LENGTH_MIN;
}
