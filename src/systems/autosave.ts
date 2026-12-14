/** Decide cuándo autoguardar: cada `intervalSec` de juego, o forzado (dormir, cambiar de zona, salir). */
export class AutosaveTimer {
  private acc = 0;
  constructor(public intervalSec = 60) {}
  tick(dt: number): boolean {
    this.acc += dt;
    if (this.acc >= this.intervalSec) {
      this.acc = 0;
      return true;
    }
    return false;
  }
  reset() { this.acc = 0; }
}
