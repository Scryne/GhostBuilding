"use client";

import useSWR from "swr";
import { anomalyApi } from "@/lib/api";
import { formatCount } from "@/lib/format";
import type { AnomalyMlFootprints } from "@/lib/types";
import { useIdle } from "@/hooks/useIdle";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Section } from "./Section";

const POLL_MS = 8_000;
const percent = new Intl.NumberFormat("tr-TR", { style: "percent", maximumFractionDigits: 1 });

/**
 * Microsoft'un Bing görüntüsünden çıkardığı bina izleri ile OSM'nin kıyası: karşılaştırılan
 * kaynaklardan bağımsız dördüncü bir tanık. Örneklem küçük olduğu için puana katılmaz.
 */
export function Footprints({ anomalyId }: { anomalyId: string }) {
  const idle = useIdle();
  const { data, error, mutate } = useSWR<AnomalyMlFootprints>(
    idle ? ["anomaly-ml-footprints", anomalyId] : null,
    () => anomalyApi.getMlFootprints(anomalyId),
    { refreshInterval: (d) => (d?.status === "pending" ? POLL_MS : 0), revalidateOnFocus: false }
  );
  if (data?.status === "disabled") return null;

  return (
    <Section id={`tanik-${anomalyId}`} title="Bina izleri ne diyor">
      {error && !data ? (
        <Notice
          tone="error"
          action={
            <Button variant="secondary" onClick={() => void mutate()}>
              Yeniden dene
            </Button>
          }
        >
          Bina izi kıyası alınamadı.
        </Notice>
      ) : !data || data.status === "pending" ? (
        <p className="text-sm text-muted" role="status" aria-busy="true">
          Hazırlanıyor: bölgenin bina izi dosyası indiriliyor (bir kez, onlarca MB). Sayfa kendini yeniler.
        </p>
      ) : data.status === "no_coverage" ? (
        <p className="text-sm text-muted">Microsoft bu bölge için bina izi yayımlamıyor; kıyas yapılamadı.</p>
      ) : data.status === "failed" ? (
        <p className="text-sm text-muted">Kıyas üretilemedi. Sayfa bir saat sonra açıldığında yeniden denenir.</p>
      ) : (
        <Ready data={data} />
      )}
    </Section>
  );
}

function Ready({ data }: { data: AnomalyMlFootprints }) {
  const { baseline: b, rule } = data;
  const tooFew = rule !== undefined && rule !== null && (data.osm ?? 0) < rule.osm_min;
  return (
    <div className="space-y-5">
      <p className={data.flag ? "font-semibold" : undefined}>
        {data.flag
          ? "Haritada kayıtlı binalar Microsoft'un izlerinde neredeyse hiç yok."
          : tooFew
            ? "Bu karoda kıyas yapmaya yetecek kadar kayıtlı bina yok."
            : "Haritadaki binaların Microsoft izlerinde karşılığı var."}
      </p>
      <dl className="grid max-w-md grid-cols-3 gap-4">
        <Figure label="OSM binası" value={formatCount(data.osm)} />
        <Figure label="Microsoft izi" value={formatCount(data.ml)} />
        <Figure label="İzlerin payı" value={data.ml_share == null ? "—" : percent.format(data.ml_share)} />
      </dl>
      <p className="max-w-prose text-sm text-muted">
        {rule && `OSM'de en az ${rule.osm_min} bina varken izlerin payı ${percent.format(rule.ml_share_max)} altındaysa işaretlenir. `}
        {b &&
          `Bu kural sıradan konumlarda ${b.baseline_n} ölçümün ${b.false_alarms} tanesinde yanlış alarm verdi, referans tesislerin ${b.reference_n} tanesinden ${b.reference_hits} tanesini yakaladı. `}
        Karşılaştırılan karolardan bağımsız bir tanıktır, puana katılmaz. Görüntü Bing arşivinden (2022–2023).
      </p>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dd className="type-figure text-4xl">{value}</dd>
      <dt className="mt-2 text-sm text-muted">{label}</dt>
    </div>
  );
}
