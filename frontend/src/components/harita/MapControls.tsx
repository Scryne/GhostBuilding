"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Info, Layers, LocateFixed, Minus, Plus, Rotate3d, ScanSearch } from "lucide-react";
import { anomalyApi, getApiError, getApiStatus } from "@/lib/api";
import { formatCoords } from "@/lib/format";
import { loginHref } from "@/lib/site";
import { useAuth } from "@/hooks/useAuth";
import { Button, IconButton } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import { BASEMAPS, RELIEF_CREDITS, basemap } from "./basemaps";
import { parseView, useMapState } from "./state";

const PANEL = "rounded-lg bg-surface shadow-float";

/** Yakınlaştırma, konum, eğim ve altlık. */
export function ZoomControls({ className }: { className?: string }) {
  const { mapRef, ready, flyTo } = useMapState();
  const [tilted, setTilted] = useState(false);

  const tilt = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    mapRef.current?.easeTo({ pitch: tilted ? 0 : 55, duration: calm ? 0 : 500 });
    setTilted(!tilted);
  };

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
    <div className={cn(PANEL, "pointer-events-auto flex flex-col p-1", className)}>
      <IconButton label="Yakınlaştır" disabled={!ready} onClick={() => mapRef.current?.zoomIn()} className="hidden lg:inline-flex">
        <Plus className="size-5" aria-hidden />
      </IconButton>
      <IconButton label="Uzaklaştır" disabled={!ready} onClick={() => mapRef.current?.zoomOut()} className="hidden lg:inline-flex">
        <Minus className="size-5" aria-hidden />
      </IconButton>
      <IconButton label="Haritayı eğ" aria-pressed={tilted} disabled={!ready} onClick={tilt} className="aria-pressed:bg-ink aria-pressed:text-ground">
        <Rotate3d className="size-5" aria-hidden />
      </IconButton>
      <IconButton label="Konumuma git" disabled={!ready} onClick={locate}>
        <LocateFixed className="size-5" aria-hidden />
      </IconButton>
      <IconButton label="Altlık seç" popoverTarget="altlik">
        <Layers className="size-5" aria-hidden />
      </IconButton>
      <IconButton label="Harita kaynakları" popoverTarget="atif" className="lg:hidden">
        <Info className="size-5" aria-hidden />
      </IconButton>
      <BasemapPicker />
    </div>
  );
}

function BasemapPicker() {
  const { basemapId, setBasemapId } = useMapState();
  return (
    <div id="altlik" popover="auto" className="pop inset-x-3 bottom-24 p-5 lg:inset-x-auto lg:bottom-6 lg:right-[33.5rem] lg:w-[26rem]">
      <fieldset>
        <legend className="type-heading">Altlık</legend>
        <p className="mt-1 text-sm text-muted">Uydu altlıkları, motorun karşılaştırdığı kaynakların kendisidir.</p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {BASEMAPS.map(([id, b]) => (
            <label key={id} className="press relative block cursor-pointer text-sm">
              <input type="radio" name="altlik" checked={basemapId === id} onChange={() => setBasemapId(id)} className="peer absolute inset-0 z-10 cursor-pointer opacity-0" />
              <span
                aria-hidden
                className={cn(
                  "block aspect-[4/3] rounded-md bg-cover bg-center peer-checked:shadow-[0_0_0_2px_#12171A,0_0_0_5px_#FFB547]",
                  "peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-[6px] peer-focus-visible:outline-sea",
                  id === "dark" && "brightness-[.4] saturate-50"
                )}
                style={{ backgroundImage: `url(${b.preview})` }}
              />
              <span className="mt-2 block font-semibold leading-tight">{b.label}</span>
              {b.hint && <span className="block text-xs text-muted">{b.hint}</span>}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

/** Atıflar kullanım koşuludur: geniş ekranda sağlayıcı adları tek satırda durur, tamamı basınca açılır; dar ekranda düğmenin arkasındadır. */
export function Credits() {
  const { basemapId } = useMapState();
  const raster = basemap(basemapId).attribution;
  const body = (
    <>
      <a href="https://openfreemap.org" className="link" rel="noreferrer" target="_blank">
        OpenFreeMap
      </a>{" "}
      ©{" "}
      <a href="https://www.openmaptiles.org" className="link" rel="noreferrer" target="_blank">
        OpenMapTiles
      </a>
      , veri ©{" "}
      <a href="https://www.openstreetmap.org/copyright" className="link" rel="noreferrer" target="_blank">
        OpenStreetMap
      </a>{" "}
      katkıcıları. {RELIEF_CREDITS}. {raster ? `Altlık: ${raster}. ` : ""}Karolar: Esri, © MapTiler, © IGN.
    </>
  );
  return (
    <>
      <button
        type="button"
        popoverTarget="atif"
        className="press pointer-events-auto hidden min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg bg-surface/90 px-3 text-xs text-ink hover:bg-surface lg:flex"
      >
        <Info className="size-4 shrink-0" aria-hidden />
        © OpenStreetMap, OpenMapTiles, OpenFreeMap, AWS, Esri, MapTiler, IGN
        <span className="sr-only">. Kaynakların tamamını aç</span>
      </button>
      <div id="atif" popover="auto" className="pop inset-x-3 bottom-24 p-5 text-sm lg:inset-x-auto lg:bottom-20 lg:right-[29rem] lg:w-[26rem]">
        <p className="type-heading mb-1">Harita kaynakları</p>
        <p>{body}</p>
      </div>
    </>
  );
}

/** Haritanın ortasındaki nişan: tarama bu noktaya yapılır. */
export function Reticle() {
  const { search } = useMapState();
  // Yakında taranacak karonun kendisi çizilir (MapCanvas); halka o zaman yalnız örter.
  if ((parseView(search ?? "")?.zoom ?? 0) >= 12) return null;
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-[calc(50%-80px)] size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink shadow-[0_0_0_2px_#fff,inset_0_0_0_2px_#fff] lg:left-[calc(50%-230px)] lg:top-1/2"
    >
      <span className="absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink shadow-[0_0_0_2px_#fff]" />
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
      <ScanSearch className="size-5" aria-hidden />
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

/** İmlecin (dokunmatikte harita merkezinin) koordinatı ve zoom. */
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
    <div className={cn(PANEL, "nums pointer-events-auto flex min-h-11 items-center gap-3 whitespace-nowrap pl-4 text-sm")}>
      <span className="min-w-0 truncate">
        <span className="hidden text-muted sm:inline">{cursor ? "İmleç " : "Nişan "}</span>
        {point ? formatCoords(point.lat, point.lng, 4) : "—"}
      </span>
      <span className="hidden sm:inline">
        <span className="text-muted">Zoom</span> {view ? view.zoom.toFixed(1).replace(".", ",") : "—"}
      </span>
      <IconButton label={copied ? "Kopyalandı" : "Nişanın koordinatını kopyala"} onClick={() => void copy()} disabled={!view}>
        {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      </IconButton>
      <span className="sr-only" aria-live="polite">
        {copied ? "Kopyalandı" : ""}
      </span>
    </div>
  );
}
