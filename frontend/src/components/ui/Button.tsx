import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "quiet" | "float";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-ground hover:bg-deep",
  secondary: "bg-tint text-ink hover:bg-rule",
  quiet: "text-ink hover:bg-tint",
  /** Haritanın üstünde yüzen düğme. */
  float: "bg-surface text-ink shadow-float hover:bg-tint",
};

/** Bağlantıya da verilebilir: iç içe <a><button> gerekmez. */
export function buttonClass(variant: Variant = "primary", className?: string): string {
  return cn(
    "press inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-[0.9375rem] font-semibold",
    "disabled:cursor-not-allowed disabled:opacity-55",
    VARIANTS[variant],
    className
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  /** İşlem sürerken düğme kilitlenir ve metni değişir. */
  busy?: boolean;
  busyLabel?: string;
}

export function Button({ variant, busy = false, busyLabel, className, children, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={buttonClass(variant, className)} {...rest}>
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "press inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink hover:bg-tint",
        "disabled:cursor-not-allowed disabled:opacity-55",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
