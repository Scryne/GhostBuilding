"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { PanelLeft } from "lucide-react";
import { IndexPanel } from "@/components/harita/IndexPanel";
import { Reticle, ScanButton, StatusBar, ZoomControls } from "@/components/harita/MapControls";
import { SearchBox } from "@/components/harita/SearchBox";
import { MapStateProvider, useMapState } from "@/components/harita/state";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { Button } from "@/components/ui/Button";
import { Loading } from "@/components/ui/Mark";
import { Sheet } from "@/components/ui/Sheet";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";

// Kabuk sunucuda çizilir; MapLibre ayrı parça olarak yalnız tarayıcıda gelir. Bulgu masası ve
// tarama bildirimi de yalnız gerektiğinde yüklenir.
const MapCanvas = dynamic(() => import("@/components/harita/MapCanvas"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center">
      <Loading label="Harita yükleniyor" />
    </div>
  ),
});
const EvidenceDock = dynamic(() => import("@/components/harita/EvidenceDock").then((m) => m.EvidenceDock));
const ScanProgress = dynamic(() => import("@/components/harita/ScanProgress").then((m) => m.ScanProgress));

export default function MapScreen() {
  return (
    <MapStateProvider>
      <Workspace />
    </MapStateProvider>
  );
}

function Workspace() {
  const { selectedId, scanTaskId } = useMapState();
  const [sheetOpen, setSheetOpen] = useState(false);
  const wide = useMediaQuery("(min-width: 1024px)");
  const covered = selectedId !== null && !wide;

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <div inert={covered}>
        <SiteHeader>
          <SearchBox />
        </SiteHeader>
      </div>
      <main
        id="icerik"
        className={cn(
          "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]",
          // Dar masaüstünde dizin yerini haritaya bırakır; üç sütun 1280 pikselden sonra sığar.
          selectedId
            ? "lg:grid-cols-[minmax(0,1fr)_32rem] xl:grid-cols-[17.5rem_minmax(0,1fr)_minmax(26rem,38rem)]"
            : "lg:grid-cols-[17.5rem_minmax(0,1fr)]"
        )}
      >
        <h1 className="sr-only">Uydu kaynakları arasındaki farkların haritası</h1>
        <aside aria-label="Bulgular ve süzgeçler" className={cn("hidden min-h-0 overflow-y-auto border-r border-ink bg-surface", selectedId ? "xl:block" : "lg:block")}>
          <IndexPanel idPrefix="dizin" />
        </aside>
        <section aria-label="Harita" className="relative flex min-h-0 min-w-0 flex-col" inert={covered}>
          <div className="relative min-h-0 flex-1 bg-surface">
            <MapCanvas />
            <Reticle />
            <ZoomControls />
            {scanTaskId && <ScanProgress key={scanTaskId} taskId={scanTaskId} />}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex gap-2 lg:justify-center [&>*]:pointer-events-auto">
              <Button variant="secondary" onClick={() => setSheetOpen(true)} className="flex-1 border-ink lg:hidden">
                <PanelLeft className="size-4" aria-hidden />
                Bulgular
              </Button>
              <ScanButton className="flex-1 lg:flex-none" />
            </div>
          </div>
          <StatusBar />
        </section>
        {selectedId && <EvidenceDock id={selectedId} />}
      </main>
      {sheetOpen && !wide && (
        <Sheet title="Bulgular ve katmanlar" onClose={() => setSheetOpen(false)}>
          <IndexPanel idPrefix="cekmece" onPick={() => setSheetOpen(false)} />
        </Sheet>
      )}
    </div>
  );
}
