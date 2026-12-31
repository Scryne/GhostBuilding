"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ChevronUp, X } from "lucide-react";
import { getApiError, getApiStatus } from "@/lib/api";
import { providerMeta } from "@/lib/domain";
import { formatCoords, formatCount } from "@/lib/format";
import { placeById, placeScore, placeTiles, quietSentence, type ReferencePlace } from "@/lib/yerler";
import { cn } from "@/lib/cn";
import { useAnomalyDetail } from "@/hooks/useAnomaly";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { Evidence, ScoreBlock, creditsFor } from "@/components/bulgu/Evidence";
import { KiyasSeridi } from "@/components/bulgu/KiyasSeridi";
import { Row, Rows, Section } from "@/components/bulgu/Section";
import { Sahne } from "@/components/sahne/Sahne";
import { Button, IconButton } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { IndexPanel } from "./IndexPanel";
import { parseView, useMapState } from "./state";

/**
 * Haritanın üstündeki tek panel: liste, seçili bulgu ya da seçili referans yeri. Geniş ekranda sağda
 * durur; telefonda alttan gelen iki kademeli çekmecedir.
 */
export function Panel() {
  const { selectedId, placeId, select } = useMapState();
  const wide = useMediaQuery("(min-width: 1024px)");
  const [raised, setRaised] = useState(false);
  const place = placeById(placeId);
  const key = selectedId ?? place?.id ?? null;
  const open = wide || raised || key !== null;
  const panel = useRef<HTMLElement>(null);
  const grab = useRef<number | null>(null);

  // Seçim açılınca odak panele geçer, kapanınca açan düğmeye döner; Escape kapatır.
  useEffect(() => {
    const root = panel.current;
    if (key === null) return;
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    panel.current?.querySelector("[data-scroll]")?.scrollTo({ top: 0 });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open], :popover-open")) select(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
      // Listeden açıldıysa satır panelle birlikte yeniden çizilmiştir.
      else root?.querySelector<HTMLElement>(`[data-kayit="${CSS.escape(key)}"]`)?.focus();
    };
  }, [key, select]);

  const release = (e: PointerEvent) => {
    if (grab.current === null) return;
    const moved = e.clientY - grab.current;
    grab.current = null;
    if (moved < -30) setRaised(true);
    else if (moved > 30) {
      setRaised(false);
      if (key !== null) select(null);
    }
  };

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      aria-label={selectedId ? "Seçili bulgu" : place ? "Seçili referans yeri" : "Bulgular"}
      className={cn(
        "pointer-events-auto fixed inset-x-0 bottom-0 z-dock flex h-[86dvh] flex-col overflow-hidden rounded-t-xl bg-surface shadow-float outline-none",
        "transition-transform duration-300 ease-drawer lg:absolute lg:inset-auto lg:bottom-5 lg:right-5 lg:top-24 lg:h-auto lg:w-[26.5rem] lg:translate-y-0 lg:rounded-xl",
        !open && "translate-y-[calc(100%-9.5rem-env(safe-area-inset-bottom))]"
      )}
    >
      <div
        className="touch-none lg:hidden"
        onPointerDown={(e) => {
          grab.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={release}
        onPointerCancel={() => {
          grab.current = null;
        }}
      >
        <span aria-hidden className="mx-auto mt-2 block h-1.5 w-11 rounded-full bg-rule" />
      </div>
      {key !== null ? (
        <>
          <div className="flex items-center justify-between gap-2 py-1 pl-6 pr-2">
            {selectedId ? (
              <Link href={`/explore/${selectedId}`} className="link type-label flex min-h-11 items-center">
                Tam sayfada aç
              </Link>
            ) : (
              <span className="type-label">Referans yeri</span>
            )}
            <IconButton label={selectedId ? "Bulguyu kapat" : "Referans yerini kapat"} onClick={() => select(null)}>
              <X className="size-5" aria-hidden />
            </IconButton>
          </div>
          <Body tight>{selectedId ? <Finding id={selectedId} /> : place && <Quiet key={place.id} place={place} />}</Body>
        </>
      ) : (
        <>
          <button
            type="button"
            aria-expanded={raised}
            onClick={() => setRaised((r) => !r)}
            className="press absolute right-3 top-3 z-10 inline-flex size-11 items-center justify-center rounded-md hover:bg-tint lg:hidden"
            aria-label={raised ? "Listeyi indir" : "Listeyi aç"}
          >
            <ChevronUp className={cn("size-5 transition-transform", raised && "rotate-180")} aria-hidden />
          </button>
          <Body inert={!open}>
            <IndexPanel onPick={() => setRaised(false)} />
          </Body>
        </>
      )}
    </aside>
  );
}

