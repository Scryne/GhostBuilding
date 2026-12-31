import { byProvider, providerMeta } from "@/lib/domain";
import type { AnomalyListItem } from "@/lib/types";
import { cn } from "@/lib/cn";
import { Tile } from "./Tile";

/** Kontak baskı: aynı yerin bütün kaynaklardaki karoları yan yana, küçük. */
export function TileStrip({
  tiles,
  sizes,
  captions = false,
  className,
}: {
  tiles: AnomalyListItem["tiles"];
  sizes: string;
  captions?: boolean;
  className?: string;
}) {
  const frames = byProvider(tiles ?? []);
  if (frames.length === 0) return <span className={cn("hatch block h-10", className)} />;
  return (
    <span className={cn("grid grid-cols-3 gap-0.5", className)}>
      {frames.map((t) => {
        const p = providerMeta(t.provider);
        return (
          <span key={t.provider} className="block min-w-0">
            <span className="relative block aspect-square overflow-hidden bg-ink">
              <Tile src={t.image_url} alt={captions ? `${p.short} karosu` : ""} sizes={sizes} />
            </span>
            {captions && <span className="mt-1 block truncate text-xs text-muted">{p.short}</span>}
          </span>
        );
      })}
    </span>
  );
}
