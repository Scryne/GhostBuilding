"use client";

import { useState, useSyncExternalStore } from "react";

const EVENT = "ghostbuilding:url";

/** Adres değişti; useUrlSearch kullanan ekranlar yeniden okusun. */
export function notifyUrlChange(): void {
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Değer ilk çizimde bilerek okunmaz: sayfalar arası geçişte Next adresi çizimden SONRA değiştirir,
 * o an okunan sorgu önceki sayfanınkidir (girişten haritaya dönünce konum kayboluyordu).
 */
export function createUrlStore() {
  let value: string | null = null;
  return {
    get: () => value,
    subscribe(notify: () => void): () => void {
      const read = () => {
        value = window.location.search;
        notify();
      };
      value = window.location.search;
      window.addEventListener("popstate", read);
      window.addEventListener(EVENT, read);
      return () => {
        window.removeEventListener("popstate", read);
        window.removeEventListener(EVENT, read);
      };
    },
  };
}

/** Adresteki sorgu. Sunucuda ve ilk çizimde null'dır. */
export function useUrlSearch(): string | null {
  const [store] = useState(createUrlStore);
  return useSyncExternalStore(store.subscribe, store.get, () => null);
}

/** Sorguyu değiştirir. "push" geri tuşuna adım ekler, "replace" eklemez. */
export function writeUrlSearch(search: string, mode: "push" | "replace"): void {
  const url = `${window.location.pathname}${search}`;
  if (url === window.location.pathname + window.location.search) return;
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
  notifyUrlChange();
}
