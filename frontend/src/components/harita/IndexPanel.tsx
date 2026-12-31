"use client";

import { STATUS_LABELS } from "@/lib/domain";
import { formatCoords, formatCount, formatRelativeTime, formatScore } from "@/lib/format";
import { getApiError } from "@/lib/api";
import { CATEGORY_ORDER } from "@/lib/domain";
import { cn } from "@/lib/cn";
import { AnomalyStatus, type AnomalyListItem } from "@/lib/types";
import { useAnomalyList, useAnomalyStats } from "@/hooks/useAnomaly";
import { CategoryFilter, ScoreFilter } from "@/components/ui/FilterControls";
import { CategoryGlyph } from "@/components/ui/CategoryMark";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { TileStrip } from "@/components/masa/TileStrip";
import { BASEMAPS } from "./basemaps";
import { useMapState } from "./state";

/** Sol dizin: sayaçlar, son bulgular, süzgeçler ve altlık. Mobilde çekmecede aynı içerik. */
export function IndexPanel({ idPrefix, onPick }: { idPrefix: string; onPick?: () => void }) {
  const { categories, toggleCategory, minScore, setMinScore, basemapId, setBasemapId, flyTo, select, selectedId } = useMapState();
  const { data: stats, error: statsError } = useAnomalyStats();
  const none = categories.length === 0;
  const { data, error, isLoading, mutate } = useAnomalyList(
    none
      ? null
      : {
          limit: 20,
          sort: "newest",
          min_confidence: minScore,
          ...(categories.length < CATEGORY_ORDER.length && { category: categories.join(",") }),
        }
  );
  const items = none ? [] : (data?.data ?? []);
  const byStatus = (s: AnomalyStatus) => stats?.by_status.find((x) => x.status === s)?.count ?? 0;

  const open = (a: AnomalyListItem) => {
    onPick?.();
    flyTo(a.lat, a.lng, 15);
    select(a.id);
  };

  return (
    <div className="divide-y divide-rule">
      <dl className="grid grid-cols-3 gap-2 p-4">
        <Counter label="Bulgu" value={stats?.total_count} />
        <Counter
          label="İnceleme bekliyor"
          value={stats && byStatus(AnomalyStatus.PENDING) + byStatus(AnomalyStatus.UNDER_REVIEW)}
        />
        <Counter label="Doğrulandı" value={stats && byStatus(AnomalyStatus.VERIFIED)} />
        {statsError && !stats && <p className="col-span-3 text-xs text-error">Sayılar alınamadı.</p>}
      </dl>

      <section aria-labelledby={`${idPrefix}-son`} className="py-4">
        <h2 id={`${idPrefix}-son`} className="type-label px-4 pb-2">
          Son bulgular
        </h2>
        {error && !data ? (
          <Notice
            tone="error"
            className="mx-4"
            action={
              <Button variant="secondary" onClick={() => void mutate()}>
                Yeniden dene
              </Button>
            }
          >
            {getApiError(error)}
          </Notice>
        ) : isLoading && !none ? (
          <div className="space-y-2 px-4">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : items.length === 0 ? (
          <p className="px-4 text-sm text-muted">
            {none
              ? "Hiçbir kategori seçili değil."
              : stats?.total_count === 0
                ? "Henüz bulgu yok. Haritada bir yere gidip o noktayı tarayın."
                : "Bu süzgeçlerle bulgu yok. Puanı düşürün ya da kategori ekleyin."}
          </p>
        ) : (
          <ul>
            {items.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => open(a)}
                  aria-current={a.id === selectedId || undefined}
                  className={cn(
                    "w-full border-l-[3px] px-[13px] py-2.5 text-left transition-colors hover:bg-rule/40",
                    a.id === selectedId ? "border-mark bg-raised" : "border-transparent"
                  )}
                >
                  <span className="flex items-baseline gap-2">
                    <CategoryGlyph category={a.category} className="size-3.5 translate-y-0.5" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {a.location_label ?? formatCoords(a.lat, a.lng)}
                    </span>
                    <span className="type-data">{formatScore(a.confidence_score)}</span>
                  </span>
                  <TileStrip tiles={a.tiles} className="mt-2" sizes="96px" />
                  <span className="mt-1.5 flex justify-between text-xs text-muted">
                    <span>{STATUS_LABELS[a.status]}</span>
                    <span>{formatRelativeTime(a.detected_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="space-y-5 p-4">
        <CategoryFilter selected={categories} onToggle={toggleCategory} stats={stats} />
        <ScoreFilter id={`${idPrefix}-puan`} value={minScore} onChange={setMinScore} />
      </div>

      <div className="p-4">
        <fieldset>
          <legend className="type-label mb-1">Altlık</legend>
        {BASEMAPS.map(([id, b]) => (
          <label key={id} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm hover:bg-rule/40 lg:min-h-9">
            <input
              type="radio"
              name={`${idPrefix}-altlik`}
              checked={basemapId === id}
              onChange={() => setBasemapId(id)}
              className="size-4 accent-ink"
            />
            <span className="flex-1">{b.label}</span>
            {b.hint && <span className="text-xs text-muted">{b.hint}</span>}
          </label>
        ))}
        </fieldset>
      </div>
    </div>
  );
}

function Counter({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="flex flex-col">
      <dt className="order-last mt-1 text-xs leading-tight text-muted">{label}</dt>
      <dd className="type-figure text-2xl">{formatCount(value)}</dd>
    </div>
  );
}
