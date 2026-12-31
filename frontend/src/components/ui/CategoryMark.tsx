import { CATEGORIES } from "@/lib/domain";
import { AnomalyCategory } from "@/lib/types";
import { cn } from "@/lib/cn";

/**
 * Kategori simgesi. Biçim anlamı taşır (bulanık karo, kaymış iki karo, kesik çizgi, örtülü
 * karo); renk yalnız destekler. Haritadaki işaretler de aynı biçimdir (harita/marker.ts).
 */
export function CategoryGlyph({ category, className }: { category: AnomalyCategory; className?: string }) {
  const c = CATEGORIES[category]?.hex ?? "#12171A";
  return (
    <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", className)} aria-hidden>
      {category === AnomalyCategory.CENSORED_AREA && (
        <>
          <rect x="1.75" y="1.75" width="12.5" height="12.5" fill="none" stroke={c} strokeWidth="1.5" />
          <path d="M4 4h4v4H4zM8 8h4v4H8z" fill={c} />
        </>
      )}
      {category === AnomalyCategory.IMAGE_DISCREPANCY && (
        <>
          <rect x="1" y="1" width="9" height="9" fill={c} />
          <rect x="6.75" y="6.75" width="7.5" height="7.5" fill="none" stroke={c} strokeWidth="1.5" />
        </>
      )}
      {category === AnomalyCategory.GHOST_BUILDING && (
        <rect x="2" y="2" width="12" height="12" fill="none" stroke={c} strokeWidth="1.75" strokeDasharray="3 2" />
      )}
      {category === AnomalyCategory.HIDDEN_STRUCTURE && (
        <>
          <rect x="1.75" y="1.75" width="12.5" height="12.5" fill="none" stroke={c} strokeWidth="1.5" />
          <path d="M2 14 14 2v12z" fill={c} />
        </>
      )}
    </svg>
  );
}

export function CategoryTag({ category, className }: { category: AnomalyCategory; className?: string }) {
  const meta = CATEGORIES[category];
  return (
    <span className={cn("type-label inline-flex items-center gap-1.5", className)} style={{ color: meta?.hex }}>
      <CategoryGlyph category={category} className="size-3.5" />
      {meta?.label ?? category}
    </span>
  );
}
