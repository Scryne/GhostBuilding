import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { WORLD_MAX, hasRelief } from "@/components/harita/kabartma";

const TILE = 512;

/** Zemin ortasına göre bir yerin konumu (piksel, eğilmeden önce). */
export function offsetOn(center: { lat: number; lng: number }, zoom: number, at: { lat: number; lng: number }) {
  const a = world(at, zoom);
  const b = world(center, zoom);
  return { x: a.x - b.x, y: a.y - b.y };
}

function world({ lat, lng }: { lat: number; lng: number }, zoom: number) {
  const n = 2 ** zoom * TILE;
  const p = (lat * Math.PI) / 180;
  return { x: ((lng + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan(p)) / Math.PI) / 2) * n };
}

/**
 * Hazır kabartmadan kesilmiş, istenirse eğik zemin. WebGL istemez; harita açılmayan sayfalar da aynı
 * yeryüzünün üstünde durur. `reach` ortadan dışarı kaç piksel döşeneceğidir.
 */
export function Zemin({
  lat,
  lng,
  zoom: wanted = 6,
  tilt = 0,
  turn = 0,
  reach = { x: 700, y: 500 },
  first = false,
  className,
  children,
}: {
  lat: number;
  lng: number;
  zoom?: number;
  tilt?: number;
  turn?: number;
  reach?: { x: number; y: number };
  /** İlk ekranın zemini: telefonda görünmeyen uzak karolar hiç inmez, ortadakiler sıra beklemez. */
  first?: boolean;
  className?: string;
  /** Zeminle birlikte eğilen katman (izler). */
  children?: ReactNode;
}) {
  // Kutuyu boşluksuz dolduran en ayrıntılı zoom seçilir; Avrupa dışında bu dünya kabartmasıdır.
  const grid = (z: number) => {
    const c = world({ lat, lng }, z);
    const range = (at: number, r: number) => {
      const from = Math.floor((at - r) / TILE);
      return Array.from({ length: Math.floor((at + r) / TILE) - from + 1 }, (_, i) => from + i);
    };
    return { z, c, tiles: range(c.y, reach.y).flatMap((y) => range(c.x, reach.x).map((x) => ({ x, y }))) };
  };
  let { z: zoom, c, tiles } = grid(wanted);
  while (zoom > WORLD_MAX && !tiles.every((t) => hasRelief(zoom, t.x, t.y))) ({ z: zoom, c, tiles } = grid(zoom - 1));
  const n = 2 ** zoom;
  // Eğik zeminde bakana 900 pikselden yakın karo ekranın altında, hatta kameranın arkasında kalır.
  const [sin, cos] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
  const ahead = (t: { x: number; y: number }) =>
    Math.min(...[0, 1].flatMap((i) => [0, 1].map((j) => ((t.x + i) * TILE - c.x) * sin + ((t.y + j) * TILE - c.y) * cos))) < 900;
  tiles = tiles.filter((t) => t.y >= 0 && t.y < n && (!tilt || ahead(t)));
  const within = (r: number) => (t: { x: number; y: number }) =>
    t.x * TILE < c.x + r && (t.x + 1) * TILE > c.x - r && t.y * TILE < c.y + r && (t.y + 1) * TILE > c.y - r;
  const [centre, phone] = [within(200), within(tilt ? 1250 : 750)];
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden bg-night", className)}>
      <div className="absolute left-1/2 top-1/2 size-0" style={{ transform: tilt || turn ? `perspective(1400px) rotateX(${tilt}deg) rotateZ(${turn}deg)` : undefined }}>
        {tiles.map(({ x, y }) => (
          // Kabartma karosu depodan gelir, küçüktür ve zaten webp'dir: görsel iyileştiriciden geçmesi gerekmez.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${x}/${y}`}
            src={`/kabartma/${zoom}/${((x % n) + n) % n}/${y}.webp`}
            alt=""
            width={TILE}
            height={TILE}
            loading={first && centre({ x, y }) ? "eager" : "lazy"}
            decoding="async"
            // Zemin süstür: yazıdan önce inmez, bağlantı önden getirilirken de istenmez.
            fetchPriority="low"
            className={cn("absolute max-w-none", first && !phone({ x, y }) && "max-sm:hidden")}
            style={{ left: x * TILE - c.x, top: y * TILE - c.y }}
          />
        ))}
        {/* Kabartma aydınlık üretilmiştir; karartma izlerin altında kalır. */}
        <span className="absolute -inset-[2400px] bg-[#0a1316]/70" />
        {children}
      </div>
    </div>
  );
}
