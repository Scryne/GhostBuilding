"use client";

import useSWR from "swr";
import type { Place, PlaceFile } from "@/lib/gizem";

const read = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json() as Promise<T>;
};
// İçerik sürümle birlikte değişir; oturum içinde yeniden sormaya gerek yok.
const ONCE = { revalidateOnFocus: false, revalidateOnReconnect: false, revalidateIfStale: false };

export const usePlaces = () => useSWR<Place[]>("/veri/dizin.json", read, ONCE);
export const usePlaceFiles = (wanted: boolean) => useSWR<Record<string, PlaceFile>>(wanted ? "/veri/dosyalar.json" : null, read, ONCE);

/** Türkçe Vikipedi'deki giriş paragrafı; yalnız kendi dosyası olmayan yerlerde istenir. */
export const useWikiSummary = (source: string | null) => {
  const title = source?.startsWith("https://tr.wikipedia.org/wiki/") ? source.slice(30) : null;
  return useSWR<{ extract?: string }>(
    title ? `https://tr.wikipedia.org/api/rest_v1/page/summary/${title.replaceAll("/", "%2F")}` : null,
    read,
    { ...ONCE, shouldRetryOnError: false }
  );
};
