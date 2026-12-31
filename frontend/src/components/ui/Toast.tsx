"use client";

import hotToast, { Toaster } from "react-hot-toast";
import { X } from "lucide-react";
import { Notice } from "./Notice";

type Options = { description?: string };

function show(tone: "error" | "info" | "success", title: string, options: Options = {}) {
  return hotToast.custom(
    (t) => (
      <div className={t.visible ? "w-[min(24rem,calc(100vw-1.5rem))]" : "invisible"}>
        <Notice
          tone={tone}
          className="border border-l-2 border-ink"
          action={
            <button type="button" aria-label="Bildirimi kapat" onClick={() => hotToast.dismiss(t.id)} className="-my-2 -mr-2 p-3">
              <X className="size-4" aria-hidden />
            </button>
          }
        >
          <p className="font-semibold">{title}</p>
          {options.description && <p>{options.description}</p>}
        </Notice>
      </div>
    ),
    // Hata okunacak kadar kalır; aynı ileti üst üste yığılmaz.
    { id: `${tone}:${title}`, duration: tone === "error" ? 9_000 : 5_000 }
  );
}

export const toast = {
  success: (title: string, options?: Options) => show("success", title, options),
  info: (title: string, options?: Options) => show("info", title, options),
  error: (title: string, options?: Options) => show("error", title, options),
};

export function ToastProvider() {
  // Üst çubuğun altında: altta haritanın tarama düğmesini, sağda bulgunun kapat düğmesini örterdi.
  return <Toaster position="top-center" gutter={8} containerStyle={{ top: 68 }} />;
}
