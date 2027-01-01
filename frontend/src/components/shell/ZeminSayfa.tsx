import type { ReactNode } from "react";
import { REFERENCE_PLACES, placeScore, placeTiles } from "@/lib/yerler";
import { Istif } from "@/components/istif/Istif";
import { Zemin } from "@/components/istif/Zemin";
import { SiteHeader } from "./SiteHeader";

/**
 * Tek kartlık sayfaların (hesap, bulunamadı, hata) gövdesi: kabartmanın üstünde levha ve yanında
 * gerçek bir yerin istifi. `placeId` yoksa karosu gelmeyen boş yaprak durur.
 */
export function ZeminSayfa({ placeId, children }: { placeId?: string; children: ReactNode }) {
  const place = REFERENCE_PLACES.find((p) => p.id === placeId);
  const at = place ?? { lat: 47.2, lng: -5.4 };
  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-night">
      <SiteHeader />
      <div className="absolute inset-y-0 left-0 right-0 -z-10 lg:left-[34%]">
        <Zemin lat={at.lat} lng={at.lng} tilt={50} turn={-24} reach={{ x: 1500, y: 1500 }} first className="!-left-[60vw] !right-0 lg:!-left-[34vw]" />
      </div>
      <div className="mx-auto grid min-h-dvh max-w-page items-center gap-6 px-4 pb-10 pt-40 sm:pt-24 lg:grid-cols-[28rem_1fr] lg:gap-16 lg:px-10 lg:pt-28">
        <main id="icerik" className="order-2 w-full max-w-[28rem] justify-self-center lg:order-1">
          {children}
        </main>
        <aside aria-label="Örnek yer" className="order-1 flex flex-col items-center gap-3 lg:order-2 lg:gap-8" aria-hidden={!place || undefined}>
          <div className="lg:hidden">
            <Istif tiles={place ? placeTiles(place) : []} score={place ? placeScore(place) : 0} size={96} />
          </div>
          <div className="hidden lg:block">
            <Istif tiles={place ? placeTiles(place) : []} score={place ? placeScore(place) : 0} size={300} />
          </div>
          {place && (
            <p className="hidden rounded-lg bg-surface px-5 py-3 text-sm shadow-float lg:block">
              <span className="font-display text-base font-bold">{place.name}</span>
              <span className="block text-muted">
                Sıra dışılık puanı {Math.round(placeScore(place))}. Karolar gerçek, referans taramasından.
              </span>
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Zeminin üstündeki levha. */
export function Levha({ title, description, children, footer }: { title: string; description?: ReactNode; children?: ReactNode; footer?: ReactNode }) {
  return (
    <div className="rounded-xl bg-surface p-6 shadow-float sm:p-9">
      <h1 className="type-title !text-[clamp(1.75rem,1.5rem+1vw,2.25rem)]">{title}</h1>
      {description && <p className="mt-3 text-muted">{description}</p>}
      {children && <div className="mt-7 space-y-5">{children}</div>}
      {footer && <div className="mt-6 text-[0.9375rem]">{footer}</div>}
    </div>
  );
}
