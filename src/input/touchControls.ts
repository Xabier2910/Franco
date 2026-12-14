import { joystickVector, knobOffset, Vec2 } from './joystick';

export interface ButtonDef {
  id: string;
  label: string;
  /** 'tap' = un toque; 'hold' = mientras se mantiene */
  kind?: 'tap' | 'hold';
  size?: 'big' | 'normal';
}

/**
 * Controles táctiles: joystick en la mitad izquierda (aparece donde pones el dedo),
 * arrastrar para mirar en la derecha y botones contextuales grandes (≥ 64 px, mínimo Apple 44 px).
 * Con teclado/ratón también funciona (WASD + arrastrar), útil para probar en el ordenador.
 */
export class TouchControls {
  readonly el: HTMLDivElement;
  move: Vec2 = { x: 0, y: 0 };
  private lookAcc: Vec2 = { x: 0, y: 0 };
  private held = new Set<string>();
  private taps = new Set<string>();
  private joyId: number | null = null;
  private joyOrigin: Vec2 = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast: Vec2 = { x: 0, y: 0 };
  private keys = new Set<string>();
  private joyBase: HTMLDivElement;
  private joyKnob: HTMLDivElement;
  private btnBox: HTMLDivElement;
  readonly radius = 64;
  lookSensitivity = 0.005;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'touch-layer';
    this.el.innerHTML = `
      <div class="joy-zone"></div><div class="look-zone"></div>
      <div class="joy-base hidden"><div class="joy-knob"></div></div>
      <div class="btn-box"></div>`;
    parent.appendChild(this.el);
    this.joyBase = this.el.querySelector('.joy-base')!;
    this.joyKnob = this.el.querySelector('.joy-knob')!;
    this.btnBox = this.el.querySelector('.btn-box')!;
    const joyZone = this.el.querySelector<HTMLDivElement>('.joy-zone')!;
    const lookZone = this.el.querySelector<HTMLDivElement>('.look-zone')!;

    joyZone.addEventListener('pointerdown', (e) => {
      if (this.joyId !== null) return;
      this.joyId = e.pointerId;
      joyZone.setPointerCapture(e.pointerId);
      this.joyOrigin = { x: e.clientX, y: e.clientY };
      this.joyBase.style.left = `${e.clientX}px`;
      this.joyBase.style.top = `${e.clientY}px`;
      this.joyBase.classList.remove('hidden');
      this.updateJoy(e.clientX, e.clientY);
    });
    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joyId) this.updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyId) return;
      this.joyId = null;
      this.move = { x: 0, y: 0 };
      this.joyBase.classList.add('hidden');
    };
    joyZone.addEventListener('pointerup', endJoy);
    joyZone.addEventListener('pointercancel', endJoy);

    lookZone.addEventListener('pointerdown', (e) => {
      if (this.lookId !== null) return;
      this.lookId = e.pointerId;
      lookZone.setPointerCapture(e.pointerId);
      this.lookLast = { x: e.clientX, y: e.clientY };
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      this.lookAcc.x += e.clientX - this.lookLast.x;
      this.lookAcc.y += e.clientY - this.lookLast.y;
      this.lookLast = { x: e.clientX, y: e.clientY };
    });
    const endLook = (e: PointerEvent) => {
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);

    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
  }

  private onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (e.type === 'keydown') {
      if (!this.keys.has(k)) {
        if (k === ' ') this.taps.add('jump');
        if (k === 'shift') this.held.add('run');
        if (k === 'escape') this.taps.add('menu');
      }
      this.keys.add(k);
    } else {
      this.keys.delete(k);
      if (k === 'shift') this.held.delete('run');
    }
  };

  private updateJoy(x: number, y: number) {
    const dx = x - this.joyOrigin.x;
    const dy = y - this.joyOrigin.y;
    this.move = joystickVector(dx, dy, this.radius);
    const k = knobOffset(dx, dy, this.radius);
    this.joyKnob.style.transform = `translate(${k.x}px, ${k.y}px)`;
  }

  setButtons(defs: ButtonDef[]) {
    this.btnBox.innerHTML = '';
    this.held.clear();
    for (const d of defs) {
      const b = document.createElement('button');
      b.className = `tbtn ${d.size === 'big' ? 'big' : ''}`;
      b.dataset.id = d.id;
      b.textContent = d.label;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        b.classList.add('down');
        if (d.kind === 'hold') this.held.add(d.id);
        else this.taps.add(d.id);
      });
      const up = () => {
        b.classList.remove('down');
        if (d.kind === 'hold') this.held.delete(d.id);
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
      this.btnBox.appendChild(b);
    }
  }

  /** Vector de movimiento combinando joystick y teclado. y negativa = adelante. */
  getMove(): Vec2 {
    let x = this.move.x;
    let y = this.move.y;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }

  /** Radianes de giro acumulados desde la última llamada. */
  consumeLook(): Vec2 {
    const v = { x: this.lookAcc.x * this.lookSensitivity, y: this.lookAcc.y * this.lookSensitivity };
    this.lookAcc = { x: 0, y: 0 };
    return v;
  }

  isHeld(id: string) { return this.held.has(id); }

  consumeTap(id: string) {
    const had = this.taps.has(id);
    this.taps.delete(id);
    return had;
  }

  show(v: boolean) { this.el.classList.toggle('hidden', !v); }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKey);
    this.el.remove();
  }
}
