"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { UserRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { LogoMark } from "@/components/ui/Mark";
import { NAV, isActive } from "./gezinme";
import { cn } from "@/lib/cn";

const PILL = "pointer-events-auto rounded-lg bg-surface shadow-float";
const ITEM = "press flex items-center gap-2 whitespace-nowrap text-[0.9375rem] font-semibold hover:bg-tint";
const SOLO = "min-h-[3.25rem] rounded-lg px-4 max-[359px]:px-2.5";

/**
 * Zeminin üstünde yüzen üst sıra; bütün sayfalar kabartmayla ya da sahneyle başladığı için kendi
 * zemini yoktur. `search` ve `actions` harita ekranına özgüdür.
 */
export function SiteHeader({ search, actions }: { search?: ReactNode; actions?: ReactNode }) {
  const pathname = usePathname();
  const onMap = Boolean(search);
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-sticky p-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:p-5">
      <a
        href="#icerik"
        className="type-label pointer-events-auto absolute left-3 top-3 z-popover -translate-y-24 rounded-md bg-ink px-4 py-3 text-ground focus:translate-y-0"
      >
        İçeriğe geç
      </a>
      <div className="flex flex-wrap items-start gap-2 md:flex-nowrap lg:gap-3">
        <Link href="/" className={cn(PILL, "press flex min-h-[3.25rem] shrink-0 items-center gap-2.5 px-3 hover:bg-tint sm:pr-5", !onMap && "max-sm:pr-4")} aria-label="GhostBuilding ana sayfa">
          <LogoMark />
          <span className={cn("hidden font-display text-lg font-extrabold tracking-tight", onMap ? "xl:inline" : "inline")}>GhostBuilding</span>
        </Link>
        <nav aria-label="Ana gezinme" className={cn(PILL, "order-last flex w-full p-1 sm:w-auto sm:shrink-0 md:order-none", !onMap && "sm:order-none")}>
          {NAV.map((item) => {
            const active = isActive(item.href, pathname);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn(ITEM, "min-h-11 rounded-md px-3.5 max-sm:flex-1 max-sm:justify-center max-sm:px-2", active && "bg-ink text-ground hover:bg-deep")}>
                {item.label}
              </Link>
            );
          })}
        </nav>
        {search && <div className="pointer-events-auto min-w-0 flex-1 md:max-w-sm">{search}</div>}
        <div className="ml-auto flex shrink-0 gap-2 lg:gap-3">
          {actions}
          <Account short={onMap} />
        </div>
      </div>
    </header>
  );
}

function Account({ short }: { short: boolean }) {
  const { status, user } = useAuth();
  const link = cn(PILL, ITEM, SOLO, short && "max-sm:px-3.5");
  const text = short ? "max-sm:sr-only" : undefined;
  // Oturum okunurken "Giriş yap" yazıp sonra değiştirmek yanıltır; yer tutulur, metin beklenir.
  if (status === "loading") return <span className={cn(PILL, "min-h-[3.25rem] w-[3.25rem] sm:w-28")} aria-hidden />;
  if (status === "authenticated" && user) {
    return (
      <Link href={`/profile/${encodeURIComponent(user.username)}`} aria-label={`Profil: ${user.username}`} className={link}>
        <UserRound className="size-5" aria-hidden />
        <span className={cn("max-w-[4.5rem] truncate sm:max-w-[8rem]", text)}>{user.username}</span>
      </Link>
    );
  }
  if (status === "unreachable") {
    return (
      <span className={cn(PILL, "flex min-h-[3.25rem] items-center px-4 text-sm text-muted")} title="Oturumunuz duruyor, sunucuya ulaşılınca yeniden okunur.">
        Çevrimdışı
      </span>
    );
  }
  return (
    <Link href="/auth/login" className={link}>
      <UserRound className={cn("size-5", short ? "sm:hidden" : "hidden")} aria-hidden />
      <span className={text}>Giriş yap</span>
    </Link>
  );
}
