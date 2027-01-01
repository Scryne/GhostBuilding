"use client";

import { useEffect, useState, type RefObject } from "react";

let settled = false;

/**
 * Sayfa yüklenip tarayıcı boşa çıkınca doğru olur. Canlı harita zemini ve ilk ekranın altındaki
 * istekler bunu bekler: telefonda sahneyle aynı hattı paylaşırlarsa ilk ekran geç çizilir.
 */
export function useIdle(): boolean {
  const [idle, setIdle] = useState(settled);
  useEffect(() => {
    if (settled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
      timer = setTimeout(() => {
        settled = true;
        setIdle(true);
      }, 400);
    };
    if (document.readyState === "complete") wait();
    else window.addEventListener("load", wait, { once: true });
    return () => {
      window.removeEventListener("load", wait);
      clearTimeout(timer);
    };
  }, []);
  return idle;
}

/** Öğe ekrana bir ekran boyu yaklaşınca bir kez doğru olur. */
export function useNear(ref: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || near) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "800px" });
    watch.observe(element);
    return () => watch.disconnect();
  }, [ref, near]);
  return near;
}
