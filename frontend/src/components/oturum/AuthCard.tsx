import type { ReactNode } from "react";

/** Hesap sayfalarının ortak gövdesi: başlık, kısa açıklama, form ve altta diğer yol. */
export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="border-t-2 border-ink bg-surface p-5 sm:p-8">
      <h1 className="text-[1.75rem] font-semibold leading-[1.1] tracking-tight">{title}</h1>
      {description && <p className="mt-2 text-muted">{description}</p>}
      {children && <div className="mt-6 space-y-5">{children}</div>}
      {footer && <div className="mt-6 border-t border-rule pt-4 text-sm">{footer}</div>}
    </div>
  );
}
