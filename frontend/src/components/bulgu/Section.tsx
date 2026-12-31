import type { ReactNode } from "react";

export function Section({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-ink pt-3">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 id={id} className="text-title font-semibold">
          {title}
        </h2>
        {aside && <span className="type-data shrink-0 text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <dl className="divide-y divide-rule border-y border-rule text-sm">{children}</dl>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
