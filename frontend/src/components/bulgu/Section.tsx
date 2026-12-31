import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Kanıtın bir bölümü. Kart değildir: sayfada tam genişlik bandın, panelde akışın parçasıdır. */
export function Section({
  id,
  title,
  aside,
  children,
  className,
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("scroll-mt-6", className)}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="type-title">
          {title}
        </h2>
        {aside && <span className="nums shrink-0 text-sm text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <dl className="space-y-2.5 text-[0.9375rem]">{children}</dl>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="nums min-w-0 break-words font-medium">{children}</dd>
    </div>
  );
}
