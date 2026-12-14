/**
 * Limita los fps: decide en cada rAF si toca dibujar. En menús se usa un límite bajo para ahorrar batería.
 * Usa un acumulador para no derivar (60 Hz de pantalla con objetivo 30 → dibuja 1 de cada 2).
 */
export class FrameLimiter {
  private last = -Infinity;
  constructor(public maxFps: number) {}
  shouldRender(nowMs: number): boolean {
    if (this.maxFps <= 0) return false;
    const interval = 1000 / this.maxFps;
    const elapsed = nowMs - this.last;
    // margen de 1 ms porque rAF no es exacto
    if (elapsed < interval - 1) return false;
    this.last = elapsed > interval * 3 ? nowMs : this.last + interval * Math.floor((elapsed + 1) / interval);
    return true;
  }
  reset() { this.last = -Infinity; }
}
