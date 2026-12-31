"use client";

import type { AnomalyDetail } from "@/lib/types";
import { useAnomalyDetail } from "@/hooks/useAnomaly";
import { Evidence } from "@/components/bulgu/Evidence";

export default function FindingView({ initial }: { initial: AnomalyDetail }) {
  const { data, mutate } = useAnomalyDetail(initial.id, { fallbackData: initial });
  return (
    <main id="icerik">
      <Evidence detail={data ?? initial} layout="page" onChanged={() => void mutate()} />
    </main>
  );
}
