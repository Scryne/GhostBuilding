"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { CATEGORIES, CATEGORY_ORDER, STATUS_LABELS } from "@/lib/domain";
import { ofThem } from "@/lib/ek";
import { formatCoords, formatCount, formatRelativeTime, formatScore } from "@/lib/format";
import { getApiError } from "@/lib/api";
import { isUnusual } from "@/lib/score";
import { QUIET_PLACES, REFERENCE_PLACES, placeScore, placeTiles, quietPlacesExcept } from "@/lib/yerler";
import { cn } from "@/lib/cn";
import { AnomalyStatus } from "@/lib/types";
import { useAnomalyList, useAnomalyStats } from "@/hooks/useAnomaly";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { Istif } from "@/components/istif/Istif";
import { useMapState } from "./state";

const LIMIT = 20;
const FIRST_QUIET = 6;

/** Panelin liste hali: durum, sayaçlar, son bulgular ve çizginin altında kalan referans yerleri. */
export function IndexPanel({ onPick }: { onPick: () => void }) {
  const { categories, minScore, showQuiet, flyTo, select, selectPlace, resetFilters } = useMapState();
  const { data: stats, error: statsError } = useAnomalyStats();
  const [allQuiet, setAllQuiet] = useState(false);
  const none = categories.length === 0;
  const filtered = minScore > 0 || categories.length < CATEGORY_ORDER.length;
  const { data, error, isLoading, mutate } = useAnomalyList(
    none
      ? null
      : {
          limit: LIMIT,
          sort: "newest",
          min_confidence: minScore,
          ...(categories.length < CATEGORY_ORDER.length && { category: categories.join(",") }),
        }
  );
  const items = none ? [] : (data?.data ?? []);
  const total = none ? 0 : data?.pagination.total;
  const quiet = showQuiet ? quietPlacesExcept(items).filter((p) => placeScore(p) >= minScore) : [];
  const byStatus = (s: AnomalyStatus) => stats?.by_status.find((x) => x.status === s)?.count ?? 0;

  const go = (lat: number, lng: number, open: () => void) => {
    onPick();
    flyTo(lat, lng, 15);
    open();
  };

  return (
    <div>
      <h2 className="type-title pr-12 lg:pr-0">
        {total === undefined
          ? error
            ? "Bulgular alınamadı"
            : "Uydu kaynakları karşılaştırılıyor"
          : filtered
            ? total === 0
              ? "Bu süzgeçle bulgu yok"
              : `Bu süzgeçle ${formatCount(total)} bulgu`
            : total === 0
              ? "Henüz katmanları ayrışan yer yok"
              : `${formatCount(total)} yerde katmanlar ayrışıyor`}
      </h2>
      <p className="mt-2 text-[0.9375rem] text-muted">
        Her istif bir yerin uydu karolarıdır; kaynaklar ne kadar farklıysa yapraklar o kadar açılır. Referans taramasında{" "}
        {REFERENCE_PLACES.length} yere bakıldı, {ofThem(QUIET_PLACES.length)} çizginin altında kaldı.
      </p>

      <dl className="mt-5 grid grid-cols-3 gap-2">
        <Counter label="Bulgu" value={stats?.total_count} />
        <Counter label="İnceleme bekliyor" value={stats && byStatus(AnomalyStatus.PENDING) + byStatus(AnomalyStatus.UNDER_REVIEW)} />
        <Counter label="Doğrulandı" value={stats && byStatus(AnomalyStatus.VERIFIED)} />
      </dl>
      {statsError && !stats && <p className="mt-2 text-sm text-error">Sayılar alınamadı; bağlantı gelince görünecek.</p>}

      <div className="mt-6">
        <h3 className="type-heading">Son bulgular</h3>
        {error && !data && !none ? (
          <Notice
            tone="error"
            className="mt-3"
            action={
              <Button variant="secondary" onClick={() => void mutate()}>
                Yeniden dene
              </Button>
            }
          >
            {getApiError(error)}
          </Notice>
        ) : isLoading && !none ? (
          <div className="mt-3 space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : items.length === 0 ? (
          <div className="mt-2 space-y-3">
            <p className="text-[0.9375rem] text-muted">
              {none
                ? "Hiçbir kategori seçili değil."
                : filtered
                  ? "Puanı düşürün ya da kategori ekleyin."
                  : "Haritada bir yere gidip o noktayı tarayın; fark çizgiyi geçerse burada görünür."}
            </p>
            {filtered && (
              <Button variant="secondary" onClick={resetFilters}>
                Süzgeçleri sıfırla
              </Button>
            )}
          </div>
        ) : (
          <ul className="-mx-3 mt-1">
            {items.map((a) => (
              <PlaceRow
                key={a.id}
                name={a.location_label ?? formatCoords(a.lat, a.lng)}
                tiles={a.tiles ?? []}
                score={a.confidence_score}
                id={a.id}
                onOpen={() => go(a.lat, a.lng, () => select(a.id))}
              >
                {CATEGORIES[a.category].label}. {STATUS_LABELS[a.status]}, {formatRelativeTime(a.detected_at)}
              </PlaceRow>
            ))}
          </ul>
        )}
        {total !== undefined && total > 0 && (
          <Link href="/explore" className="link mt-1 inline-flex min-h-11 items-center text-sm font-semibold">
            {total > items.length ? `${formatCount(total)} bulgunun tamamı` : "Bulguları süz ve sırala"}
          </Link>
        )}
      </div>

      {quiet.length > 0 && (
        <div className="mt-6">
          <h3 className="type-heading">Çizginin altında kalanlar</h3>
          <p className="mt-1 text-sm text-muted">Referans taramasında bakıldı, kaydı açılmadı.</p>
          <ul className="-mx-3 mt-1">
            {(allQuiet ? quiet : quiet.slice(0, FIRST_QUIET)).map((p) => (
              <PlaceRow
                key={p.id}
                name={p.name}
                tiles={placeTiles(p)}
                score={placeScore(p)}
                id={p.id}
                onOpen={() => go(p.lat, p.lng, () => selectPlace(p.id))}
              >
                {placeScore(p) === 0 ? "Sıradan yerlerin aralığında" : p.blur >= p.diff ? "Bir kaynak daha bulanık" : "Kaynaklar farklı"}
              </PlaceRow>
            ))}
          </ul>
          {quiet.length > FIRST_QUIET && (
            <Button variant="secondary" onClick={() => setAllQuiet((v) => !v)} className="mt-2 w-full">
              {allQuiet ? "Kısalt" : `${quiet.length} yerin hepsini göster`}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function PlaceRow({
  id,
  name,
  tiles,
  score,
  onOpen,
  children,
}: {
  id: string;
  name: string;
  tiles: { provider: string; image_url: string }[];
  score: number;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <button type="button" data-kayit={id} onClick={onOpen} className="press flex min-h-24 w-full items-center gap-4 rounded-md px-3 py-3 text-left hover:bg-tint">
        <span className="flex w-20 shrink-0 justify-center">
          <Istif tiles={tiles} score={score} size={54} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words font-display font-bold leading-snug">{name}</span>
          <span className="mt-0.5 block text-sm leading-snug text-muted">{children}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className={cn("type-figure block text-2xl", isUnusual(score) && "text-mark")}>{formatScore(score)}</span>
          {isUnusual(score) && <span className="text-xs font-semibold text-mark">Sıra dışı</span>}
        </span>
      </button>
    </li>
  );
}

function Counter({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="flex flex-col rounded-md bg-tint p-3">
      <dt className="order-last mt-1.5 text-xs leading-tight text-muted">{label}</dt>
      <dd className="type-figure text-2xl">{formatCount(value)}</dd>
    </div>
  );
}
