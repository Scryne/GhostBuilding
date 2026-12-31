"use client";

import Link from "next/link";
import { Map as MapIcon } from "lucide-react";
import type { AnomalyDetail } from "@/lib/types";
import { useAnomalyDetail } from "@/hooks/useAnomaly";
import { Evidence } from "@/components/bulgu/Evidence";
import { buttonClass } from "@/components/ui/Button";

export default function FindingView({ initial }: { initial: AnomalyDetail }) {
  const { data, mutate } = useAnomalyDetail(initial.id, { fallbackData: initial });
  const detail = data ?? initial;
  return (
    <main id="icerik" className="mx-auto max-w-[84rem] px-4 pb-20 pt-4 sm:px-5">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/explore" className="link flex min-h-11 items-center text-sm">
          Tüm bulgular
        </Link>
        <Link href={`/?a=${detail.id}&lat=${detail.lat}&lng=${detail.lng}&z=15`} className={buttonClass("secondary")}>
          <MapIcon className="size-4" aria-hidden />
          Haritada göster
        </Link>
      </div>
      <Evidence detail={detail} layout="page" onChanged={() => void mutate()} />
    </main>
  );
}
