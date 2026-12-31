"use client";

import { useSyncExternalStore } from "react";

const EVENT = "ghostbuilding:url";

function subscribe(notify: () => void): () => void {
  window.addEventListener("popstate", notify);
  window.addEventListener(EVENT, notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener(EVENT, notify);
  };
}

/** Adresteki sorgu. Sayfalar statik çizildiği için sunucuda ve hidrasyonda null'dır. */
export function useUrlSearch(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => null
  );
}

/** Sorguyu değiştirir. "push" geri tuşuna adım ekler, "replace" eklemez. */
export function writeUrlSearch(search: string, mode: "push" | "replace"): void {
  const url = `${window.location.pathname}${search}`;
  if (url === window.location.pathname + window.location.search) return;
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(EVENT));
}
