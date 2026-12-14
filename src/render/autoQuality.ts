import { QUALITY_LEVELS } from './qualityLevels';

/**
 * Calidad automática con histéresis: baja rápido si va lento, sube despacio si va sobrado.
 * Trabaja con la media móvil del tiempo de frame (ms), no con frames sueltos.
 */
export class AutoQuality {
  level: number;
  private avg: number;
  private sinceChange = 0;

  constructor(
    public targetFps = 60,
    startLevel = 2,
    private opts = { downAfterSec: 1.5, upAfterSec: 6, smoothing: 0.08 },
  ) {
    this.level = startLevel;
    this.avg = 1000 / targetFps;
  }

  get averageMs() { return this.avg; }
  get fps() { return 1000 / this.avg; }

  /** Devuelve true si ha cambiado el nivel. `frameMs` = tiempo real entre frames. */
  sample(frameMs: number, dtSec: number): boolean {
    const clamped = Math.min(frameMs, 250);
    this.avg += (clamped - this.avg) * this.opts.smoothing;
    this.sinceChange += dtSec;
    const budget = 1000 / this.targetFps;
    if (this.avg > budget * 1.2 && this.sinceChange > this.opts.downAfterSec && this.level > 0) {
      this.level--;
      this.sinceChange = 0;
      return true;
    }
    if (this.avg < budget * 0.75 && this.sinceChange > this.opts.upAfterSec && this.level < QUALITY_LEVELS.length - 1) {
      this.level++;
      this.sinceChange = 0;
      return true;
    }
    return false;
  }
}
