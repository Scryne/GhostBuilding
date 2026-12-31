// Ürünün sözlüğü: kategoriler, durumlar, oylar, kaynaklar ve puanın okunuşu.
import { AnomalyCategory, AnomalyStatus, VerificationVote, type AnomalyDetail } from "./types";

// Hex değerleri DESIGN.md ile aynıdır. MapLibre ve OG görseli Tailwind sınıfı okuyamaz.
export const INK = "#12171A";
export const MARK = "#B0105F";

export interface CategoryMeta {
  label: string;
  /** Ne anlama geldiği, tek cümle. */
  meaning: string;
  hex: string;
}

export const CATEGORIES: Record<AnomalyCategory, CategoryMeta> = {
  [AnomalyCategory.CENSORED_AREA]: {
    label: "Sansürlü alan",
    meaning: "Bir kaynak burayı diğerlerinden belirgin biçimde bulanık gösteriyor.",
    hex: "#8A5200",
  },
  [AnomalyCategory.IMAGE_DISCREPANCY]: {
    label: "Görüntü farkı",
    meaning: "Kaynaklar aynı yeri sıradan yerlerde görülmeyecek kadar farklı gösteriyor.",
    hex: "#1D5CB8",
  },
  [AnomalyCategory.GHOST_BUILDING]: {
    label: "Hayalet yapı",
    meaning: "Haritada kayıtlı bina görüntüde bulunamıyor.",
    hex: "#0B7063",
  },
  [AnomalyCategory.HIDDEN_STRUCTURE]: {
    label: "Gizli yapı",
    meaning: "Görüntüde bulunan bina haritada kayıtlı değil.",
    hex: "#6640B0",
  },
};

export const CATEGORY_ORDER: AnomalyCategory[] = [
  AnomalyCategory.CENSORED_AREA,
  AnomalyCategory.IMAGE_DISCREPANCY,
  AnomalyCategory.GHOST_BUILDING,
  AnomalyCategory.HIDDEN_STRUCTURE,
];

/** Yalnız bina dedektörünün ürettiği kategoriler; ağırlık tanımsız kurulumda hiç dolmaz. */
export const DETECTOR_CATEGORIES: ReadonlySet<AnomalyCategory> = new Set([
  AnomalyCategory.GHOST_BUILDING,
  AnomalyCategory.HIDDEN_STRUCTURE,
]);

export const DETECTOR_OFF_HINT =
  "Hayalet ve gizli yapı bina dedektörüyle bulunur. Bu kurulumda dedektör kapalı: hava görüntüsü için eğitilmiş ağırlık tanımlı değil.";

export const STATUS_LABELS: Record<AnomalyStatus, string> = {
  [AnomalyStatus.PENDING]: "İnceleme bekliyor",
  [AnomalyStatus.UNDER_REVIEW]: "İnceleniyor",
  [AnomalyStatus.VERIFIED]: "Doğrulandı",
  [AnomalyStatus.REJECTED]: "Reddedildi",
};

export const STATUS_ORDER: AnomalyStatus[] = [
  AnomalyStatus.PENDING,
  AnomalyStatus.UNDER_REVIEW,
  AnomalyStatus.VERIFIED,
  AnomalyStatus.REJECTED,
];

export const VOTES: Record<VerificationVote, { action: string; label: string; meaning: string }> = {
  [VerificationVote.CONFIRM]: { action: "Onayla", label: "Onay", meaning: "Fark gerçek" },
  [VerificationVote.DENY]: { action: "Reddet", label: "Ret", meaning: "Sıradan bir fark" },
  [VerificationVote.UNCERTAIN]: { action: "Emin değilim", label: "Kararsız", meaning: "Karolar yetmiyor" },
};

export const VOTE_ORDER: VerificationVote[] = [
  VerificationVote.CONFIRM,
  VerificationVote.DENY,
  VerificationVote.UNCERTAIN,
];

// ── Kaynaklar ─────────────────────────────────────────────────────────────

export interface ProviderMeta {
  label: string;
  short: string;
  /** "Esri'den daha bulanık" cümlesi için ayrılma hali. */
  ablative: string;
  /** Kullanım koşulu gereği görüntünün yanında gösterilen atıf. */
  attribution: string;
}

export const PROVIDER_ORDER = ["esri", "maptiler", "ign", "osm", "esri_wayback"];

