"use client";

// Harita ekranının durumu. Seçili bulgu ve görünüm adres çubuğunda yaşar (?a=&lat=&lng=&z=):
// bağlantı paylaşılır, geri tuşu seçimi geri alır. MapLibre'den yalnız tip alınır; kabuk harita
// yüklenmeden sunucuda çizilir.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { CATEGORY_ORDER } from "@/lib/domain";
import { toggle } from "@/lib/filters";
import type { AnomalyCategory, MapBounds, MapViewport } from "@/lib/types";
import { useUrlSearch, writeUrlSearch } from "@/hooks/useUrlSearch";
import type { BasemapId } from "./basemaps";

// Referans taramasının bulguları Batı Avrupa'da; ilk açılış onları gösterir.
export const INITIAL_VIEW: MapViewport = { latitude: 49.4, longitude: 4.4, zoom: 4.9 };

/** Adresteki görünüm; koordinat yoksa ya da bozuksa null. */
export function parseView(search: string): MapViewport | null {
  const q = new URLSearchParams(search);
  if (!q.get("lat") || !q.get("lng")) return null;
  const [lat, lng, z] = [Number(q.get("lat")), Number(q.get("lng")), Number(q.get("z"))];
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { latitude: lat, longitude: lng, zoom: Number.isFinite(z) && z > 0 ? Math.min(19, z) : 15 };
}

export function viewToSearch(search: string, view: MapViewport): string {
  const q = new URLSearchParams(search);
  q.set("lat", view.latitude.toFixed(4));
  q.set("lng", view.longitude.toFixed(4));
  q.set("z", String(Number(view.zoom.toFixed(1))));
  return `?${q}`;
}

interface MapState {
  mapRef: RefObject<MapRef | null>;
  /** Adres okunmadan (sunucu, hidrasyon) null. */
  search: string | null;
  /** Harita hazır olunca dolar; kontroller o zaman açılır. */
  ready: boolean;
  setReady: (ready: boolean) => void;
  bounds: MapBounds | null;
  setBounds: (bounds: MapBounds) => void;
  selectedId: string | null;
  select: (id: string | null) => void;
  flyTo: (lat: number, lng: number, zoom?: number) => void;
  categories: AnomalyCategory[];
  toggleCategory: (category: AnomalyCategory) => void;
  minScore: number;
  setMinScore: (value: number) => void;
  basemapId: BasemapId;
  setBasemapId: (id: BasemapId) => void;
  scanTaskId: string | null;
  setScanTaskId: (id: string | null) => void;
}

const Context = createContext<MapState | null>(null);

export function useMapState(): MapState {
  const value = useContext(Context);
  if (!value) throw new Error("useMapState yalnız MapStateProvider içinde kullanılır");
  return value;
}

export function MapStateProvider({ children }: { children: ReactNode }) {
  const mapRef = useRef<MapRef>(null);
  const search = useUrlSearch();
  const [ready, setReady] = useState(false);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [categories, setCategories] = useState<AnomalyCategory[]>(CATEGORY_ORDER);
  const [minScore, setMinScore] = useState(0);
  const [basemapId, setBasemapId] = useState<BasemapId>("light");
  const [scanTaskId, setScanTaskId] = useState<string | null>(null);
  const selectedId = useMemo(() => new URLSearchParams(search ?? "").get("a"), [search]);

  const select = useCallback((id: string | null) => {
    const q = new URLSearchParams(window.location.search);
    if (id) q.set("a", id);
    else q.delete("a");
    writeUrlSearch(q.size ? `?${q}` : "", "push");
  }, []);

  const flyTo = useCallback((lat: number, lng: number, zoom = 14) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) mapRef.current?.jumpTo({ center: [lng, lat], zoom });
    else mapRef.current?.flyTo({ center: [lng, lat], zoom, duration: 1200 });
  }, []);

  const toggleCategory = useCallback((c: AnomalyCategory) => setCategories((prev) => toggle(prev, c)), []);

  useEffect(() => {
    // Geri/ileri: adres eski görünüme döner, harita da döner.
    const onPop = () => {
      const view = parseView(window.location.search);
      if (view) mapRef.current?.jumpTo({ center: [view.longitude, view.latitude], zoom: view.zoom });
    };
    // Dışarıdan yönlendirme (ör. konsol, uzantı): window.dispatchEvent(new CustomEvent("ghostbuilding:flyto", …))
    const onFly = (e: Event) => {
      const d = (e as CustomEvent<{ lat: number; lng: number; zoom?: number } | null>).detail;
      if (d && Number.isFinite(d.lat) && Number.isFinite(d.lng)) flyTo(d.lat, d.lng, d.zoom);
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("ghostbuilding:flyto", onFly);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("ghostbuilding:flyto", onFly);
    };
  }, [flyTo]);

  const value = useMemo<MapState>(
    () => ({
      mapRef,
      search,
      ready,
      setReady,
      bounds,
      setBounds,
      selectedId,
      select,
      flyTo,
      categories,
      toggleCategory,
      minScore,
      setMinScore,
      basemapId,
      setBasemapId,
      scanTaskId,
      setScanTaskId,
    }),
    [search, ready, bounds, selectedId, select, flyTo, categories, toggleCategory, minScore, basemapId, scanTaskId]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
