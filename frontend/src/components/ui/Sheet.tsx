"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "./Button";

/**
 * Ekranı örten çekmece. Tarayıcının <dialog>'u kullanılır: odak içeride kalır, Escape kapatır,
 * kapanınca odak açan düğmeye döner, arkadaki sayfa okunmaz.
 */
export function Sheet({
  title,
  side = "bottom",
  onClose,
  children,
}: {
  title: string;
  side?: "bottom" | "left";
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.documentElement.style.overflow = overflow;
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "sheet fixed overscroll-contain",
        side === "bottom" ? "inset-x-0 bottom-0 top-auto h-[80dvh] w-full" : "inset-y-0 left-0 h-dvh w-[min(22rem,88vw)]"
      )}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-rule py-1 pl-4 pr-1">
          <h2 className="type-label">{title}</h2>
          <IconButton label="Kapat" onClick={onClose}>
            <X className="size-5" aria-hidden />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">{children}</div>
      </div>
    </dialog>
  );
}
