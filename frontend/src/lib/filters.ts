// Süzgeçlerin adres çubuğundaki karşılığı: Keşfet sayfası paylaşılabilir ve geri tuşu çalışır.
import { CATEGORY_ORDER, STATUS_ORDER } from "./domain";
import { AnomalyCategory, AnomalyStatus } from "./types";
import type { AnomalyListParams } from "./api";

export type Sort = "confidence" | "newest";

export interface Filters {
  categories: AnomalyCategory[];
  statuses: AnomalyStatus[];
  minScore: number;
  sort: Sort;
  page: number;
}

/** Reddedilen bulgular varsayılan olarak gizlidir. */
export const DEFAULT_FILTERS: Filters = {
  categories: CATEGORY_ORDER,
  statuses: [AnomalyStatus.PENDING, AnomalyStatus.UNDER_REVIEW, AnomalyStatus.VERIFIED],
  minScore: 0,
  sort: "confidence",
  page: 1,
};

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v) => b.includes(v));

function pick<T extends string>(raw: string | null, all: readonly T[], fallback: readonly T[]): T[] {
  if (raw === null) return [...fallback];
  const wanted = raw.toUpperCase().split(",");
  return all.filter((v) => wanted.includes(v));
}

const int = (raw: string | null, fallback: number, min: number, max: number) => {
  const n = Number(raw);
  return raw === null || !Number.isInteger(n) ? fallback : Math.min(max, Math.max(min, n));
};

export function parseFilters(search: string): Filters {
  const q = new URLSearchParams(search);
  return {
    categories: pick(q.get("kategori"), CATEGORY_ORDER, DEFAULT_FILTERS.categories),
    statuses: pick(q.get("durum"), STATUS_ORDER, DEFAULT_FILTERS.statuses),
    minScore: int(q.get("puan"), 0, 0, 100),
    sort: q.get("sira") === "yeni" ? "newest" : "confidence",
    page: int(q.get("sayfa"), 1, 1, 10_000),
  };
}

/** Yalnız varsayılandan farklı olanlar yazılır: temiz adres temiz sayfadır. */
export function filtersToSearch(f: Filters): string {
  const q = new URLSearchParams();
  if (!same(f.categories, DEFAULT_FILTERS.categories)) q.set("kategori", f.categories.join(",").toLowerCase());
  if (!same(f.statuses, DEFAULT_FILTERS.statuses)) q.set("durum", f.statuses.join(",").toLowerCase());
  if (f.minScore > 0) q.set("puan", String(f.minScore));
  if (f.sort === "newest") q.set("sira", "yeni");
  if (f.page > 1) q.set("sayfa", String(f.page));
  const text = q.toString().replace(/%2C/g, ",");
  return text ? `?${text}` : "";
}

/** Harita adresi: süzgeç, altlık ve referans yerleri; konum ve seçim gibi diğer parametreler korunur. */
export function withMapFilters(search: string, f: Pick<Filters, "categories" | "minScore">): string {
  const q = new URLSearchParams(search);
  q.delete("kategori");
  q.delete("puan");
  for (const [k, v] of new URLSearchParams(filtersToSearch({ ...DEFAULT_FILTERS, ...f }))) q.set(k, v);
  const text = q.toString().replace(/%2C/g, ",");
  return text ? `?${text}` : "";
}

/** Adresteki tek parametreyi değiştirir; null siler. */
export function withParam(search: string, key: string, value: string | null): string {
  const q = new URLSearchParams(search);
  if (value === null) q.delete(key);
  else q.set(key, value);
  const text = q.toString().replace(/%2C/g, ",");
  return text ? `?${text}` : "";
}

export function countActive(f: Filters): number {
  return (
    Number(!same(f.categories, DEFAULT_FILTERS.categories)) +
    Number(!same(f.statuses, DEFAULT_FILTERS.statuses)) +
    Number(f.minScore > 0)
  );
}

/** API isteği; hiç kategori ya da durum seçilmediyse null (sonuç bellidir: boş). */
export function filtersToParams(f: Filters, limit: number): AnomalyListParams | null {
  if (f.categories.length === 0 || f.statuses.length === 0) return null;
  return {
    page: f.page,
    limit,
    sort: f.sort,
    min_confidence: f.minScore,
    ...(f.categories.length < CATEGORY_ORDER.length && { category: f.categories.join(",") }),
    ...(f.statuses.length < STATUS_ORDER.length && { status: f.statuses.join(",") }),
  };
}

export const toggle = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
