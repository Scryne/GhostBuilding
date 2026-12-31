/** Web Mercator karo hesabı: haritada hangi alanın taranacağını göstermek için. */
const MAX_LAT = 85.05112878;

export function tileAt(lat: number, lng: number, z: number): { x: number; y: number; z: number } {
  const n = 2 ** z;
  const phi = (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 180;
  const wrapped = ((((lng + 180) % 360) + 360) % 360) / 360;
  return {
    x: Math.min(n - 1, Math.floor(wrapped * n)),
    y: Math.min(n - 1, Math.max(0, Math.floor(((1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2) * n))),
    z,
  };
}

/** Karonun köşeleri, GeoJSON halkası olarak (batı-kuzeyden saat yönünde, kapalı). */
export function tileRing({ x, y, z }: { x: number; y: number; z: number }): [number, number][] {
  const n = 2 ** z;
  const lng = (i: number) => (i / n) * 360 - 180;
  const lat = (i: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * i) / n))) * 180) / Math.PI;
  const [w, e, north, south] = [lng(x), lng(x + 1), lat(y), lat(y + 1)];
  return [
    [w, north],
    [e, north],
    [e, south],
    [w, south],
    [w, north],
  ];
}
