// Ölçülmüş yerler: 60 sıradan yer (taban) ve referans taramasının 27 yeri. Dosyayı
// scripts/yerler.py, docs/ altındaki kayıtlı ölçümlerden üretir.
import raw from "@/olcum/yerler.json";
import { ofThem } from "./ek";
import { formatScore } from "./format";
import { tileAt } from "./tile";
import type { AnomalyDetail } from "./types";

export type Signal = "diff" | "blur";

export interface BaselinePlace {
  name: string;
  diff: number;
  blur: number;
}

export interface Baseline {
  diff: { p90: number; p99: number; max: number };
  blur: { p90: number; p99: number; max: number };
  places: BaselinePlace[];
}

export interface ReferencePlace {
  id: string;
  name: string;
  short: string;
  kind: string;
  lat: number;
  lng: number;
  x: number;
  y: number;
  providers: string[];
  rawDiff: number;
  rawBlur: number;
  diff: number;
  blur: number;
  flagged: boolean;
  osm: number | null;
  ml: number | null;
  /** Renk tonu eşitlenince kalan piksel farkı (%); yalnız iki kaynaklı yerde. */
  tone: number | null;
}

export const REFERENCE_PLACES = raw.places as ReferencePlace[];
/** Çizginin altında kaldığı için kaydı açılmayan referans yerleri. */
export const QUIET_PLACES = REFERENCE_PLACES.filter((p) => !p.flagged).sort(
  (a, b) => placeScore(b) - placeScore(a) || b.rawDiff - a.rawDiff
);

const BASELINES = raw.baseline as Record<string, Baseline>;

/** Kaynak sayısına göre taban; iki ve üç kaynak dışında ölçülmüş taban yok. */
export const baselineFor = (providers: number): Baseline | null => BASELINES[providers] ?? null;

export function placeScore(p: Pick<ReferencePlace, "diff" | "blur">): number {
  return Math.max(p.diff, p.blur);
}
export const placeById = (id: string | null) => REFERENCE_PLACES.find((p) => p.id === id) ?? null;
export const placeTiles = (p: ReferencePlace) => p.providers.map((provider) => ({ provider, image_url: `/karo/${p.id}_${provider}.webp` }));

