"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { useAuth } from "@/hooks/useAuth";
import { getApiError, getApiStatus, placeVotesApi } from "@/lib/api";
import { formatCount } from "@/lib/format";
import { loginHref } from "@/lib/site";
import type { PlaceVoteSummary, PlaceVoteValue } from "@/lib/types";
import { toast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";

const CHOICES: { value: PlaceVoteValue; label: string }[] = [
  { value: "EXPLAINED", label: "Açıklandı" },
  { value: "MYSTERY", label: "Hâlâ gizemli" },
];

/** Topluluk görüşü. Kaynaklara dayanan durumu değiştirmez; sunucu kapalıysa bunu söyler, dosya açık kalır. */
export function Vote({ placeId }: { placeId: string }) {
  const { status } = useAuth();
  const [busy, setBusy] = useState(false);
  // Anahtarda oturum var: giriş yapınca kendi oyu da okunur.
  const { data, error, mutate } = useSWR<PlaceVoteSummary>(
    status === "loading" ? null : ["yer-oyu", placeId, status],
    () => placeVotesApi.get(placeId),
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );
  const total = (data?.explained ?? 0) + (data?.mystery ?? 0);

  async function vote(value: PlaceVoteValue) {
    setBusy(true);
    try {
      const next = data?.my_vote === value ? await placeVotesApi.remove(placeId) : await placeVotesApi.put(placeId, value);
      await mutate(next, { revalidate: false });
    } catch (e) {
      toast.error("Oyunuz kaydedilemedi", { description: getApiError(e) });
      if (getApiStatus(e) === 401) void mutate();
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p className="mt-2 text-sm text-muted">Oylar şu an alınamıyor. Dosyanın kendisi bundan etkilenmez.</p>;
  const signedIn = status === "authenticated";
  return (
    <div className="mt-2.5">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Sizce bu olay açıklandı mı?">
        {CHOICES.map(({ value, label }) => {
          const mine = data?.my_vote === value;
          const count = value === "EXPLAINED" ? data?.explained : data?.mystery;
          const text = (
            <>
              {label}
              {total > 0 && <span className={cn("nums font-normal", mine ? "text-ground/80" : "text-muted")}>{formatCount(count ?? 0)}</span>}
            </>
          );
          const look = cn("press flex min-h-12 items-center justify-center gap-2 rounded-sm px-3 text-[0.9375rem] font-semibold", mine ? "bg-sea text-ground" : "bg-tint hover:bg-rule");
          return signedIn ? (
            <button key={value} type="button" aria-pressed={mine} disabled={busy || !data} onClick={() => void vote(value)} className={cn(look, "disabled:opacity-60")}>
              {text}
            </button>
          ) : (
            <Link key={value} href={loginHref(`/yer/${placeId}`)} className={look} rel="nofollow">
              {text}
            </Link>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-muted">
        {signedIn
          ? data?.my_vote
            ? "Oyunuz kayıtlı. Geri almak için aynı düğmeye yeniden basın."
            : total === 0 && data
              ? "İlk oyu siz verin."
              : ""
          : "Oy vermek için giriş yapılır."}
      </p>
    </div>
  );
}
