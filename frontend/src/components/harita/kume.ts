/** Haritadaki istiflerin üst üste binmemesi için ekran uzayında kümeleme. */
export interface Pin {
  key: string;
  x: number;
  y: number;
  /** Ekranda kaplayacağı kutu; nokta kutunun alt ortasıdır. */
  width: number;
  height: number;
  score: number;
}

export interface Cluster<T extends Pin> {
  lead: T;
  rest: T[];
}

/**
 * En yüksek puanlıdan başlanır; kutusu yerleşmiş bir istife değen, ona katılır. Seçili olan her
 * zaman kendi kümesinin başıdır. Sonuç yalnız girdiye bağlıdır, sıra değişse de aynı çıkar.
 */
export function clusterPins<T extends Pin>(pins: readonly T[], selectedKey: string | null = null): Cluster<T>[] {
  const order = [...pins].sort(
    (a, b) => Number(b.key === selectedKey) - Number(a.key === selectedKey) || b.score - a.score || a.key.localeCompare(b.key)
  );
  const placed: Cluster<T>[] = [];
  for (const p of order) {
    let nearest: Cluster<T> | null = null;
    let best = Infinity;
    for (const c of placed) {
      const touches =
        Math.abs(c.lead.x - p.x) < (c.lead.width + p.width) / 2 && p.y - p.height < c.lead.y && c.lead.y - c.lead.height < p.y;
      const distance = Math.hypot(c.lead.x - p.x, c.lead.y - p.y);
      if (touches && distance < best) [nearest, best] = [c, distance];
    }
    if (nearest) nearest.rest.push(p);
    else placed.push({ lead: p, rest: [] });
  }
  return placed;
}
