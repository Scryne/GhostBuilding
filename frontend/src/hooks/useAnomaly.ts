"use client";

import useSWR, { type SWRConfiguration } from "swr";
import { CATEGORY_ORDER } from "@/lib/domain";
import type { Filters } from "@/lib/filters";
import { anomalyApi, getApiStatus, type AnomalyListParams } from "@/lib/api";
import type {
  AnomalyDetail,
  AnomalyListItem,
  MapBounds,
  PaginatedResponse,
  ScanStatusResponse,
  StatsResponse,
} from "@/lib/types";

const DEFAULTS: SWRConfiguration = {
  revalidateOnFocus: false,
  revalidateOnReconnect: true,
  dedupingInterval: 5_000,
  // 4xx yanıt yeniden denenerek düzelmez; ağ ve sunucu hatası en çok üç kez denenir.
  onErrorRetry: (error, _key, _config, revalidate, { retryCount }) => {
    const status = getApiStatus(error);
    if ((status !== null && status < 500) || retryCount > 3) return;
    setTimeout(() => void revalidate({ retryCount }), 2_000 * 2 ** retryCount);
  },
};

export function useAnomalyList(params: AnomalyListParams | null, config?: SWRConfiguration) {
  return useSWR<PaginatedResponse<AnomalyListItem>>(
    params ? ["anomalies", JSON.stringify(params)] : null,
    () => anomalyApi.list(params ?? undefined),
    { ...DEFAULTS, keepPreviousData: true, refreshInterval: 30_000, ...config }
  );
}

export function useAnomalyDetail(id: string | null | undefined, config?: SWRConfiguration) {
  // keepPreviousData yok: başka bulguya geçerken önceki bulgunun karoları gösterilmez.
  return useSWR<AnomalyDetail>(id ? `anomaly-detail-${id}` : null, () => anomalyApi.getById(id!), {
    ...DEFAULTS,
    ...config,
  });
}

export function useAnomalyStats(config?: SWRConfiguration) {
  return useSWR<StatsResponse>("anomaly-stats", () => anomalyApi.getStats(), {
    ...DEFAULTS,
    keepPreviousData: true,
    refreshInterval: 60_000,
    ...config,
  });
}

/** Tarama bitene kadar iki saniyede bir sorar; bittiğinde, düştüğünde ya da kayıt yoksa durur. */
export function useScanStatus(taskId: string | null) {
  return useSWR<ScanStatusResponse>(taskId ? `scan-status-${taskId}` : null, () => anomalyApi.getScanStatus(taskId!), {
    ...DEFAULTS,
    dedupingInterval: 500,
    refreshInterval: (latest) => (latest?.status === "complete" || latest?.status === "failed" ? 0 : 2_000),
  });
}

/** Görünen kutuyu API'nin beklediği metne çevirir; tüm dünya görünüyorsa kutu gönderilmez. */
export function boundsToBbox(bounds: MapBounds): string | undefined {
  if (bounds.east - bounds.west >= 360) return undefined;
  const wrap = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;
  const lat = (v: number) => Math.max(-90, Math.min(90, v));
  return [wrap(bounds.west), lat(bounds.south), wrap(bounds.east), lat(bounds.north)].map((n) => n.toFixed(4)).join(",");
}

export const MAP_LIMIT = 100;

/** Harita isteği. Süzgecin tamamı sunucuda uygulanır: istemcide süzülürse ilk 100 kaydın dışında kalan bulgu kaybolur. */
export function mapParams(bounds: MapBounds | null, filters: Pick<Filters, "categories" | "minScore">): AnomalyListParams | null {
  if (!bounds || filters.categories.length === 0) return null;
  return {
    bbox: boundsToBbox(bounds),
    min_confidence: filters.minScore,
    sort: "confidence",
    limit: MAP_LIMIT,
    ...(filters.categories.length < CATEGORY_ORDER.length && { category: filters.categories.join(",") }),
  };
}

/** Haritada görünen alanın bulguları. Kutu yalnız hareket bitince değişir. */
export function useMapAnomalies(bounds: MapBounds | null, filters: Pick<Filters, "categories" | "minScore">) {
  return useAnomalyList(mapParams(bounds, filters));
}
