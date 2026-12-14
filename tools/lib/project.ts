/**
 * Proyección local: plano tangente centrado en el origen del juego (Elexalde, junto al Ayuntamiento).
 * Para ~6 km de municipio el error frente a UTM es < 0,1 %. Ejes del juego: +x = este, -z = norte.
 */
export const ORIGIN = { lat: 43.2311033, lon: -2.8399794 }; // Galdakaoko udala / Gurutze plaza
const R = 6378137;

export function makeProjector(origin = ORIGIN) {
  const k = Math.PI / 180;
  const cos0 = Math.cos(origin.lat * k);
  return {
    toLocal(lat: number, lon: number): [number, number] {
      const x = (lon - origin.lon) * k * R * cos0;
      const z = -(lat - origin.lat) * k * R;
      return [round2(x), round2(z)];
    },
    toLatLon(x: number, z: number): [number, number] {
      return [origin.lat - z / (k * R), origin.lon + x / (k * R * cos0)];
    },
  };
}

export const round2 = (v: number) => Math.round(v * 100) / 100;
