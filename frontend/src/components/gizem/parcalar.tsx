"use client";

import { useState } from "react";
import {
  Building2,
  CircleDotDashed,
  Fish,
  Ghost,
  MapPinOff,
  MoonStar,
  Orbit,
  Pyramid,
  Ship,
  Waypoints,
  type LucideIcon,
} from "lucide-react";
import { KINDS, photoFallback, photoUrl, subtitle, type Kind, type Place } from "@/lib/gizem";

export const KIND_ICONS: Record<Kind, LucideIcon> = {
  perili: Ghost,
  ufo: Orbit,
  kayip: Ship,
  yaratik: Fish,
  terk: Building2,
  "hayalet-ada": MapPinOff,
  sekil: Waypoints,
  tas: Pyramid,
  krater: CircleDotDashed,
  gizem: MoonStar,
};

export function KindIcon({ kind, className }: { kind: Kind; className?: string }) {
  const Icon = KIND_ICONS[kind];
  return <Icon className={className} style={{ color: KINDS[kind].color }} aria-hidden />;
}

/** Commons fotoğrafı: küçük kopya yoksa özgünü, o da yoksa türün simgesi. */
export function Photo({ place, size, className }: { place: Place; size: "kucuk" | "buyuk"; className?: string }) {
  const [attempt, setAttempt] = useState(0);
  const src = attempt === 0 ? photoUrl(place, size) : attempt === 1 ? photoFallback(place) : null;
  if (!place.foto || !src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Commons kendi küçük kopyasını verir; ikinci kez sıkıştırılmaz
    <img
      // Kimliksiz istek: Wikimedia ziyaretçiye çerez bırakamaz. Özgün dosyanın yönlendirmesi bunu desteklemez.
      crossOrigin={attempt === 0 ? "anonymous" : undefined}
      fetchPriority={size === "buyuk" ? "high" : "auto"}
      src={src}
      alt={size === "buyuk" ? place.ad : ""}
      loading={size === "kucuk" ? "lazy" : "eager"}
      decoding="async"
      onError={() => setAttempt((n) => n + 1)}
      className={className}
    />
  );
}

export function PlaceRow({ place, note, onOpen }: { place: Place; note?: string; onOpen: (place: Place) => void }) {
  return (
    <a
      href={`/yer/${place.id}`}
      data-yer={place.id}
      onClick={(e) => {
        // Yeni sekme isteği bağlantının kendi işidir.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onOpen(place);
      }}
      className="group grid w-full grid-cols-[4.75rem_1fr] items-center gap-3.5 rounded-sm px-2 py-2.5 text-left hover:bg-tint"
    >
      <span className="relative grid h-16 w-[4.75rem] place-items-center overflow-hidden rounded-sm bg-rule">
        <KindIcon kind={place.tur} className="size-6" />
        <Photo place={place} size="kucuk" className="absolute inset-0 size-full object-cover" />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold leading-snug">{place.ad}</span>
        {place.baslik && <span className="mt-0.5 block text-sm leading-snug">{place.baslik}</span>}
        <span className="mt-0.5 block text-sm leading-snug text-muted">{note ?? subtitle(place)}</span>
      </span>
    </a>
  );
}
