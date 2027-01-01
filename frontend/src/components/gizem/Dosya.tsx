"use client";

import { useEffect, useRef } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { KINDS, KIND_NOTE, STATES, nearest, photoCredit, subtitle, type Place, type PlaceFile } from "@/lib/gizem";
import { formatCount } from "@/lib/format";
import { useWikiSummary } from "@/hooks/useGizem";
import { cn } from "@/lib/cn";
import { Vote } from "./Oy";
import { KindIcon, Photo, PlaceRow } from "./parcalar";

const HEADING = "mb-1 mt-6 text-base font-bold";
const SOURCE = "link inline-flex min-h-9 items-center gap-1.5";

export function PlaceFilePanel({
  place,
  file,
  failed,
  places,
  onOpen,
  onClose,
}: {
  place: Place;
  file: PlaceFile | undefined;
  failed: boolean;
  places: readonly Place[];
  onOpen: (place: Place) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const first = useRef(true);
  const written = Boolean(place.baslik);
  const summary = useWikiSummary(!written && file ? file.kaynak : null);
  const near = nearest(places, place, 4, place.id);

  // Dosya değişince okuma baştan başlar; sayfa adresiyle gelindiyse odak çalınmaz.
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
    if (!first.current) ref.current?.focus({ preventScroll: true });
    first.current = false;
  }, [place.id]);

  return (
    <article ref={ref} tabIndex={-1} aria-labelledby="yer-adi" className="dosya absolute inset-0 overflow-y-auto overscroll-contain bg-surface outline-none">
      <div className={cn("relative bg-tint", place.foto ? "h-48 lg:h-[17rem]" : "h-[4.75rem]")}>
        <button type="button" onClick={onClose} className="press absolute left-4 top-4 z-10 flex min-h-11 items-center gap-1.5 rounded-full bg-surface/90 pl-3 pr-4 text-[0.9375rem] font-semibold hover:bg-tint">
          <ArrowLeft className="size-[1.125rem]" aria-hidden />
          Listeye dön
        </button>
        <Photo key={place.id} place={place} size="buyuk" className="size-full object-cover" />
      </div>
      <div className="px-4 pb-10 pt-5 lg:px-6">
        <p className="flex items-center gap-2 text-[0.9375rem] text-muted">
          <KindIcon kind={place.tur} className="size-[1.125rem] shrink-0" />
          {subtitle(place)}
        </p>
        <h1 id="yer-adi" className="mt-2 text-balance text-[1.75rem] font-bold leading-[1.1] tracking-[-0.03em] [overflow-wrap:anywhere] lg:text-[1.9375rem]">
          {place.ad}
        </h1>
        {written ? (
          <>
            <p className="mt-1.5 text-[1.1875rem] font-medium leading-snug text-sea">{place.baslik}</p>
            <p className={cn("mt-3 inline-block rounded-[6px] px-2.5 py-0.5 text-sm font-semibold", place.durum === 2 ? "bg-sea text-ground" : "bg-rule")}>
              {STATES[place.durum ?? 1]}
            </p>
            {file ? (
              <>
                {file.anlatilan && (
                  <>
                    <h2 className={HEADING}>Anlatılan</h2>
                    <p>{file.anlatilan}</p>
                  </>
                )}
                <h2 className={HEADING}>Bilinen</h2>
                <p>{file.bilinen}</p>
              </>
            ) : (
              <p role="status" className="mt-6 text-muted">
                {failed ? "Dosyanın metni alınamadı. Bağlantınızı kontrol edip sayfayı yenileyin." : "Dosya açılıyor…"}
              </p>
            )}
          </>
        ) : (
          <div className="mt-4 space-y-3">
            <p>{summary.data?.extract ?? KIND_NOTE[place.tur]}</p>
            {!summary.data && !summary.isLoading && <p className="text-muted">Ayrıntılı dosyası henüz yazılmadı. Uydudan bakabilir, kaynağını okuyabilirsiniz.</p>}
          </div>
        )}
        {place.yaklasik && <p className="mt-4 text-sm text-muted">Haritadaki nokta yaklaşıktır; kesin yer bilinmiyor ya da bir bölgeyi gösteriyor.</p>}

        <h2 className={HEADING}>Sizce?</h2>
        <Vote key={place.id} placeId={place.id} />

        <h2 className={HEADING}>Kaynak</h2>
        <ul>
          {file && (
            <li>
              <a href={file.kaynak} target="_blank" rel="noreferrer" className={SOURCE}>
                {file.kaynak.includes("//tr.") ? "Vikipedi’de oku" : "Vikipedi’de oku (İngilizce)"}
                <ExternalLink className="size-4" aria-hidden />
              </a>
            </li>
          )}
          {place.foto && (
            <li>
              <a href={photoCredit(place)} target="_blank" rel="noreferrer" className={SOURCE}>
                Fotoğraf: Wikimedia Commons
                <ExternalLink className="size-4" aria-hidden />
              </a>
            </li>
          )}
        </ul>

        {near.length > 0 && (
          <>
            <h2 className={HEADING}>Yakınındaki gizemler</h2>
            <ul className="-mx-2">
              {near.map(({ place: p, km }) => (
                <li key={p.id}>
                  <PlaceRow place={p} onOpen={onOpen} note={`${km < 1 ? "1 km’den yakın" : `${formatCount(Math.round(km))} km`}, ${KINDS[p.tur].one.toLocaleLowerCase("tr")}`} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </article>
  );
}
