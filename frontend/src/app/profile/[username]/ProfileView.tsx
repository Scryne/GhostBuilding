"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { authApi } from "@/lib/api";
import { CATEGORIES, STATUS_LABELS, VOTES } from "@/lib/domain";
import { formatCoords, formatCount, formatDate, formatRelativeTime, formatScore } from "@/lib/format";
import { loginHref } from "@/lib/site";
import type { UserProfile } from "@/lib/types";
import { loadSession, logout, useAuth } from "@/hooks/useAuth";
import { Section } from "@/components/bulgu/Section";
import { Button, buttonClass } from "@/components/ui/Button";
import { CategoryGlyph } from "@/components/ui/CategoryMark";
import { Loading, Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { PasswordForm, UsernameForm } from "./AccountForms";

const ROLES: Record<string, string> = { ADMIN: "Yönetici", MODERATOR: "Moderatör" };

export default function ProfileView({ username }: { username: string }) {
  const { status, user } = useAuth();

  if (status === "loading") return <Loading label="Profil yükleniyor" />;
  if (status === "unreachable") {
    return (
      <Notice
        tone="error"
        action={
          <Button variant="secondary" onClick={() => void loadSession()}>
            Yeniden dene
          </Button>
        }
      >
        Sunucuya ulaşılamadı. Oturumunuz duruyor; bağlantı gelince profiliniz açılır.
      </Notice>
    );
  }
  if (status === "anonymous") {
    return (
      <div className="space-y-4">
        <h1 className="type-display">Oturumunuz kapandı</h1>
        <p className="max-w-prose">Profiller yalnız sahibine açıktır. Kendi profilinizi görmek için giriş yapın.</p>
        <Link href={loginHref(`/profile/${encodeURIComponent(username)}`)} className={buttonClass("primary")}>
          Giriş yap
        </Link>
      </div>
    );
  }
  if (!user || user.username.toLowerCase() !== username.toLowerCase()) {
    return (
      <div className="space-y-4">
        <h1 className="type-display break-words">{username}</h1>
        <p className="max-w-prose">
          Profiller yalnız sahibine açıktır. Oylar bulgu sayfalarında toplu görünür; yalnız yorum yazanların adı yorumunun
          yanında yer alır.
        </p>
        {user && (
          <Link href={`/profile/${encodeURIComponent(user.username)}`} className={buttonClass("secondary")}>
            Kendi profilinize gidin
          </Link>
        )}
      </div>
    );
  }
  return <OwnProfile user={user} />;
}

function OwnProfile({ user }: { user: UserProfile }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  const leave = async () => {
    setLeaving(true);
    await logout();
    router.replace("/");
  };

  return (
    <div className="space-y-12">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="type-display break-words">{user.username}</h1>
            <p className="mt-3 break-words text-sm text-muted">
              {ROLES[user.role] ?? "Üye"} · {user.email} · Katılım {formatDate(user.created_at)}
            </p>
          </div>
          <Button variant="secondary" busy={leaving} busyLabel="Çıkılıyor" onClick={() => void leave()}>
            Çıkış yap
          </Button>
        </div>
        {!user.is_verified && (
          <Notice
            className="mt-6"
            action={
              <Link href="/auth/verify-email" className={buttonClass("secondary")}>
                Yeni bağlantı iste
              </Link>
            }
          >
            E-posta adresiniz doğrulanmadı. Gelen kutunuzdaki bağlantıyı açın.
          </Notice>
        )}
        <dl className="mt-8 grid gap-x-10 gap-y-6 border-t border-ink pt-5 sm:grid-cols-3">
          <Figure
            label="Güven puanı"
            value={formatScore(user.trust_score)}
            hint="50'den başlar; sonuçla örtüşen her oy 0,5 ekler. 55'i geçince oyunuz iki kat sayılır."
          />
          <Figure
            label="Sonuçla örtüşen oy"
            value={formatCount(user.verified_count)}
            hint="Bulgu doğrulanınca ya da reddedilince, aynı yöndeki oylar sayılır."
          />
          <Figure label="Başlattığınız tarama" value={formatCount(user.submitted_count)} />
        </dl>
      </header>

      <Votes userId={user.id} />

      <Section id="hesap" title="Hesap ayarları">
        <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
          <UsernameForm key={user.username} user={user} />
          <PasswordForm email={user.email} />
        </div>
      </Section>
    </div>
  );
}

function Votes({ userId }: { userId: string }) {
  const { data, error, mutate } = useSWR(["my-verifications", userId, 20], () => authApi.getMyVerifications(20));
  return (
    <Section id="oylar" title="Son oylarınız">
      {error && !data ? (
        <Notice
          tone="error"
          action={
            <Button variant="secondary" onClick={() => void mutate()}>
              Yeniden dene
            </Button>
          }
        >
          Oy geçmişi alınamadı.
        </Notice>
      ) : !data ? (
        <Skeleton className="h-32" />
      ) : data.length === 0 ? (
        <div className="space-y-4">
          <p className="max-w-prose text-muted">Henüz oy vermediniz. Bir bulgunun karolarını inceleyip kararınızı yazın.</p>
          <Link href="/explore" className={buttonClass("secondary")}>
            Bulgulara bak
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-rule border-b border-rule">
          {data.map((v) => (
            <li key={v.anomaly_id}>
              <Link href={`/explore/${v.anomaly_id}`} className="flex items-center gap-3 py-3 hover:bg-surface">
                <CategoryGlyph category={v.category} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{v.location_label ?? formatCoords(v.lat, v.lng)}</span>
                  <span className="block text-xs text-muted">
                    {CATEGORIES[v.category].label} · {formatScore(v.confidence_score)} puan · {STATUS_LABELS[v.anomaly_status]} ·{" "}
                    {formatRelativeTime(v.created_at)}
                  </span>
                </span>
                <span className="type-label shrink-0 border border-ink px-2 py-0.5">{VOTES[v.vote].label}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="type-label">{label}</dt>
      <dd className="type-figure mt-2 text-4xl">{value}</dd>
      {hint && <dd className="mt-2 text-xs text-muted">{hint}</dd>}
    </div>
  );
}
