import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "quiet";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-ink-soft",
  secondary: "border border-rule-strong bg-raised text-ink hover:border-ink",
  quiet: "text-ink hover:bg-rule/50",
};

/** Bağlantıya da verilebilir: iç içe <a><button> gerekmez. */
export function buttonClass(variant: Variant = "primary", className?: string): string {
  return cn(
    "type-label inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded px-4 transition-colors",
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
        "inline-flex size-11 shrink-0 items-center justify-center rounded text-ink transition-colors hover:bg-rule/50",
        "disabled:cursor-not-allowed disabled:opacity-55",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
