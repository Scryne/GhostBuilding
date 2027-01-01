"use client";

import dynamic from "next/dynamic";
import { SlidersHorizontal } from "lucide-react";
import { Credits, Reticle, ScanButton, StatusBar, ZoomControls } from "@/components/harita/MapControls";
import { Panel } from "@/components/harita/Panel";
import { SearchBox } from "@/components/harita/SearchBox";
import { MapStateProvider, useMapState } from "@/components/harita/state";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { Istif } from "@/components/istif/Istif";
import { Button, buttonClass } from "@/components/ui/Button";
import { CategoryFilter, CheckRow, ScoreFilter } from "@/components/ui/FilterControls";
import { Loading } from "@/components/ui/Mark";
import { useAnomalyStats, useMapAnomalies } from "@/hooks/useAnomaly";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { CATEGORY_ORDER } from "@/lib/domain";
import { formatCount } from "@/lib/format";
import { REFERENCE_PLACES, placeScore, placeTiles } from "@/lib/yerler";

// Kabuk sunucuda çizilir; MapLibre ayrı parça olarak yalnız tarayıcıda gelir.
const MapCanvas = dynamic(() => import("@/components/harita/MapCanvas"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center bg-night lg:pr-[29rem]">
      <Loading label="Harita yükleniyor" className="rounded-lg bg-surface px-5 py-3 shadow-float" />
    </div>
  ),
});
const ScanProgress = dynamic(() => import("@/components/harita/ScanProgress").then((m) => m.ScanProgress));

export default function MapScreen() {
  return (
    <MapStateProvider>
      <Workspace />
    </MapStateProvider>
  );
}

function Workspace() {
  const { selectedId, placeId, scanTaskId } = useMapState();
  const wide = useMediaQuery("(min-width: 1024px)");
  // Telefonda açık panel haritayı örter; arkada kalan denetimler sıraya girmez.
  const covered = !wide && (selectedId !== null || placeId !== null);

  return (
    <div className="relative h-dvh overflow-hidden">
      <div inert={covered}>
        <SiteHeader search={<SearchBox />} actions={<FilterButton />} />
      </div>
      <main id="icerik" className="absolute inset-0">
        <h1 className="sr-only">Uydu kaynakları arasındaki farkların haritası</h1>
        <section aria-label="Harita" className="absolute inset-0" inert={covered}>
          <div className="absolute inset-0 isolate">
            <MapCanvas />
          </div>
          <Reticle />
          <div className="pointer-events-none absolute inset-x-3 top-[8.75rem] flex md:top-20 flex-col items-center gap-2 lg:right-[29rem] lg:top-24">
            {scanTaskId && <ScanProgress key={scanTaskId} taskId={scanTaskId} />}
            <LimitNote />
          </div>
          <div className="pointer-events-none absolute inset-x-3 bottom-[calc(10.25rem+env(safe-area-inset-bottom))] flex flex-wrap items-end gap-2 lg:bottom-5 lg:left-5 lg:right-[29rem]">
            <div className="flex w-full items-end justify-between gap-3">
              <Legend />
              <ZoomControls className="ml-auto" />
            </div>
            <div className="flex w-full flex-wrap items-center gap-2">
              <ScanButton className="pointer-events-auto rounded-lg shadow-float" />
              <StatusBar />
              <div className="ml-auto lg:ml-0 xl:ml-auto">
                <Credits />
              </div>
            </div>
          </div>
        </section>
        <Panel />
      </main>
    </div>
  );
}

function FilterButton() {
  const { categories, toggleCategory, minScore, setMinScore, showQuiet, setShowQuiet, resetFilters } = useMapState();
  const { data: stats } = useAnomalyStats();
  const active = Number(categories.length < CATEGORY_ORDER.length) + Number(minScore > 0) + Number(!showQuiet);
  return (
    <>
      <button type="button" popoverTarget="suzgec" className={buttonClass("float", "pointer-events-auto min-h-[3.25rem] rounded-lg max-sm:px-3.5")}>
        <SlidersHorizontal className="size-5" aria-hidden />
        <span className="max-sm:sr-only">Süz</span>
        {active > 0 && (
          <span className="nums flex size-6 items-center justify-center rounded-full bg-ink text-xs text-ground">
            {active}
            <span className="sr-only"> etkin süzgeç</span>
          </span>
        )}
      </button>
      <div id="suzgec" popover="auto" className="pop inset-x-3 top-[8.75rem] space-y-6 md:top-20 p-6 sm:left-auto sm:w-96 lg:right-5 lg:top-24">
        <CategoryFilter selected={categories} onToggle={toggleCategory} stats={stats} />
        <ScoreFilter id="harita-puan" value={minScore} onChange={setMinScore} />
        <div>
          <CheckRow checked={showQuiet} onChange={() => setShowQuiet(!showQuiet)}>
            <span className="flex-1">Çizginin altında kalan referans yerleri</span>
          </CheckRow>
        </div>
        {active > 0 && (
          <Button variant="secondary" onClick={resetFilters} className="w-full">
            Süzgeçleri sıfırla
          </Button>
        )}
      </div>
    </>
  );
}

/** Sunucu bir istekte en çok 100 kayıt verir; eksik gösterilen harita bunu söyler. */
function LimitNote() {
  const state = useMapState();
  const { data } = useMapAnomalies(state.bounds, state);
  if (!data || data.pagination.total <= data.data.length) return null;
  return (
    <p role="status" className="pointer-events-auto rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-ground shadow-float">
      Bu görünümde {formatCount(data.pagination.total)} bulgu var; en yüksek puanlı {data.data.length} tanesi çizildi. Hepsi için
      yakınlaştırın.
    </p>
  );
}

/** Göstergenin anahtarı: gerçek üç yer, üç puan. */
function Legend() {
  const samples = ["paris", "ile-longue", "avord"].map((id) => REFERENCE_PLACES.find((p) => p.id === id)!);
  return (
    <div className="pointer-events-auto hidden items-end gap-5 rounded-xl bg-surface p-5 shadow-float xl:flex">
      <div className="max-w-[15rem] self-center text-sm">
        <h2 className="font-display text-base font-bold">Yaprak arası = puan</h2>
        <p className="mt-1 text-muted">
          Fark, sıradan yerlere göre ne kadar sıra dışıysa yapraklar o kadar açılır. Tesis olasılığı değildir.
        </p>
      </div>
      {samples.map((p, i) => (
        <p key={p.id} className="flex flex-col items-center gap-2 text-sm">
          <Istif tiles={placeTiles(p)} score={placeScore(p)} size={48} />
          <span className="text-center font-semibold leading-tight">
            {["Sıradan", "Çizginin altı", "Sıra dışı"][i]}
            <span className="nums block text-xs font-normal text-muted">
              {p.short}, {Math.round(placeScore(p))}
            </span>
          </span>
        </p>
      ))}
    </div>
  );
}
