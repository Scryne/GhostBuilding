// İstifin ölçüsü tek yerde: haritada, listede, arşivde ve sahnede aynı kural.
export const TILT = 58;
export const TURN = -42;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** İki yaprağın arası, yaprak kenarına oranla. Yalnız puana bağlıdır; 0 puan kapalı istiftir. */
export function leafGap(score: number, leaves: number): number {
  const s = Math.min(100, Math.max(0, score)) / 100;
  return (0.035 + s * 0.5) * (leaves > 2 ? 0.7 : 1);
}

/** Eğik istifin ekranda kapladığı kutu (piksel). */
export function stackBox(size: number, leaves: number, score: number): { width: number; height: number; gap: number } {
  const across = Math.cos(rad(TURN)) + Math.abs(Math.sin(rad(TURN)));
  const gap = size * leafGap(score, leaves);
  return {
    width: size * across,
    height: size * across * Math.cos(rad(TILT)) + Math.max(0, leaves - 1) * gap * Math.sin(rad(TILT)),
    gap,
  };
}
