import { CATEGORIES } from "@/lib/domain";
import { AnomalyCategory } from "@/lib/types";
import { cn } from "@/lib/cn";

const leaf = (y: number) => `m8 ${y} 6 3-6 3-6-3z`;
const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinejoin: "round" } as const;

/** Kategori simgesi: iki yapraklı istifin dört hali. Anlamı biçim taşır, renk değil. */
export function CategoryGlyph({ category, className }: { category: AnomalyCategory; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cn("size-5 shrink-0", className)} aria-hidden>
      {category === AnomalyCategory.CENSORED_AREA && (
        <>
          <path d={leaf(8)} fill="currentColor" />
          <path d="M8 1.500v1M5 3v1M8 4.500v1M11 3v1M8 7v.5M2.5 4.500v1M13.5 4.500v1" {...line} strokeLinecap="round" />
        </>
      )}
      {category === AnomalyCategory.IMAGE_DISCREPANCY && (
        <>
          <path d={leaf(8.5)} fill="currentColor" />
          <path d={leaf(1.5)} {...line} />
        </>
      )}
      {category === AnomalyCategory.GHOST_BUILDING && (
        <>
          <path d={leaf(8.5)} {...line} />
          <path d="M5 9.500V4l3-1.500L11 4v5.5" {...line} strokeDasharray="1.8 1.5" />
        </>
      )}
      {category === AnomalyCategory.HIDDEN_STRUCTURE && (
        <>
          <path d={leaf(8.5)} {...line} />
          <path d="M5 9.8V4l3-1.500L11 4v5.8L8 11.3z" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

export function CategoryTag({ category, className }: { category: AnomalyCategory; className?: string }) {
  return (
    <span className={cn("type-label inline-flex items-center gap-1.5", className)}>
      <CategoryGlyph category={category} />
      {CATEGORIES[category]?.label ?? category}
    </span>
  );
}
