"use client";

import { useState } from "react";
import useSWR from "swr";
import { anomalyApi } from "@/lib/api";
import { changeLabel } from "@/lib/domain";
import { formatDay, formatScore } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { AnomalyHistory } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { Masa, type Frame } from "@/components/masa/Masa";
import { Tile } from "@/components/masa/Tile";
import { Section } from "./Section";

const POLL_MS = 5_000;

/**
 * Konumun Esri Wayback arşivindeki görüntüleri. Kanıttır, puan değildir. Zaman serisi arka
 * planda üretilir; ilk istek kuyruğa atar ve şerit hazır olana kadar kendini yeniler.
 */
export function Timeline({ anomalyId, dense }: { anomalyId: string; dense: boolean }) {
  const { data, error, isLoading, mutate } = useSWR<AnomalyHistory>(
    ["anomaly-history", anomalyId],
    () => anomalyApi.getHistory(anomalyId),
    { refreshInterval: (d) => (d?.status === "pending" ? POLL_MS : 0), revalidateOnFocus: false }
  );

  return (
    <Section
      id={`yillar-${anomalyId}`}
      title="Yıllar içinde"
      aside={data?.status === "ready" ? `${data.snapshots.length} farklı görüntü` : undefined}
    >
      {error && !data ? (
        <Notice
          tone="error"
          action={
            <Button variant="secondary" onClick={() => void mutate()}>
              Yeniden dene
            </Button>
          }
        >
          Arşiv görüntüleri alınamadı.
        </Notice>
      ) : isLoading || !data || data.status === "pending" ? (
        <div aria-busy="true">
          <div className="grid grid-cols-4 gap-1">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="aspect-square" />
            ))}
          </div>
          <p className="mt-2 text-sm text-muted" role="status">
            {data?.status === "pending"
              ? "Hazırlanıyor: Esri'nin arşiv sürümleri indiriliyor. Birkaç dakika sürebilir, sayfa kendini yeniler."
              : "Yükleniyor"}
          </p>
        </div>
      ) : data.status === "empty" ? (
        <p className="text-sm text-muted">Esri arşivinde bu konum için birbirinden farklı görüntü bulunamadı.</p>
      ) : data.status === "failed" ? (
        <p className="text-sm text-muted">Zaman serisi üretilemedi. Sayfa bir saat sonra açıldığında yeniden denenir.</p>
      ) : (
        <Ready history={data} dense={dense} />
      )}
    </Section>
  );
}

function Ready({ history, dense }: { history: AnomalyHistory; dense: boolean }) {
  const { snapshots, changes } = history;
  const frames: Frame[] = snapshots.map((s) => ({
    key: s.date,
    label: formatDay(s.date),
    short: formatDay(s.date),
    src: s.image_url,
    alt: `Esri arşiv görüntüsü, ${formatDay(s.date)}`,
  }));
  const [pair, setPair] = useState<[string, string] | null>(null);
  const changedOn = new Set(changes.map((c) => c.date));

  return (
    <div className="space-y-4">
      <ol
        className={cn(
          "grid gap-1",
          dense ? "grid-cols-4" : "grid-cols-4 sm:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]"
        )}
        aria-label="Tarih sırasıyla arşiv görüntüleri"
      >
        {frames.map((f, i) => {
          const before = frames[i - 1];
          const selected = pair?.includes(f.key);
          return (
            <li key={f.key} className="min-w-0">
              <button
                type="button"
                disabled={frames.length < 2}
                onClick={() => setPair(before ? [before.key, f.key] : [f.key, frames[1].key])}
                className="block w-full text-left"
              >
                <span
                  className={cn(
                    "relative block aspect-square overflow-hidden bg-ink",
                    selected && "outline outline-2 outline-offset-1 outline-ink"
                  )}
                >
                  <Tile src={f.src} alt="" sizes="160px" />
                  {changedOn.has(f.key) && <span className="absolute inset-x-0 bottom-0 h-1 bg-mark-light" />}
                </span>
                <span className="type-data mt-1 block truncate">{f.key.slice(0, 7).split("-").reverse().join(".")}</span>
                <span className="sr-only">
                  {f.label}
                  {changedOn.has(f.key) && ", değişim görüldü"}. Bir önceki görüntüyle karşılaştır.
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-muted">
        <span className="mr-1.5 inline-block h-1 w-4 bg-mark align-middle" aria-hidden />
        Bir önceki görüntüden farklı. Karşılaştırmak için bir kareye basın.
      </p>

      {pair && <Masa key={pair.join()} frames={frames.filter((f) => pair.includes(f.key))} pair={pair} dense={dense} />}

      {changes.length > 0 && (
        <ul className="divide-y divide-rule border-y border-rule text-sm">
          {changes.map((c) => (
            <li key={`${c.date_before}-${c.date}`} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
              <span>{changeLabel(c)}</span>
              <span className="type-data text-muted">
                {formatDay(c.date_before)} → {formatDay(c.date)} · %{formatScore(c.diff_score)} fark
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="max-w-prose text-xs text-muted">
        Puana katılmaz: sıradan şehirler de yıllar içinde bu kadar değişir. Kaynak: {history.source ?? "Esri World Imagery Wayback"}.
      </p>
    </div>
  );
}
