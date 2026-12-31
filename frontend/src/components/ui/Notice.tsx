import type { ReactNode } from "react";
import { CheckCircle2, CircleAlert, Info } from "lucide-react";
import { cn } from "@/lib/cn";

type Tone = "error" | "info" | "success";
const ICONS = { error: CircleAlert, info: Info, success: CheckCircle2 };

/** Durum bildirimi. Hata anında okunur (alert), diğerleri sırasını bekler (status). */
export function Notice({
  tone = "info",
  children,
  action,
  id,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  action?: ReactNode;
  id?: string;
  className?: string;
}) {
  const Icon = ICONS[tone];
  return (
    <div
      id={id}
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-start gap-x-3 gap-y-2 rounded-md px-4 py-3 text-sm",
        tone === "error" ? "bg-[#FBE6DF] text-error" : "bg-tint text-ink",
        className
      )}
    >
      <Icon className="mt-0.5 size-[1.125rem] shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 basis-40 space-y-1">{children}</div>
      {action}
    </div>
  );
}
