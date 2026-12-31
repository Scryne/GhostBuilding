"use client";

import Image from "next/image";
import { useState } from "react";
import { resolveMediaUrl } from "@/lib/site";
import { cn } from "@/lib/cn";

/**
 * Bir kanıt karosu. Yeniden sıkıştırılmaz ve yumuşatılmaz: piksel farkı kanıtın kendisidir.
 * Karo gelmezse boş siyah kare değil, nedeni yazılır.
 */
export function Tile({
  src,
  alt,
  sizes,
  className,
  style,
  priority,
}: {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  style?: React.CSSProperties;
  priority?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const url = resolveMediaUrl(src);

  if (!url || failedSrc === url) {
    return (
      <span className="hatch absolute inset-0 flex items-center justify-center bg-surface p-2 text-center">
        <span className="bg-surface px-2 py-1 text-xs text-ink">Karo yüklenemedi</span>
      </span>
    );
  }
  return (
    <Image
      src={url}
      alt={alt}
      fill
      unoptimized
      priority={priority}
      sizes={sizes}
      draggable={false}
      onError={() => setFailedSrc(url)}
      className={cn("tile-image", className)}
      style={style}
    />
  );
}
