import { cn } from "@/lib/cn";

/** Ürünün işareti: aynı karonun iki kaynağı arasındaki kayma. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-6 shrink-0", className)} aria-hidden>
      <rect x="2" y="2" width="14" height="14" fill="#12171A" />
      <rect x="8.75" y="8.75" width="12.5" height="12.5" fill="none" stroke="#B0105F" strokeWidth="1.5" />
    </svg>
  );
}

export function Loading({ label = "Yükleniyor", className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn("flex items-center gap-3 text-sm text-muted", className)}>
      <span className="relative block size-5" aria-hidden>
        <span className="absolute left-0 top-0 size-3.5 bg-ink" />
        <span className="kayma absolute left-0 top-0 size-3.5 border-[1.5px] border-mark" />
      </span>
      {label}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse bg-rule/60", className)} aria-hidden />;
}