/** Referans yerinin kısa adı; başka kayıtta adın ilk parçası. */
export function shortName(name: string, lat: number, lng: number): string {
  const { x, y } = tileAt(lat, lng, 16);
  return REFERENCE_PLACES.find((p) => p.x === x && p.y === y)?.short ?? name.split(/[,(]/)[0].trim();
}

/** Verilen kayıtlardan biriyle aynı karoda olan referans yeri ikinci kez gösterilmez. */
export function quietPlacesExcept(records: readonly { lat: number; lng: number }[]): ReferencePlace[] {
  const taken = new Set(records.map((r) => tileAt(r.lat, r.lng, 16)).map((t) => `${t.x}/${t.y}`));
  return QUIET_PLACES.filter((p) => !taken.has(`${p.x}/${p.y}`));
}

/**
 * Kayıt, referans taramasındaki ölçümün kendisiyse o yerin motorla ölçülmüş ton değeri. Motor karoları
 * hizalayıp ölçtüğünde tarayıcı sayıyı yeniden kuramaz; buradaki değer o hizalamayla ölçüldü.
 */
export function measuredTone(lat: number, lng: number, recorded: number): number | null {
  const { x, y } = tileAt(lat, lng, 16);
  const p = REFERENCE_PLACES.find((q) => q.x === x && q.y === y);
  return p && Math.abs(p.rawDiff - recorded) < 0.05 ? p.tone : null;
}

/** "ölçülen 20 sıradan Fransız yerinin 19'u": çizgi (p99) örneklemle anlatılır. */
export function lineSample(providers: number, signal: Signal): string | null {
  const b = baselineFor(providers);
  if (!b) return null;
  const under = b.places.filter((p) => p[signal] <= b[signal].p99).length;
  const group = providers === 3 ? "sıradan Fransız yerinin" : "sıradan yerin";
  return `ölçülen ${b.places.length} ${group} ${under === b.places.length ? "hepsi" : ofThem(under)}`;
}

export interface Rank {
  total: number;
  below: number;
  /** Bu yerden daha yüksek ölçülen sıradan yerler. */
  above: BaselinePlace[];
}

export function rankAmong(providers: number, signal: Signal, value: number): Rank | null {
  const b = baselineFor(providers);
  if (!b) return null;
  return {
    total: b.places.length,
    below: b.places.filter((p) => p[signal] < value).length,
    above: b.places.filter((p) => p[signal] > value).sort((x, y) => y[signal] - x[signal]),
  };
}

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ve ${names.at(-1)}`);

/** Yerin sıradan yerler arasındaki konumu, örneklemi söyleyerek. */
export function rankSentence(providers: number, signal: Signal, value: number): string | null {
  const r = rankAmong(providers, signal, value);
  if (!r) return null;
  // Üç kaynaklı taban yalnız Fransa'da ölçüldü (IGN).
  const group = `Ölçülen ${r.total} ${providers === 3 ? "sıradan Fransız yerinin" : "sıradan yerin"}`;
  const more = signal === "diff" ? "daha farklı" : "daha bulanık";
  if (r.below === r.total) return `${group} hepsinden ${more}.`;
  if (r.above.length === 0) return `${group} en yüksekleriyle aynı düzeyde.`;
  if (r.below === 0) return `${group} hiçbirinden ${more} değil.`;
  const tail = r.above.length <= 2 ? ` ${list(r.above.map((p) => p.name))} ondan da ${more} çıktı.` : "";
  return `${group} ${ofThem(r.below, "den")} ${more}.${tail}`;
}

/** Kayıt, arayüzdeki tabanla mı ölçülmüş? Değilse kıyas gösterilmez (taban sonradan yenilenmiş olabilir). */
export function baselineMatches(detail: Pick<AnomalyDetail, "meta_data" | "images">): boolean {
  const b = baselineFor(detail.images.length);
  const s = detail.meta_data?.score_breakdown;
  if (!b || s?.raw_max_diff == null || s.raw_censorship == null) return false;
  const close = (x: number | null | undefined, y: number) => x != null && Math.abs(x - y) < 0.05;
  return close(s.raw_max_diff_p90, b.diff.p90) && close(s.raw_censorship_p90, b.blur.p90);
}

/** Referans yerinin tek cümlesi. */
export function quietSentence(p: ReferencePlace): string {
  const n = p.providers.length;
  if (placeScore(p) === 0) return "Kaynaklar arasındaki fark, sıradan yerlerde görülen aralıkta kaldı.";
  const signal: Signal = p.blur >= p.diff ? "blur" : "diff";
  const what = signal === "blur" ? "Kaynaklardan biri diğerlerinden bulanık" : "Kaynaklar olağandan farklı";
  const value = signal === "blur" ? p.rawBlur : p.rawDiff;
  const sample = baselineFor(n)?.places ?? [];
  const equal = sample.filter((q) => q[signal] >= value).length;
  const why =
    equal > 0
      ? `ölçülen ${sample.length} ${n === 3 ? "sıradan Fransız yerinin" : "sıradan yerin"} ${ofThem(equal, "de")} de en az bu kadarı görüldü`
      : "puan 50 çizgisini geçmedi";
  return `${what}, ama ${why}; kayıt açılmadı.`;
}

/** 0-1 arası konum; p90 ile p99 arası açılır ki çizgi okunabilsin. */
export function axisPosition(value: number, limits: { p90: number; p99: number }): number {
  const [A, B] = [0.62, 0.76];
  const { p90, p99 } = limits;
  if (value <= p90 || p99 <= p90) return value <= p90 ? (value / p90) * A : B + ((value - p99) / (100 - p99)) * (1 - B);
  if (value <= p99) return A + ((value - p90) / (p99 - p90)) * (B - A);
  return Math.min(1, B + ((value - p99) / (100 - p99)) * (1 - B));
}

export const percent = (v: number) => `%${formatScore(v)}`;