export const PROVIDERS: Record<string, ProviderMeta> = {
  esri: {
    label: "Esri World Imagery",
    short: "Esri",
    ablative: "Esri'den",
    attribution: "Esri, Maxar, Earthstar Geographics, and the GIS User Community",
  },
  maptiler: {
    label: "MapTiler Satellite",
    short: "MapTiler",
    ablative: "MapTiler'dan",
    attribution: "© MapTiler © OpenStreetMap contributors",
  },
  ign: {
    label: "IGN Ortofoto",
    short: "IGN",
    ablative: "IGN'den",
    attribution: "© IGN – Géoplateforme (Licence Ouverte Etalab 2.0)",
  },
  osm: {
    label: "OpenStreetMap",
    short: "OSM",
    ablative: "OSM'den",
    attribution: "© OpenStreetMap contributors",
  },
  esri_wayback: {
    label: "Esri Wayback",
    short: "Wayback",
    ablative: "Wayback'ten",
    attribution: "Esri World Imagery Wayback",
  },
};

export function providerMeta(key: string | null | undefined): ProviderMeta {
  const known = PROVIDERS[(key ?? "").toLowerCase()];
  if (known) return known;
  const label = key || "Bilinmeyen kaynak";
  return { label, short: label, ablative: `${label} kaynağından`, attribution: "" };
}

/** Kaynakları sabit sırada dizer; tanınmayan kaynak sona gider. */
export function byProvider<T extends { provider: string }>(items: readonly T[]): T[] {
  const rank = (p: string) => {
    const i = PROVIDER_ORDER.indexOf(p.toLowerCase());
    return i === -1 ? PROVIDER_ORDER.length : i;
  };
  return [...items].sort((a, b) => rank(a.provider) - rank(b.provider));
}

// ── Bulgunun okunuşu ──────────────────────────────────────────────────────

/** Bulguyu doğuran iki kaynak: sansürde bulanık ↔ keskin, farkta en farklı çift. */
export function focusPair(
  detail: Pick<AnomalyDetail, "category" | "meta_data" | "images">
): [string, string] | null {
  const meta = detail.meta_data ?? {};
  const available = new Set(detail.images.map((i) => i.provider.toLowerCase()));
  const pair: (string | undefined)[] =
    detail.category === AnomalyCategory.CENSORED_AREA && meta.most_blurred_provider && meta.sharpest_provider
      ? [meta.most_blurred_provider, meta.sharpest_provider]
      : (meta.max_diff_pair ?? []);
  const [a, b] = pair.map((p) => p?.toLowerCase());
  return a && b && a !== b && available.has(a) && available.has(b) ? [a, b] : null;
}

/** Veriden kurulan başlık cümlesi. */
export function findingSentence(detail: Pick<AnomalyDetail, "category" | "meta_data" | "images">): string {
  const pair = focusPair(detail);
  if (pair) {
    const [a, b] = pair.map(providerMeta);
    if (detail.category === AnomalyCategory.CENSORED_AREA)
      return `${a.short} burayı ${b.ablative} daha bulanık gösteriyor.`;
    if (detail.category === AnomalyCategory.IMAGE_DISCREPANCY)
      return `${a.short} ile ${b.short} aynı yeri farklı gösteriyor.`;
  }
  return CATEGORIES[detail.category]?.meaning ?? "Kaynaklar arasında sıra dışı bir fark var.";
}

export const METHOD_LABELS: Record<string, string> = {
  pixel_diff: "Piksel farkı",
  ssim: "Yapısal benzerlik (SSIM)",
  histogram_comparison: "Histogram karşılaştırması",
  blur_detection: "Bulanıklık (Laplacian)",
  fft_analysis: "Frekans analizi (FFT)",
  regional_blur_map: "Bölgesel bulanıklık haritası",
  geospatial_cross_reference: "OSM ↔ görüntü eşleştirme",
  yolo_v8: "Bina dedektörü",
};

/**
 * Tarihsel değişimin adı. Eski kayıtlar "Yeni yapı" gibi ölçülmemiş etiketler taşıyor;
 * bu yüzden kayıttaki metin değil, değişim türü yazılır.
 */
const CHANGE_LABELS: Record<string, string> = {
  STRUCTURE_APPEARED: "Yüzey belirgin biçimde açıldı",
  STRUCTURE_DISAPPEARED: "Yüzey belirgin biçimde koyulaştı",
  BLUR_APPLIED: "Görüntü bulanıklaştı",
  BLUR_REMOVED: "Bulanıklık kalktı",
  RESOLUTION_CHANGED: "Çözünürlük değişti",
  SIGNIFICANT_CHANGE: "Belirgin değişim",
  MINOR_CHANGE: "Küçük değişim",
};

export function changeLabel(change: { change_type: string; label: string }): string {
  return CHANGE_LABELS[change.change_type] ?? change.label;
}
