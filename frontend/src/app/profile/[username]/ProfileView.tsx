"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import useSWR from "swr";
import { authApi } from "@/lib/api";
import { CATEGORIES, STATUS_LABELS, VOTES } from "@/lib/domain";
import { formatCoords, formatCount, formatDate, formatRelativeTime, formatScore } from "@/lib/format";
import { loginHref } from "@/lib/site";
import type { UserProfile } from "@/lib/types";
import { loadSession, logout, useAuth } from "@/hooks/useAuth";
import { Section } from "@/components/bulgu/Section";
import { Ufuk } from "@/components/shell/Ufuk";
import { Button, buttonClass } from "@/components/ui/Button";
import { CategoryGlyph } from "@/components/ui/CategoryMark";
import { Loading, Skeleton } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";
import { PasswordForm, UsernameForm } from "./AccountForms";

const ROLES: Record<string, string> = { ADMIN: "Yönetici", MODERATOR: "Moderatör" };

export default function ProfileView({ username }: { username: string }) {
  const { status, user } = useAuth();

  if (status === "loading")
    return (
      <Plate>
        <Loading label="Profil yükleniyor" />
      </Plate>
    );
  if (status === "unreachable") {
    return (
      <Plate>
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
      </Plate>
    );
  }
  if (status === "anonymous") {
    return (
      <Plate>
        <h1 className="type-display">Oturumunuz kapandı</h1>
        <p className="max-w-prose">Profiller yalnız sahibine açıktır. Kendi profilinizi görmek için giriş yapın.</p>
        <Link href={loginHref(`/profile/${encodeURIComponent(username)}`)} className={buttonClass("primary")}>
          Giriş yap
        </Link>
      </Plate>
    );
  }
  if (!user || user.username.toLowerCase() !== username.toLowerCase()) {
    return (
      <Plate>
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
      </Plate>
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
    <>
      <Ufuk>
        <div className="rounded-xl bg-surface p-6 shadow-float sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="type-display break-words">{user.username}</h1>
              <p className="mt-3 break-words text-muted">
                {ROLES[user.role] ?? "Üye"}, {user.email}, katılım {formatDate(user.created_at)}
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
          <dl className="mt-8 grid gap-x-12 gap-y-7 sm:grid-cols-3">
            <Figure
              label="Güven puanı"
              value={formatScore(user.trust_score)}
              hint="50'den başlar. Sonuçla örtüşen oy 0,5 ekler, ters düşen 0,1 düşürür. 55'i geçince oyunuz iki kat sayılır."
            />
            <Figure label="Oy verdiğiniz bulgu" value={formatCount(user.verified_count)} hint="Oyunuzu değiştirmek sayıyı artırmaz." />
            <Figure label="Başlattığınız tarama" value={formatCount(user.submitted_count)} />
          </dl>
        </div>
      </Ufuk>
      <div className="mx-auto max-w-page space-y-16 px-4 pb-20 pt-10 lg:px-10 lg:pt-14">
        <Votes userId={user.id} />
        <Section id="hesap" title="Hesap ayarları">
          <div className="grid gap-x-16 gap-y-12 md:grid-cols-2">
            <UsernameForm key={user.username} user={user} />
            <PasswordForm email={user.email} />
          </div>
        </Section>
      </div>
    </>
  );
}

/** Profilin kendisi açılamadığında aynı zeminin üstündeki levha. */
function Plate({ children }: { children: ReactNode }) {
  return (
    <Ufuk className="min-h-dvh">
      <div className="max-w-[37rem] space-y-5 rounded-xl bg-surface p-6 shadow-float sm:p-9">{children}</div>
    </Ufuk>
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
        <ul className="-mx-3 grid gap-x-8 md:grid-cols-2">
          {data.map((v) => (
            <li key={v.anomaly_id}>
              <Link href={`/explore/${v.anomaly_id}`} className="press flex min-h-[4.5rem] items-center gap-4 rounded-md px-3 py-3 hover:bg-surface">
                <CategoryGlyph category={v.category} className="size-8" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display font-bold">{v.location_label ?? formatCoords(v.lat, v.lng)}</span>
                  <span className="block text-sm text-muted">
                    {CATEGORIES[v.category].label}, {formatScore(v.confidence_score)} puan. {STATUS_LABELS[v.anomaly_status]},{" "}
                    {formatRelativeTime(v.created_at)}
                  </span>
                </span>
                <span className="type-label shrink-0 rounded-full bg-ink px-3 py-1 text-ground">{VOTES[v.vote].label}</span>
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
      <dd className="type-figure mt-2 text-5xl">{value}</dd>
      {hint && <dd className="mt-2 text-sm text-muted">{hint}</dd>}
    </div>
  );
}
