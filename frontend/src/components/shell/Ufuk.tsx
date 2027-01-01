import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Istif } from "@/components/istif/Istif";
import { Zemin, offsetOn } from "@/components/istif/Zemin";

const CENTER = { lat: 50.3, lng: 0.2 };
const ZOOM = 5;

/** Arşiv ve profil sayfalarının üst bölümü: kabartma, üstünde kayıtların kendi yerlerindeki istifleri. */
export function Ufuk({
  stacks = [],
  children,
  className,
}: {
  stacks?: { key: string; lat: number; lng: number; score: number; tiles: { provider: string; image_url: string }[] }[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative isolate overflow-hidden", className)}>
      <Zemin lat={CENTER.lat} lng={CENTER.lng} zoom={ZOOM} reach={{ x: 1100, y: 300 }} first className="-z-10">
        {stacks.map((s) => {
          const at = offsetOn(CENTER, ZOOM, s);
          return (
            <span key={s.key} className="absolute hidden -translate-x-1/2 -translate-y-full lg:block" style={{ left: at.x, top: at.y }}>
              <Istif tiles={s.tiles} score={s.score} size={72} />
            </span>
          );
        })}
      </Zemin>
      <div className="mx-auto max-w-page px-4 pb-8 pt-40 sm:pt-24 lg:px-10 lg:pb-12 lg:pt-32">{children}</div>
    </div>
  );
}
