import { byProvider } from "@/lib/domain";
import { cn } from "@/lib/cn";
import { TILT, TURN, stackBox } from "./geometri";
import { Tile } from "./Tile";

/**
 * Bir yerin uydu karoları, üst üste. Yaprakların arası puan kadardır. Süs değil gösterge olduğu için
 * yanında her zaman puanı ya da durumu söyleyen metin bulunur; kendisi ekran okuyucuya kapalıdır.
 */
export function Istif({
  tiles,
  score,
  size,
  className,
  leafClassName,
}: {
  tiles: { provider: string; image_url: string }[];
  score: number;
  /** Yaprağın kenarı, piksel. */
  size: number;
  className?: string;
  leafClassName?: string;
}) {
  const leaves = byProvider(tiles);
  const count = Math.max(1, leaves.length);
  const { width, height, gap } = stackBox(size, count, score);
  const place = (i: number): React.CSSProperties => ({
    width: size,
    height: size,
    left: "50%",
    top: "50%",
    transform: `translate(-50%,-50%) rotateX(${TILT}deg) rotateZ(${TURN}deg) translateZ(${((i - (count - 1) / 2) * gap).toFixed(1)}px)`,
  });
  return (
    <span aria-hidden className={cn("relative block shrink-0", className)} style={{ width: Math.round(width), height: Math.round(height) }}>
      {leaves.length === 0 && <span className="leaf leaf-base hatch" style={place(0)} />}
      {leaves.map((t, i) => (
        <span key={t.provider} className={cn("leaf overflow-hidden", i === 0 && "leaf-base", leafClassName)} style={place(i)}>
          <Tile src={t.image_url} alt="" sizes={`${Math.round(size)}px`} small />
        </span>
      ))}
    </span>
  );
}
