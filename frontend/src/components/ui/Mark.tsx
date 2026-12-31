import { cn } from "@/lib/cn";

/** Ürünün işareti: aynı yerin üç kaynağı, araları açılmış. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden>
      <path d="m16 16.500 13 6.200L16 29 3 22.700z" fill="#0F6F83" />
      <path d="m16 9.800 13 6.200-13 6.300L3 16z" fill="#E9B54A" />
      <path d="m16 3 13 6.200-13 6.300L3 9.200z" fill="#F0532C" />
    </svg>
  );
}

export function Loading({ label = "Yükleniyor", className }: { label?: string; className?: string }) {
  const leaf = (fill: string, y: number, open: string) => (
    <path d={`m12 ${y} 9 4.300-9 4.300-9-4.300z`} fill={fill} className="kapan" style={{ "--ac": open } as React.CSSProperties} />
  );
  return (
    <div role="status" className={cn("flex items-center gap-3 text-sm font-medium", className)}>
      <svg viewBox="0 0 24 24" className="size-7 shrink-0 overflow-visible" aria-hidden>
        {leaf("#0F6F83", 9, "4px")}
        {leaf("#E9B54A", 7.5, "0px")}
        {leaf("#F0532C", 6, "-4px")}
      </svg>
      {label}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-rule/60", className)} aria-hidden />;
}
