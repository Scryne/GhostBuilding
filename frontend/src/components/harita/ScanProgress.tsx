"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useSWRConfig } from "swr";
import { getApiError, getApiErrorCode } from "@/lib/api";
import { useScanStatus } from "@/hooks/useAnomaly";
import { IconButton } from "@/components/ui/Button";
import { Loading } from "@/components/ui/Mark";
import { toast } from "@/components/ui/Toast";
import { useMapState } from "./state";

/** Süren taramayı gösterir; bitince listeyi tazeler ve bulunan ilk bulguyu masaya koyar. */
export function ScanProgress({ taskId }: { taskId: string }) {
  const { setScanTaskId, select } = useMapState();
  const { mutate } = useSWRConfig();
  const { data, error } = useScanStatus(taskId);
  const done = useRef(false);
  const lost = getApiErrorCode(error) === "scan_not_found";

  useEffect(() => {
    if (done.current) return;
    if (data?.status === "complete") {
      done.current = true;
      // Listeler kendi aralıklarıyla (30–60 sn) yenilenir; yeni bulgu beklemeden görünsün.
      void mutate((key) => key === "anomaly-stats" || (Array.isArray(key) && key[0] === "anomalies"));
      const found = data.anomaly_urls ?? [];
      const first = found[0]?.split("/").pop();
      if (first) {
        toast.success("Bulgu kaydedildi", {
          description: found.length > 1 ? `${found.length} bulgu var; ilki açıldı.` : "Karoları inceleyebilirsiniz.",
        });
        select(first);
      } else {
        toast.success("Bu noktada bulgu yok", {
          description: "Kaynaklar arasındaki fark sıradan yerlerin aralığında kaldı; kayıt açılmadı.",
        });
      }
      setScanTaskId(null);
    } else if (data?.status === "failed" || lost) {
      done.current = true;
      toast.error("Tarama tamamlanamadı", {
        description: lost ? getApiError(error) : data?.current_step || "Biraz sonra yeniden deneyin.",
      });
      setScanTaskId(null);
    }
  }, [data, error, lost, mutate, select, setScanTaskId]);

  const progress = data?.progress_percent ?? 0;
  return (
    <div className="absolute inset-x-3 top-3 z-dock border border-ink bg-raised sm:left-auto sm:w-80">
      <div className="flex items-start gap-2 pl-4">
        <div className="min-w-0 flex-1 py-3">
          <Loading label={data?.status === "pending" || !data ? "Sırada bekliyor" : "Karşılaştırılıyor"} className="text-ink" />
          <p className="mt-1 truncate text-xs text-muted">
            {error ? "Durum okunamadı, yeniden deneniyor." : (data?.current_step ?? "Karolar kaynaklardan indirilecek.")}
          </p>
        </div>
        <IconButton label="Bildirimi gizle; tarama arka planda sürer" onClick={() => setScanTaskId(null)}>
          <X className="size-4" aria-hidden />
        </IconButton>
      </div>
      <div
        role="progressbar"
        aria-label="Tarama ilerlemesi"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="h-1 bg-rule"
      >
        <div className="h-full origin-left bg-ink transition-transform" style={{ transform: `scaleX(${Math.max(progress, 3) / 100})` }} />
      </div>
    </div>
  );
}
