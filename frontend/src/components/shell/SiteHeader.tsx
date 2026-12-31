"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { LogoMark } from "@/components/ui/Mark";
import { cn } from "@/lib/cn";

const NAV = [
  { href: "/", label: "Harita" },
  { href: "/explore", label: "Bulgular" },
];

/** Bütün sayfaların üst çubuğu. `children` sayfaya özgü orta bölümdür (haritada arama). */
export function SiteHeader({ children }: { children?: ReactNode }) {
  const pathname = usePathname();
  return (
    <header className="relative z-sticky border-b border-ink bg-surface">
      <a
        href="#icerik"
        className="type-label absolute left-2 top-2 z-popover -translate-y-20 bg-ink px-3 py-2 text-white focus:translate-y-0"
      >
        İçeriğe geç
      </a>
      <div className={cn("mx-auto flex min-h-14 flex-wrap items-center gap-x-2 px-3 sm:px-5", !children && "max-w-[84rem]")}>
        <Link href="/" className="flex min-h-11 items-center gap-2 pr-2" aria-label="GhostBuilding ana sayfa">
          <LogoMark />
          <span className="hidden text-base font-bold tracking-tight sm:inline">GhostBuilding</span>
        </Link>
        <nav aria-label="Ana gezinme" className="flex">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="type-label relative flex min-h-14 items-center px-2.5 hover:bg-rule/40"
              >
                {item.label}
                {active && <span className="absolute inset-x-2.5 bottom-0 h-[3px] bg-ink" aria-hidden />}
              </Link>
            );
          })}
        </nav>
        {children && <div className="order-last w-full pb-2 md:order-none md:mx-4 md:w-auto md:max-w-xl md:flex-1 md:pb-0">{children}</div>}
        <Account />
      </div>
    </header>
  );
}

function Account() {
  const { status, user } = useAuth();
  const link = "type-label ml-auto flex min-h-11 min-w-0 items-center px-2.5 hover:bg-rule/40";
  // Oturum okunurken "Giriş" yazıp sonra değiştirmek yanıltır; yer tutulur, metin beklenir.
  if (status === "loading") return <span className="ml-auto min-h-11 w-16" aria-hidden />;
  if (status === "authenticated" && user) {
    return (
      <Link href={`/profile/${encodeURIComponent(user.username)}`} aria-label={`Profil: ${user.username}`} className={link}>
        <span className="max-w-[9rem] truncate">{user.username}</span>
      </Link>
    );
  }
  if (status === "unreachable") {
    return (
      <span className="ml-auto px-2.5 text-xs text-muted" title="Oturumunuz duruyor, sunucuya ulaşılınca yeniden okunur.">
        Çevrimdışı
      </span>
    );
  }
  return (
    <Link href="/auth/login" className={link}>
      Giriş
    </Link>
  );
}
