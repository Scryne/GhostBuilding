"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import useSWR, { mutate as mutateGlobal } from "swr";
import { BadgeCheck } from "lucide-react";
import { authApi, getApiError, verificationApi } from "@/lib/api";
import { VOTES, VOTE_ORDER } from "@/lib/domain";
import { formatRelativeTime } from "@/lib/format";
import { loginHref } from "@/lib/site";
import { useIdle } from "@/hooks/useIdle";
import { cn } from "@/lib/cn";
import { useAuth } from "@/hooks/useAuth";
import { VerificationVote, type VerificationSummary } from "@/lib/types";
import { Button, buttonClass } from "@/components/ui/Button";
import { controlClass } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { Section } from "./Section";

const COMMENT_MAX = 2000;

export function Community({ anomalyId, onVoted }: { anomalyId: string; onVoted: () => void }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const idle = useIdle();
  const { data: summary, error, mutate } = useSWR<VerificationSummary>(idle ? ["verification-summary", anomalyId] : null, () =>
    verificationApi.getSummary(anomalyId)
  );
  // Özet yalnız ilk sayfayı taşır; kullanıcının eski oyu orada olmayabilir.
  const { data: mine } = useSWR(isAuthenticated ? ["my-verifications", user?.id, 100] : null, () =>
    authApi.getMyVerifications(100)
  );
  const previous =
    summary?.verifications.find((v) => v.user_id === user?.id) ?? mine?.find((v) => v.anomaly_id === anomalyId) ?? null;

  const refresh = async () => {
    await Promise.all([mutate(), mutateGlobal((key) => Array.isArray(key) && key[0] === "my-verifications")]);
    onVoted();
  };

  return (
    <Section id={`topluluk-${anomalyId}`} title="Topluluk ne diyor" aside={summary ? `${summary.total_votes} oy` : undefined}>
      <div className="space-y-5">
        {error && !summary ? (
          <Notice
            tone="error"
            action={
              <Button variant="secondary" onClick={() => void mutate()}>
                Yeniden dene
              </Button>
            }
          >
            Oylar alınamadı.
          </Notice>
        ) : summary ? (
          <Distribution summary={summary} />
        ) : (
          <Skeleton className="h-12" />
        )}

        {isLoading ? (
          <Skeleton className="h-28" />
        ) : isAuthenticated ? (
          <VoteForm
            key={previous ? `${previous.vote}-${previous.comment ?? ""}` : "yeni"}
            anomalyId={anomalyId}
            previousVote={previous?.vote ?? null}
            previousComment={previous?.comment ?? ""}
            onVoted={refresh}
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface p-5">
            <p className="max-w-sm">Karoları incelediniz mi? Oyunuz bulgunun doğrulanmasına katılır.</p>
            <LoginLink />
          </div>
        )}

        {summary && <Comments summary={summary} />}
      </div>
    </Section>
  );
}

function LoginLink() {
  // Adres tıklama anında okunur: haritadaki bulgu bağlantısı sonradan değişebilir.
  return (
    <Link
      href="/auth/login"
      onNavigate={(e) => {
        e.preventDefault();
        window.location.assign(loginHref(window.location.pathname + window.location.search));
      }}
      className={buttonClass("primary")}
    >
      Giriş yap ve oy ver
    </Link>
  );
}

