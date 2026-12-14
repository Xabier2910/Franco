import { describe, expect, it } from 'vitest';
import { joystickVector, knobOffset, pinchScale } from '../src/input/joystick';
import { AutoQuality } from '../src/render/autoQuality';
import { FrameLimiter } from '../src/systems/frameLimiter';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/systems/settings';

describe('joystick', () => {
  it('zona muerta', () => {
    expect(joystickVector(3, 3, 60)).toEqual({ x: 0, y: 0 });
  });
  it('al tope da longitud 1 y respeta la dirección', () => {
    const v = joystickVector(200, 0, 60);
    expect(v.x).toBeCloseTo(1);
    expect(v.y).toBeCloseTo(0);
    const d = joystickVector(-100, -100, 60);
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1);
    expect(d.x).toBeLessThan(0);
  });
  it('es monótono', () => {
    const a = Math.hypot(...Object.values(joystickVector(20, 0, 60)) as [number, number]);
    const b = Math.hypot(...Object.values(joystickVector(40, 0, 60)) as [number, number]);
    expect(b).toBeGreaterThan(a);
  });
  it('el pomo no se sale del aro', () => {
    const k = knobOffset(300, 400, 50);
    expect(Math.hypot(k.x, k.y)).toBeCloseTo(50);
  });
  it('pellizco', () => {
    expect(pinchScale(100, 150)).toBe(1.5);
    expect(pinchScale(0, 150)).toBe(1);
  });
});

describe('calidad automática', () => {
  it('baja si el iPad no llega', () => {
    const q = new AutoQuality(60, 3);
    for (let i = 0; i < 200; i++) q.sample(33, 0.033);
    expect(q.level).toBeLessThan(3);
  });
  it('sube si va sobrada, pero despacio', () => {
    const q = new AutoQuality(60, 1);
    for (let i = 0; i < 60; i++) q.sample(8, 0.016); // ~1 s
    expect(q.level).toBe(1);
    for (let i = 0; i < 600; i++) q.sample(8, 0.016);
    expect(q.level).toBeGreaterThan(1);
  });
  it('estable a 60 fps', () => {
    const q = new AutoQuality(60, 2);
    for (let i = 0; i < 1000; i++) q.sample(16.6, 0.0166);
    expect(q.level).toBe(2);
  });
});

describe('limitador de fps', () => {
  it('a 30 fps con pantalla de 60 dibuja la mitad', () => {
    const f = new FrameLimiter(30);
    let n = 0;
    for (let i = 0; i < 120; i++) if (f.shouldRender(i * 16.667)) n++;
    expect(n).toBeGreaterThanOrEqual(59);
    expect(n).toBeLessThanOrEqual(61);
  });
  it('en menús (12 fps) dibuja muy poco', () => {
    const f = new FrameLimiter(12);
    let n = 0;
    for (let i = 0; i < 120; i++) if (f.shouldRender(i * 16.667)) n++;
    expect(n).toBeLessThanOrEqual(25);
  });
});

describe('ajustes', () => {
  it('sanea basura', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    const s = sanitizeSettings({ volumeMaster: 7, quality: 'ultra-mega', timeSpeed: 'x', vibration: false });
    expect(s.volumeMaster).toBe(1);
    expect(s.quality).toBe('auto');
    expect(s.timeSpeed).toBe(1);
    expect(s.vibration).toBe(false);
  });
});
