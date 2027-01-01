"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { LogoMark } from "@/components/ui/Mark";
import { NAV, isActive } from "@/components/shell/gezinme";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Ana ekranın başlığı panelin içindedir: harita üstünde yüzen ikinci bir katman olmaz. */
export function PanelHeader({ total }: { total: number }) {
  const pathname = usePathname();
  return (
    <header className="flex items-center gap-x-1 px-2 pb-1.5 pt-2 lg:flex-wrap lg:px-6 lg:pb-3 lg:pt-5">
      <a href="#icerik" className="type-label absolute left-3 top-3 z-popover -translate-y-24 rounded-md bg-ink px-4 py-3 text-ground focus:translate-y-0">
        İçeriğe geç
      </a>
      <Link href="/" aria-label="GhostBuilding ana sayfa" className="flex min-h-11 items-center gap-2.5 max-lg:px-1.5">
        <LogoMark className="size-7 lg:size-8" />
        <span className="hidden text-[1.375rem] font-extrabold tracking-[-0.03em] lg:inline">GhostBuilding</span>
      </Link>
      <span className="nums ml-3 hidden text-sm text-muted lg:inline">{formatCount(total)} yer</span>
      <nav aria-label="Ana gezinme" className="flex gap-1 max-lg:mx-auto lg:order-last lg:-mx-3 lg:mt-1.5 lg:basis-full">
        {NAV.map(({ href, label }) => {
          const active = isActive(href, pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "press flex min-h-11 items-center whitespace-nowrap rounded-sm px-2 text-sm font-semibold lg:min-h-10 lg:px-3 lg:text-[0.9375rem]",
                active ? "text-sea" : "text-muted hover:bg-tint hover:text-ink"
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      <Account />
    </header>
  );
}

function Account() {
  const { status, user } = useAuth();
  const look = "press ml-auto flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-sm px-2 text-[0.9375rem] font-semibold hover:bg-tint max-lg:ml-0";
  if (status === "loading") return <span className="ml-auto size-11 max-lg:ml-0" aria-hidden />;
  if (status === "unreachable") {
    return (
      <span className="ml-auto text-sm text-muted max-lg:sr-only" title="Oturumunuz duruyor, sunucuya ulaşılınca yeniden okunur.">
        Çevrimdışı
      </span>
    );
  }
  const signedIn = status === "authenticated" && user;
  return (
    <Link href={signedIn ? `/profile/${encodeURIComponent(user.username)}` : "/auth/login"} aria-label={signedIn ? `Profil: ${user.username}` : "Giriş yap"} className={look}>
      <UserRound className="size-5" aria-hidden />
      <span className="max-w-[7rem] truncate max-lg:hidden">{signedIn ? user.username : "Giriş yap"}</span>
    </Link>
  );
}