function Body({ children, inert, tight }: { children: ReactNode; inert?: boolean; tight?: boolean }) {
  return (
    <div
      data-scroll
      inert={inert}
      className={cn("min-h-0 flex-1 overscroll-contain px-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] ", tight ? "pt-1" : "pt-3 lg:pt-6", inert ? "overflow-hidden" : "overflow-y-auto")}
    >
      {children}
    </div>
  );
}

function Finding({ id }: { id: string }) {
  const { select, flyTo, ready } = useMapState();
  const { data, error, isLoading, mutate } = useAnomalyDetail(id);

  // Yalnız ?a= taşıyan bağlantı: harita bulgunun yerini bilmez, kayıt gelince gider.
  useEffect(() => {
    if (ready && data && !parseView(window.location.search)) flyTo(data.lat, data.lng, 15);
  }, [ready, data, flyTo]);

  if (data) return <Evidence key={data.id} detail={data} layout="dock" onChanged={() => void mutate()} />;
  if (isLoading || !error)
    return (
      <div role="status" className="space-y-4">
        <span className="sr-only">Bulgu yükleniyor</span>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-16" />
        <Skeleton className="h-80 rounded-lg" />
      </div>
    );
  return getApiStatus(error) === 404 ? (
    <Notice
      action={
        <Button variant="secondary" onClick={() => select(null)}>
          Haritaya dön
        </Button>
      }
    >
      Bu bulgu bulunamadı. Bağlantı eksik kopyalanmış ya da kayıt kaldırılmış olabilir.
    </Notice>
  ) : (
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
  );
}

/** Çizginin altında kalan referans yeri: kaydı yoktur, ölçümü ve karoları saklıdır. */
function Quiet({ place }: { place: ReferencePlace }) {
  const tiles = placeTiles(place);
  const frames = tiles.map((t) => {
    const p = providerMeta(t.provider);
    return { key: t.provider, label: p.label, short: p.short, src: t.image_url, alt: `${p.label} karosu, ${place.name}` };
  });
  return (
    <div className="space-y-10">
      <div>
        <p className="text-sm text-muted">{place.kind === "kontrol" ? "Kontrol yeri" : "Bilinen tesis"}, kayıt açılmadı</p>
        <h2 className="type-title mt-2">{place.name}</h2>
        <p className="mt-2">{quietSentence(place)}</p>
      </div>
      <Sahne layout="dock" frames={frames} score={placeScore(place)} place={place} credits={creditsFor(place.providers)} />
      <ScoreBlock score={placeScore(place)} />
      <KiyasSeridi
        id={`kiyas-${place.id}`}
        name={place.short}
        tiles={tiles}
        score={placeScore(place)}
        values={{ diff: place.rawDiff, blur: place.rawBlur }}
        first={place.blur > place.diff ? "blur" : "diff"}
        dense
      />
      <Section id={`kunye-${place.id}`} title="Künye">
        <Rows>
          <Row label="Koordinat">{formatCoords(place.lat, place.lng)}</Row>
          <Row label="Karo">
            z16 / {place.x} / {place.y}
          </Row>
          <Row label="OSM binası">{formatCount(place.osm)}</Row>
          <Row label="Microsoft izi">{formatCount(place.ml)}</Row>
        </Rows>
        <p className="mt-4 text-sm text-muted">
          Referans taramasının kayıtlı ölçümüdür. Kaydı olmadığı için oy verilemez; güncel karoları görmek için bu noktayı tarayın.
        </p>
      </Section>
    </div>
  );
}
