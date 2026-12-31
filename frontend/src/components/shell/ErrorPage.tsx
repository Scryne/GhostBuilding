"use client";

import Link from "next/link";
import { useEffect } from "react";
import { reportError } from "@/lib/report";
import { Button, buttonClass } from "@/components/ui/Button";
import { Levha, ZeminSayfa } from "./ZeminSayfa";

export function ErrorPage({ error, retry, title, body }: { error: Error; retry: () => void; title: string; body: string }) {
  useEffect(() => reportError(error), [error]);
  return (
    <ZeminSayfa>
      <Levha title={title} description={body}>
        <div className="flex flex-wrap gap-3">
          <Button onClick={retry}>Yeniden dene</Button>
          <Link href="/" className={buttonClass("secondary")}>
            Haritaya dön
          </Link>
        </div>
      </Levha>
    </ZeminSayfa>
  );
}
