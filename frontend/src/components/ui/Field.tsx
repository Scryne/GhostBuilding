"use client";

import { useState, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { cn } from "@/lib/cn";

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}

export const controlClass = (invalid: boolean) =>
  cn(
    "min-h-11 w-full rounded border bg-raised px-3 text-base text-ink transition-colors placeholder:text-muted",
    invalid ? "border-error" : "border-rule-strong hover:border-ink"
  );

/** Etiketli giriş. Şifre türünde göster/gizle düğmesi kendiliğinden gelir. */
export function Field({ id, label, error, hint, type = "text", className, ref, ...rest }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="type-label mb-1.5 block">
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          type={isPassword && visible ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(controlClass(Boolean(error)), isPassword && "pr-20")}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-pressed={visible}
            aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
            className="type-label absolute inset-y-0 right-0 min-w-16 px-3 text-muted hover:text-ink"
          >
            {visible ? "Gizle" : "Göster"}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs text-error">
          {error}
        </p>
      )}
      {hint && (
        <div id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </div>
      )}
    </div>
  );
}
