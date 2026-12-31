"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { getApiError, getApiStatus } from "@/lib/api";
import { useAnomalyDetail } from "@/hooks/useAnomaly";
import { Evidence } from "@/components/bulgu/Evidence";
import { Button, IconButton } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { parseView, useMapState } from "./state";

/** Seçili bulgunun masası: geniş ekranda haritanın sağında, dar ekranda tam ekran. */
export function EvidenceDock({ id }: { id: string }) {
  const { select, flyTo, ready } = useMapState();
  const { data, error, isLoading, mutate } = useAnomalyDetail(id);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) select(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    };
  }, [select]);

  useEffect(() => {
    panel.current?.querySelector("[data-scroll]")?.scrollTo({ top: 0 });
  }, [id]);

  // Yalnız ?a= taşıyan bağlantı: harita bulgunun yerini bilmez, kayıt gelince gider.
  useEffect(() => {
    if (ready && data && !parseView(window.location.search)) flyTo(data.lat, data.lng, 15);
  }, [ready, data, flyTo]);

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      aria-label="Seçili bulgu"
      className="fixed inset-0 z-dock flex flex-col bg-background outline-none lg:static lg:z-auto lg:border-l lg:border-ink"
    >
      <div className="flex items-center justify-between gap-2 border-b border-rule bg-surface pl-5 pr-1">
        <Link href={`/explore/${id}`} className="link type-label flex min-h-11 items-center">
          Tam sayfada aç
        </Link>
        <IconButton label="Bulguyu kapat" onClick={() => select(null)}>
          <X className="size-5" aria-hidden />
        </IconButton>
      </div>
      <div data-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 pb-10">
        {data ? (
          <Evidence key={data.id} detail={data} layout="dock" onChanged={() => void mutate()} />
        ) : isLoading ? (
          <div role="status" className="space-y-4">
            <span className="sr-only">Bulgu yükleniyor</span>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-16" />
            <div className="grid grid-cols-2 gap-1">
              <Skeleton className="aspect-square" />
              <Skeleton className="aspect-square" />
            </div>
          </div>
        ) : error ? (
          getApiStatus(error) === 404 ? (
            <Notice
              action={
                <Button variant="secondary" onClick={() => select(null)}>
                  Haritaya dön
                </Button>
              }
            >
              Bu bulgu bulunamadı. Bağlantı eksik kopyalanmış ya da kayıt kaldırılmış olabilir.
            </Notice>
          ) : (
            <Notice
              tone="error"
              action={
                <Button variant="secondary" onClick={() => void mutate()}>
                  Yeniden dene
                </Button>
              }
            >
              {getApiError(error)}
            </Notice>
          )
        ) : null}
      </div>
    </aside>
  );
}
