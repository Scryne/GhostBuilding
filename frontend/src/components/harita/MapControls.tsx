"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, LocateFixed, Minus, Plus, ScanSearch } from "lucide-react";
import { anomalyApi, getApiError, getApiStatus } from "@/lib/api";
import { formatCoords } from "@/lib/format";
import { loginHref } from "@/lib/site";
import { useAuth } from "@/hooks/useAuth";
import { Button, IconButton } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { useMapState } from "./state";

/** Haritanın sağ alt köşesi: yakınlaştırma ve konum. */
export function ZoomControls() {
  const { mapRef, ready, flyTo } = useMapState();

  const locate = () => {
    if (!("geolocation" in navigator)) {
      toast.error("Konum alınamadı", { description: "Tarayıcınız konum paylaşımını desteklemiyor." });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => flyTo(p.coords.latitude, p.coords.longitude, 14),
      (error) =>
        toast.error("Konum alınamadı", {
          description:
            error.code === error.PERMISSION_DENIED
              ? "Konum izni verilmedi. İzni tarayıcının adres çubuğundan açabilirsiniz."
              : "Konum servisi yanıt vermedi. Biraz sonra yeniden deneyin.",
        }),
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  };

  return (
    <div className="absolute bottom-[4.25rem] right-3 flex flex-col divide-y divide-rule border border-ink bg-raised lg:bottom-3">
      <IconButton label="Yakınlaştır" disabled={!ready} onClick={() => mapRef.current?.zoomIn()} className="rounded-none">
        <Plus className="size-5" aria-hidden />
      </IconButton>
      <IconButton label="Uzaklaştır" disabled={!ready} onClick={() => mapRef.current?.zoomOut()} className="rounded-none">
        <Minus className="size-5" aria-hidden />
      </IconButton>
      <IconButton label="Konumuma git" disabled={!ready} onClick={locate} className="rounded-none">
        <LocateFixed className="size-5" aria-hidden />
      </IconButton>
    </div>
  );
}

/** Haritanın ortasındaki nişan: tarama bu noktaya yapılır. */
export function Reticle() {
  return (
    <span className="pointer-events-none absolute left-1/2 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2" aria-hidden>
      <span className="absolute left-1/2 h-full w-[3px] -translate-x-1/2 bg-white" />
      <span className="absolute top-1/2 h-[3px] w-full -translate-y-1/2 bg-white" />
      <span className="absolute left-1/2 h-full w-px -translate-x-1/2 bg-ink" />
      <span className="absolute top-1/2 h-px w-full -translate-y-1/2 bg-ink" />
    </span>
  );
}

export function ScanButton({ className }: { className?: string }) {
  const { mapRef, ready, scanTaskId, setScanTaskId } = useMapState();
  const { status } = useAuth();
  const [starting, setStarting] = useState(false);

  const start = async () => {
    const center = mapRef.current?.getCenter().wrap();
    if (!center) return;
    if (status === "anonymous") {
      askLogin();
      return;
    }
    setStarting(true);
    try {
      const task = await anomalyApi.startScan({ lat: center.lat, lng: center.lng, radius_km: 1 });
      setScanTaskId(task.task_id);
    } catch (error) {
      if (getApiStatus(error) === 401) askLogin();
      else toast.error("Tarama başlatılamadı", { description: getApiError(error) });
    } finally {
      setStarting(false);
    }
  };

  return (
    <Button
      onClick={() => void start()}
      disabled={!ready || scanTaskId !== null}
      busy={starting}
      busyLabel="Başlatılıyor"
      title="Nişanın üstündeki karoyu bütün kaynaklarda karşılaştırır"
      className={className}
    >
      <ScanSearch className="size-4" aria-hidden />
      Bu noktayı tara
    </Button>
  );
}

function askLogin() {
  toast.info("Tarama için giriş yapın", {
    description: "Tarama uydu kaynaklarına istek attığı için üyelere açık. Giriş sayfasına yönlendiriliyorsunuz.",
  });
  setTimeout(() => window.location.assign(loginHref(window.location.pathname + window.location.search)), 1_600);
}

/** Alt çubuk: imlecin (dokunmatikte harita merkezinin) koordinatı ve zoom. */
export function StatusBar() {
  const { mapRef, ready } = useMapState();
  const [cursor, setCursor] = useState<{ lat: number; lng: number } | null>(null);
  const [view, setView] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!ready || !map) return;
    let frame = 0;
    // İmleç saniyede yüzlerce olay üretir; ekran karesi başına bir güncelleme yeter.
    const paint = (run: () => void) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(run);
    };
    const read = () => {
      const c = map.getCenter().wrap();
      setView({ lat: c.lat, lng: c.lng, zoom: map.getZoom() });
    };
    const onMouse = map.on("mousemove", (e) => paint(() => setCursor(e.lngLat.wrap())));
    const onOut = map.on("mouseout", () => paint(() => setCursor(null)));
    const onMove = map.on("move", () => paint(read));
    read();
    return () => {
      cancelAnimationFrame(frame);
      onMouse.unsubscribe();
      onOut.unsubscribe();
      onMove.unsubscribe();
    };
  }, [ready, mapRef]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const point = cursor ?? view;
  const copy = async () => {
    // Fare düğmeye gelince imleç haritadan çıkar: kopyalanan her zaman nişanın koordinatıdır.
    if (!view) return;
    try {
      await navigator.clipboard.writeText(formatCoords(view.lat, view.lng, 6));
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1_600);
    } catch {
      toast.error("Kopyalanamadı", { description: `Panoya erişilemedi. Koordinat: ${formatCoords(view.lat, view.lng, 6)}` });
    }
  };

  return (
    <div className="type-data flex min-h-11 items-center gap-3 whitespace-nowrap border-t border-ink bg-surface pl-3 lg:min-h-9">
      <span className="min-w-0 truncate">
        <span className="font-sans text-muted">{cursor ? "İmleç" : "Nişan"}</span>{" "}
        {point ? formatCoords(point.lat, point.lng, 5) : "—"}
      </span>
      <span>
        <span className="font-sans text-muted">Zoom</span> {view ? view.zoom.toFixed(1).replace(".", ",") : "—"}
      </span>
      <button
        type="button"
        onClick={() => void copy()}
        disabled={!view}
        className="ml-auto flex min-h-11 items-center gap-1.5 px-3 font-sans hover:bg-rule/50 disabled:opacity-55 lg:min-h-9"
      >
        {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        <span aria-live="polite">{copied ? "Kopyalandı" : <><span className="hidden sm:inline">Nişanı kopyala</span><span className="sm:hidden">Kopyala</span></>}</span>
      </button>
    </div>
  );
}
