"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { notifyUrlChange } from "@/hooks/useUrlSearch";

/** Bağlantıyla değişen sorguyu (ör. süzgeç açıkken "Bulgular"a basmak) ekranlara duyurur. */
export function UrlSync() {
  const params = useSearchParams();
  useEffect(notifyUrlChange, [params]);
  return null;
}
