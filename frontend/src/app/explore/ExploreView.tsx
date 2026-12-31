"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { getApiError } from "@/lib/api";
import { STATUS_LABELS, STATUS_ORDER } from "@/lib/domain";
import { DEFAULT_FILTERS, countActive, filtersToParams, filtersToSearch, parseFilters, toggle, type Filters } from "@/lib/filters";
import { formatCoords, formatCount, formatRelativeTime, formatScore } from "@/lib/format";
import { AnomalyStatus, type AnomalyListItem, type StatsResponse } from "@/lib/types";
import { useAnomalyList, useAnomalyStats } from "@/hooks/useAnomaly";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useUrlSearch, writeUrlSearch } from "@/hooks/useUrlSearch";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { Button, buttonClass } from "@/components/ui/Button";
import { CategoryTag } from "@/components/ui/CategoryMark";
import { CategoryFilter, CheckRow, ScoreFilter } from "@/components/ui/FilterControls";
import { Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { ScoreRuler } from "@/components/ui/ScoreRuler";
import { Sheet } from "@/components/ui/Sheet";
import { TileStrip } from "@/components/masa/TileStrip";

const PAGE_SIZE = 20;

export default function ExploreView() {
  const search = useUrlSearch();
  const filters = useMemo(() => parseFilters(search ?? ""), [search]);
  const params = search === null ? null : filtersToParams(filters, PAGE_SIZE);
  const { data, error, isLoading, mutate } = useAnomalyList(params);
  const { data: stats, error: statsError } = useAnomalyStats();
  const [sheetOpen, setSheetOpen] = useState(false);
  const wide = useMediaQuery("(min-width: 1024px)");
  const top = useRef<HTMLDivElement>(null);

  const nothingSelected = search !== null && params === null;
  const items = nothingSelected ? [] : (data?.data ?? []);
  const total = nothingSelected ? 0 : data?.pagination.total;
  const pages = nothingSelected ? 1 : Math.max(1, data?.pagination.total_pages ?? 1);
  const active = countActive(filters);

  // Süzgeç değişince ilk sayfaya dönülür. Kaydırıcı her adımda geçmişe kayıt bırakmaz.
  const change = (next: Partial<Filters>, mode: "push" | "replace" = "push") =>
    writeUrlSearch(filtersToSearch({ ...filters, page: 1, ...next }), mode);
  const goTo = (page: number) => {
    change({ page });
    top.current?.scrollIntoView({ block: "start" });
  };
  const reset = () => change({ ...DEFAULT_FILTERS, sort: filters.sort });

  const controls = (prefix: string) => (
    <div className="space-y-6">
      <CategoryFilter
        selected={filters.categories}
        onToggle={(c) => change({ categories: toggle(filters.categories, c) })}
        stats={stats}
      />
      <ScoreFilter id={`${prefix}-puan`} value={filters.minScore} onChange={(minScore) => change({ minScore }, "replace")} />
      <fieldset>
        <legend className="type-label mb-1">Durum</legend>
        {STATUS_ORDER.map((s) => (
          <CheckRow
            key={s}
            checked={filters.statuses.includes(s)}
            onChange={() => change({ statuses: toggle(filters.statuses, s) })}
          >
            {STATUS_LABELS[s]}
          </CheckRow>
        ))}
      </fieldset>
      {active > 0 && (
        <Button variant="secondary" onClick={reset} className="w-full">
          Süzgeçleri sıfırla
        </Button>
      )}
    </div>
  );

  return (
    <>
      <SiteHeader />
      <main id="icerik" className="mx-auto max-w-[84rem] px-4 pb-20 pt-8 sm:px-5 sm:pt-12">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div>
            <h1 className="type-display max-w-[18ch]">Kaynakların anlaşamadığı yerler</h1>
            <p className="mt-4 max-w-prose">
              Her satır aynı noktanın farklı uydu kaynaklarındaki karolarıdır. Puan, farkın sıradan yerlere göre ne kadar sıra
              dışı olduğunu söyler; neden farklı olduğunu değil.
            </p>
          </div>
          <Counters stats={stats} failed={Boolean(statsError)} />
        </div>

        <div className="mt-10 grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)]" ref={top}>
          <aside aria-label="Süzgeçler" className="hidden border-t border-ink pt-4 lg:block">
            {controls("yan")}
          </aside>

          <section aria-label="Bulgu listesi" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink pt-2">
              <p className="text-sm" role="status">
                {total !== undefined ? (
                  <>
                    <span className="font-semibold">{formatCount(total)}</span> bulgu
                  </>
                ) : error ? (
                  "Bulgular alınamadı"
                ) : (
                  "Yükleniyor"
                )}
              </p>
              <div className="flex items-center gap-2">
                <label htmlFor="sira" className="type-label sr-only sm:not-sr-only">
                  Sırala
                </label>
                <select
                  id="sira"
                  value={filters.sort}
                  onChange={(e) => change({ sort: e.target.value as Filters["sort"] })}
                  className="min-h-11 rounded border border-rule-strong bg-raised px-2 text-sm hover:border-ink"
                >
                  <option value="confidence">En yüksek puan</option>
                  <option value="newest">En yeni</option>
                </select>
                <Button variant="secondary" onClick={() => setSheetOpen(true)} className="lg:hidden">
                  <SlidersHorizontal className="size-4" aria-hidden />
                  Süz{active > 0 && ` (${active})`}
                </Button>
              </div>
            </div>

            <div className="mt-2">
              {error && !data ? (
                <Notice
                  tone="error"
                  action={
                    <Button variant="secondary" onClick={() => void mutate()}>
                      Yeniden dene
                    </Button>
                  }
                >
                  {getApiError(error)}
                </Notice>
              ) : search === null || (isLoading && !nothingSelected) ? (
                <ul aria-hidden className="divide-y divide-rule">
                  {[0, 1, 2, 3].map((i) => (
                    <li key={i} className="py-5">
                      <Skeleton className="h-36" />
                    </li>
                  ))}
                </ul>
              ) : items.length === 0 ? (
                <Empty nothingSelected={nothingSelected} filtered={active > 0 || filters.page > 1} onReset={reset} />
              ) : (
                <ul className="divide-y divide-rule border-b border-rule">
                  {items.map((a, i) => (
                    <FindingRow key={a.id} item={a} first={i === 0} />
                  ))}
                </ul>
              )}
            </div>

            {pages > 1 && <Pager page={filters.page} pages={pages} onPick={goTo} />}
          </section>
        </div>
      </main>

      {sheetOpen && !wide && (
        <Sheet title="Süzgeçler" onClose={() => setSheetOpen(false)}>
          <div className="space-y-6 p-4">
            {controls("cekmece")}
            <Button onClick={() => setSheetOpen(false)} className="w-full">
              {total === undefined ? "Göster" : `${formatCount(total)} bulguyu göster`}
            </Button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function FindingRow({ item, first }: { item: AnomalyListItem; first: boolean }) {
  return (
    <li className="group relative grid gap-x-6 gap-y-3 py-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] hover:bg-surface">
      <TileStrip tiles={item.tiles} captions sizes="(max-width: 640px) 33vw, 170px" />
      <div className="flex min-w-0 flex-col sm:pr-4">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <CategoryTag category={item.category} />
          <span className="text-xs text-muted">{STATUS_LABELS[item.status]}</span>
        </p>
        <h2 className="mt-1.5 text-title font-semibold">
          <Link href={`/explore/${item.id}`} prefetch={first ? undefined : false} className="group-hover:underline after:absolute after:inset-0">
            {item.location_label ?? formatCoords(item.lat, item.lng)}
          </Link>
        </h2>
        {item.title && <p className="mt-1 text-sm text-muted">{item.title}</p>}
        <div className="mt-4 flex items-end gap-4 sm:mt-auto sm:pt-4">
          <span className="type-figure text-3xl">{formatScore(item.confidence_score)}</span>
          <ScoreRuler score={item.confidence_score} size="sm" className="mb-1 flex-1" />
        </div>
        <p className="mt-2 flex justify-between gap-4 text-xs text-muted">
          <span className="type-data">{formatCoords(item.lat, item.lng)}</span>
          <span>{formatRelativeTime(item.detected_at)}</span>
        </p>
      </div>
    </li>
  );
}

function Counters({ stats, failed }: { stats: StatsResponse | undefined; failed: boolean }) {
  const of = (s: AnomalyStatus) => stats?.by_status.find((x) => x.status === s)?.count ?? 0;
  const items = [
    { label: "Bulgu", value: stats?.total_count },
    { label: "Son 30 gün", value: stats?.last_30_days_count },
    { label: "İnceleme bekliyor", value: stats && of(AnomalyStatus.PENDING) + of(AnomalyStatus.UNDER_REVIEW) },
    { label: "Doğrulandı", value: stats && of(AnomalyStatus.VERIFIED) },
  ];
  return (
    <div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
        {items.map((i) => (
          <div key={i.label} className="flex flex-col">
            <dt className="order-last mt-1.5 text-xs text-muted">{i.label}</dt>
            <dd className="type-figure text-3xl">{formatCount(i.value)}</dd>
          </div>
        ))}
      </dl>
      {failed && !stats && <p className="mt-2 text-xs text-error">Sayılar alınamadı; bağlantı gelince görünecek.</p>}
    </div>
  );
}

function Empty({ nothingSelected, filtered, onReset }: { nothingSelected: boolean; filtered: boolean; onReset: () => void }) {
  return (
    <div className="py-12">
      <p className="text-title font-semibold">{filtered ? "Bu süzgeçlere uyan bulgu yok" : "Henüz bulgu yok"}</p>
      <p className="mt-2 max-w-prose text-muted">
        {nothingSelected
          ? "En az bir kategori ve bir durum seçin."
          : filtered
            ? "Puanı düşürün, kategori ya da durum ekleyin."
            : "Haritada bir noktayı tarayın; fark sıradan yerlerin üstündeyse burada görünür."}
      </p>
      <div className="mt-5">
        {filtered ? (
          <Button variant="secondary" onClick={onReset}>
            Süzgeçleri sıfırla
          </Button>
        ) : (
          <Link href="/" className={buttonClass("primary")}>
            Haritayı aç
          </Link>
        )}
      </div>
    </div>
  );
}

/** Görünecek sayfa numaraları; atlanan aralık null. */
export function pageNumbers(current: number, total: number): (number | null)[] {
  const keep = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...keep].sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? [null, p] : [p]));
}

function Pager({ page, pages, onPick }: { page: number; pages: number; onPick: (page: number) => void }) {
  return (
    <nav aria-label="Sayfalar" className="mt-8 flex flex-wrap items-center justify-center gap-1">
      <Button variant="quiet" disabled={page <= 1} onClick={() => onPick(page - 1)}>
        Önceki
      </Button>
      {pageNumbers(page, pages).map((p, i) =>
        p === null ? (
          <span key={`bosluk-${i}`} className="px-1 text-muted">
            …
          </span>
        ) : (
          <Button
            key={p}
            variant={p === page ? "primary" : "quiet"}
            aria-current={p === page ? "page" : undefined}
            aria-label={`Sayfa ${p}`}
            onClick={() => onPick(p)}
            className="min-w-11 px-2"
          >
            {p}
          </Button>
        )
      )}
      <Button variant="quiet" disabled={page >= pages} onClick={() => onPick(page + 1)}>
        Sonraki
      </Button>
    </nav>
  );
}
