/**
 * Ajustes de Safari en iPad: sin zoom (pellizco, doble toque), sin rebote/scroll de la página,
 * sin menú contextual ni selección, y aviso si el iPad está en vertical.
 */
export function lockDownSafari(root: HTMLElement = document.body) {
  const prevent = (e: Event) => e.preventDefault();
  // Gestos de zoom propietarios de Safari
  document.addEventListener('gesturestart', prevent, { passive: false } as AddEventListenerOptions);
  document.addEventListener('gesturechange', prevent, { passive: false } as AddEventListenerOptions);
  document.addEventListener('gestureend', prevent, { passive: false } as AddEventListenerOptions);
  // Rebote: solo se permite el scroll dentro de elementos .scroll
  document.addEventListener(
    'touchmove',
    (e) => {
      const t = e.target as HTMLElement | null;
      if (t && t.closest('.scroll')) return;
      e.preventDefault();
    },
    { passive: false },
  );
  // Doble toque = zoom
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = performance.now();
      if (now - lastTouchEnd < 300 && !(e.target as HTMLElement)?.closest('input,select,textarea')) e.preventDefault();
      lastTouchEnd = now;
    },
    { passive: false },
  );
  document.addEventListener('dblclick', prevent, { passive: false });
  document.addEventListener('contextmenu', prevent);
  root.style.webkitUserSelect = 'none';
  root.style.userSelect = 'none';

  // Intento de bloquear la orientación (Safari no lo permite fuera de pantalla completa: hay aviso CSS)
  const so = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  so?.lock?.('landscape').catch(() => {});
}

export function isTouchDevice() {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

/** iPadOS 13+ se identifica como Mac: se distingue por la pantalla táctil. */
export function isIPad() {
  return /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** Vibración (en Safari de iPad no existe: no hace nada, sin errores). */
export function vibrate(ms: number | number[], enabled = true) {
  if (enabled && 'vibrate' in navigator) {
    try { navigator.vibrate(ms); } catch { /* sin soporte */ }
  }
}

/** Ejecuta `fn` una sola vez en el primer toque/clic (necesario para desbloquear el audio en Safari). */
export function onFirstInteraction(fn: () => void) {
  const events = ['pointerdown', 'touchend', 'keydown'];
  const handler = () => {
    events.forEach((e) => window.removeEventListener(e, handler, true));
    fn();
  };
  events.forEach((e) => window.addEventListener(e, handler, true));
}
