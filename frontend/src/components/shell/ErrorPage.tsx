"use client";

import Link from "next/link";
import { useEffect } from "react";
import { reportError } from "@/lib/report";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { Button, buttonClass } from "@/components/ui/Button";

export function ErrorPage({ error, retry, title, body }: { error: Error; retry: () => void; title: string; body: string }) {
  useEffect(() => reportError(error), [error]);
  return (
    <>
      <SiteHeader />
      <main id="icerik" className="mx-auto max-w-[84rem] px-4 py-16 sm:px-5 sm:py-24">
        <h1 className="type-display max-w-[20ch]">{title}</h1>
        <p className="mt-4 max-w-prose">{body}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={retry}>Yeniden dene</Button>
          <Link href="/" className={buttonClass("secondary")}>
            Haritaya dön
          </Link>
        </div>
      </main>
    </>
  );
}
