export interface Vec2 { x: number; y: number }

/**
 * Convierte el desplazamiento del dedo respecto al centro del joystick en un vector normalizado
 * con zona muerta y curva de respuesta (más precisión cerca del centro).
 */
export function joystickVector(dx: number, dy: number, radius: number, deadZone = 0.12, exponent = 1.4): Vec2 {
  const len = Math.hypot(dx, dy);
  if (len === 0 || radius <= 0) return { x: 0, y: 0 };
  const n = Math.min(len / radius, 1);
  if (n < deadZone) return { x: 0, y: 0 };
  const scaled = Math.pow((n - deadZone) / (1 - deadZone), exponent);
  return { x: (dx / len) * scaled, y: (dy / len) * scaled };
}

/** Posición del pomo dentro del aro (no se sale del radio). */
export function knobOffset(dx: number, dy: number, radius: number): Vec2 {
  const len = Math.hypot(dx, dy);
  if (len <= radius) return { x: dx, y: dy };
  return { x: (dx / len) * radius, y: (dy / len) * radius };
}

/** Escala del pellizco: distancia actual / inicial. */
export function pinchScale(startDist: number, currentDist: number): number {
  return startDist > 0 ? currentDist / startDist : 1;
}