function Distribution({ summary }: { summary: VerificationSummary }) {
  if (summary.total_votes === 0) return <p className="text-sm text-muted">Bu bulguya henüz oy verilmedi.</p>;
  const counts: Record<VerificationVote, number> = {
    [VerificationVote.CONFIRM]: summary.confirm_count,
    [VerificationVote.DENY]: summary.deny_count,
    [VerificationVote.UNCERTAIN]: summary.uncertain_count,
  };
  const fill: Record<VerificationVote, string> = {
    [VerificationVote.CONFIRM]: "bg-sea",
    [VerificationVote.DENY]: "bg-mark-bright",
    [VerificationVote.UNCERTAIN]: "hatch bg-tint",
  };
  return (
    <div>
      <div className="flex h-4 gap-1 overflow-hidden rounded-full" aria-hidden>
        {VOTE_ORDER.filter((v) => counts[v] > 0).map((v) => (
          <div key={v} className={fill[v]} style={{ flexGrow: counts[v], flexBasis: 0 }} />
        ))}
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {VOTE_ORDER.map((v) => (
          <div key={v} className="flex items-center gap-1.5">
            <span className={cn("size-3.5 rounded-leaf", fill[v])} aria-hidden />
            <dt>{VOTES[v].label}</dt>
            <dd className="nums font-semibold">{counts[v]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function VoteForm({
  anomalyId,
  previousVote,
  previousComment,
  onVoted,
}: {
  anomalyId: string;
  previousVote: VerificationVote | null;
  previousComment: string;
  onVoted: () => Promise<void>;
}) {
  const [vote, setVote] = useState<VerificationVote | null>(previousVote);
  const [comment, setComment] = useState(previousComment);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unchanged = vote === previousVote && comment.trim() === previousComment;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!vote) {
      setError("Önce bir oy seçin.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verificationApi.verify(anomalyId, { vote, comment: comment.trim() || undefined });
      await onVoted();
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5 rounded-lg bg-surface p-5">
      <fieldset>
        <legend className="type-label mb-2">
          {previousVote ? `Oyunuz: ${VOTES[previousVote].label}. Değiştirebilirsiniz.` : "Oyunuz"}
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {VOTE_ORDER.map((v) => (
            <label
              key={v}
              className={cn(
                "relative press flex min-h-[4.5rem] cursor-pointer flex-col justify-center rounded-md px-3 py-2.5",
                "has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sea",
                vote === v ? "bg-ink text-ground" : "bg-tint hover:bg-rule"
              )}
            >
              <input
                type="radio"
                name={`oy-${anomalyId}`}
                checked={vote === v}
                onChange={() => setVote(v)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <span className="type-label">{VOTES[v].action}</span>
              <span className={cn("text-xs", vote === v ? "text-ground/75" : "text-muted")}>{VOTES[v].meaning}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`yorum-${anomalyId}`} className="type-label mb-1.5 flex justify-between">
          Yorum (isteğe bağlı)
          {comment.length > COMMENT_MAX - 300 && (
            <span className="nums text-muted">
              {comment.length}/{COMMENT_MAX}
            </span>
          )}
        </label>
        <textarea
          id={`yorum-${anomalyId}`}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={COMMENT_MAX}
          rows={3}
          placeholder="Karolarda ne gördünüz?"
          className={cn(controlClass(false), "resize-y py-2.5")}
        />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" busy={busy} busyLabel="Gönderiliyor" disabled={previousVote !== null && unchanged}>
        {previousVote ? "Oyu güncelle" : "Oyu gönder"}
      </Button>
    </form>
  );
}

function Comments({ summary }: { summary: VerificationSummary }) {
  const comments = summary.verifications.filter((v) => v.comment).slice(0, 5);
  if (comments.length === 0) return null;
  return (
    <div>
      <h3 className="type-heading mb-2">Son yorumlar</h3>
      <ul className="space-y-4">
        {comments.map((v) => (
          <li key={v.id} className="text-[0.9375rem]">
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
              <span className="font-semibold text-ink">{v.username}</span>
              {v.is_trusted_verifier && (
                <span className="inline-flex items-center gap-1" title="Güven puanı 55'in üstünde; oyu iki kat sayılır.">
                  <BadgeCheck className="size-3.5" aria-hidden /> Güvenilir doğrulayıcı
                </span>
              )}
              <span>{VOTES[v.vote].label}</span>
              <span>{formatRelativeTime(v.created_at)}</span>
            </p>
            <p className="mt-1 whitespace-pre-line break-words">{v.comment}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
