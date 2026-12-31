// Hazır kabartma karolarının kapsamı (scripts/kabartma.py ile aynı). Dünya z0-4, Avrupa z5-6.
export const WORLD_MAX = 4;
const EUROPE_Z6 = { x0: 30, x1: 36, y0: 18, y1: 26 };

/** Karo depoda var mı? x, dünyanın çevresinde sarılmış olabilir. */
export function hasRelief(z: number, x: number, y: number): boolean {
  const n = 2 ** z;
  if (y < 0 || y >= n) return false;
  if (z <= WORLD_MAX) return true;
  if (z > 6) return false;
  const k = 2 ** (6 - z);
  return x >= EUROPE_Z6.x0 / k && x < EUROPE_Z6.x1 / k && y >= EUROPE_Z6.y0 / k && y < EUROPE_Z6.y1 / k;
}

/** Avrupa karolarının sınırı: batı, güney, doğu, kuzey. */
export const EUROPE_BOUNDS: [number, number, number, number] = [-11.25, 31.95, 22.5, 61.606];
