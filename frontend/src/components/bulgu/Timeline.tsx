"use client";

import { useState } from "react";
import useSWR from "swr";
import { anomalyApi } from "@/lib/api";
import { changeLabel } from "@/lib/domain";
import { formatDay, formatScore } from "@/lib/format";
import { useIdle } from "@/hooks/useIdle";
import { cn } from "@/lib/cn";
import type { AnomalyHistory } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { Sahne, type Frame } from "@/components/sahne/Sahne";
import { Tile } from "@/components/istif/Tile";
import { Section } from "./Section";

const POLL_MS = 5_000;

/**
 * Konumun Esri Wayback arşivindeki görüntüleri. Kanıttır, puan değildir. Zaman serisi arka
 * planda üretilir; ilk istek kuyruğa atar ve şerit hazır olana kadar kendini yeniler.
 */
export function Timeline({ anomalyId, dense }: { anomalyId: string; dense: boolean }) {
  const idle = useIdle();
  const { data, error, isLoading, mutate } = useSWR<AnomalyHistory>(
    idle ? ["anomaly-history", anomalyId] : null,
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
          <div className="grid max-w-3xl grid-cols-4 gap-4">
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
  const changeOn = new Map(changes.map((c) => [c.date, c]));

  return (
    <div className="space-y-6">
      <ol className="flex snap-x gap-4 overflow-x-auto pb-3 pt-1" aria-label="Tarih sırasıyla arşiv görüntüleri" tabIndex={0}>
        {frames.map((f, i) => {
          const before = frames[i - 1];
          const change = changeOn.get(f.key);
          const selected = pair?.[1] === f.key || (i === 0 && pair?.[0] === f.key);
          return (
            <li key={f.key} className={cn("relative shrink-0 snap-start", dense ? "w-28" : "w-40 lg:w-48")}>
              <button
                type="button"
                disabled={frames.length < 2}
                aria-pressed={selected}
                onClick={() => setPair(before ? [before.key, f.key] : [f.key, frames[1].key])}
                className="press block w-full rounded-md text-left"
              >
                <span
                  className={cn(
                    "relative block aspect-square overflow-hidden rounded-leaf bg-tint shadow-[0_0_0_2px_#fff]",
                    selected && "shadow-[0_0_0_4px_#FFB547]"
                  )}
                >
                  <Tile src={f.src} alt="" sizes="192px" small />
                </span>
                <span className="mt-3 block font-display font-bold">{f.label}</span>
                <span className="block text-sm text-muted">
                  {i === 0 ? "İlk görüntü" : change ? `${changeLabel(change)}, %${formatScore(change.diff_score)} fark` : "Belirgin değişim yok"}
                </span>
                <span className="sr-only">{before ? "Bir önceki görüntüyle karşılaştır." : "Sonraki görüntüyle karşılaştır."}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {!pair && frames.length > 1 && <p className="text-sm">Bir önceki görüntüyle karşılaştırmak için bir kareye basın.</p>}

      {pair && (
        <Sahne
          key={pair.join()}
          layout="inline"
          initialView={dense ? "perde" : "yan"}
          frames={frames.filter((f) => pair.includes(f.key))}
          pair={pair}
          leftLabel="Önceki görüntü"
          rightLabel="Sonraki görüntü"
        />
      )}

      <p className="max-w-prose text-sm text-muted">
        Puana katılmaz: sıradan şehirler de yıllar içinde bu kadar değişir. Kaynak: {history.source ?? "Esri World Imagery Wayback"}.
      </p>
    </div>
  );
}
