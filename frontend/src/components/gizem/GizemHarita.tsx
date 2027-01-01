"use client";

// Gizem haritasının tuvali: dünya küresi, uydu görüntüsü, yer noktaları ve fotoğraflı işaretler.
// Yalnız tarayıcıda yüklenir (GizemEkrani → next/dynamic). Seçim, süzgeç ve yıl üst bileşende yaşar.
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  Map as MapLibre,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
  type FilterSpecification,
  type FlyToOptions,
  type GeoJSONSource,
  type LayerSpecification,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { NOW_TILES, YEAR_TILES, registerTiles } from "./yilKarosu";
import { KINDS, distanceKm, photoFallback, photoUrl, type Place } from "@/lib/gizem";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
registerTiles();

export interface Point {
  en: number;
  boy: number;
}
/** Haritada o an görünen alan; liste bununla süzülür. */
export type View = (place: Place) => boolean;

const RAD = Math.PI / 180;
const TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const RELIEF_ZOOM = 8;
const SATELLITE_MISSES = 4;
const LABELS = ["sinir", "ulke", "sehir", "kasaba"];

const label = (id: string, filter: FilterSpecification, zooms: [number, number], sizes: [number, number, number, number], opacity: number): LayerSpecification => ({
  id,
  type: "symbol",
  source: "ad",
  "source-layer": "place",
  filter,
  minzoom: zooms[0],
  maxzoom: zooms[1],
  layout: {
    "text-field": ["coalesce", ["get", "name:tr"], ["get", "name:latin"], ["get", "name"]],
    "text-font": [id === "ulke" ? "Noto Sans Bold" : "Noto Sans Regular"],
    "text-size": ["interpolate", ["linear"], ["zoom"], ...sizes],
    "text-max-width": 8,
  },
  paint: { "text-color": "#fff", "text-opacity": opacity, "text-halo-color": "#06121acc", "text-halo-width": 1.4 },
});

const STYLE: StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  projection: { type: "globe" },
  sky: { "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 7, 0], "sky-color": "#0b1a26", "horizon-color": "#31505f", "fog-color": "#1b3039" },
  sources: {
    uydu: { type: "raster", tileSize: 256, maxzoom: 18, tiles: [NOW_TILES], attribution: "Uydu: Esri, Maxar, Earthstar · Yükselti: Mapzen" },
    ad: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
    yer: {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
      attribution: "Yerler: Wikidata, Vikipedi, Commons",
    },
    yukselti: { type: "raster-dem", encoding: "terrarium", tileSize: 256, maxzoom: 14, tiles: [TERRAIN] },
  },
  layers: [
    { id: "zemin", type: "background", paint: { "background-color": "#0a1a24" } },
    { id: "uydu", type: "raster", source: "uydu" },
    {
      id: "sinir",
      type: "line",
      source: "ad",
      "source-layer": "boundary",
      filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
      paint: { "line-color": "#fff", "line-opacity": 0.38, "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.6, 8, 1.6] },
    },
    label("ulke", ["==", ["get", "class"], "country"], [1.5, 7], [2, 11, 6, 17], 0.9),
    label("sehir", ["==", ["get", "class"], "city"], [4, 13], [4, 12, 10, 17], 0.92),
    label("kasaba", ["in", ["get", "class"], ["literal", ["town", "village", "island"]]], [9, 15], [9, 12, 14, 15], 0.85),
    {
      id: "nokta",
      type: "circle",
      source: "yer",
      paint: {
        "circle-color": ["get", "renk"],
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 3.2, 6, 6, 12, 9],
        "circle-stroke-color": "#0b0f11",
        "circle-stroke-width": 1.5,
      },
    },
  ],
};

const LOCALE = {
  "NavigationControl.ZoomIn": "Yakınlaştır",
  "NavigationControl.ZoomOut": "Uzaklaştır",
  "NavigationControl.ResetBearing": "Kuzeye çevir",
  "AttributionControl.ToggleAttribution": "Kaynakları göster",
  "Map.Title": "Harita",
};

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = () => window.matchMedia("(max-width: 1023px)").matches;

/** Küre üstünde bu yüze bakan, yakındayken de ekrana düşebilecek yerler. */
function facing(map: MapLibre, p: Point): boolean {
  const c = map.getCenter();
  const zoom = map.getZoom();
  if (zoom > 5) return distanceKm({ en: c.lat, boy: c.lng }, p) < (40000 / 2 ** zoom) * 2.2;
  const cos = Math.sin(c.lat * RAD) * Math.sin(p.en * RAD) + Math.cos(c.lat * RAD) * Math.cos(p.en * RAD) * Math.cos((p.boy - c.lng) * RAD);
  return cos > 0.3;
}

/**
 * Uçarak gider. Merkez yerinde kalacaksa uçuş değil düz geçiş: MapLibre'nin uçuş yolu neredeyse sıfır
 * mesafede ölçeği NaN yapıp haritayı düşürebiliyor.
 */
function travel(map: MapLibre, to: { en: number; boy: number }, options: FlyToOptions) {
  const { lat, lng } = map.getCenter();
  if (distanceKm({ en: lat, boy: lng }, to) < 1) map.easeTo(options);
  else map.flyTo(options);
}

function markerElement(place: Place, open: () => void): HTMLElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "isaret";
  // Aynı yerler listede bağlantı olarak durur; klavye ve ekran okuyucu oradan gider.
  el.tabIndex = -1;
  el.setAttribute("aria-hidden", "true");
  el.style.setProperty("--renk", KINDS[place.tur].color);
  const image = document.createElement("img");
  image.alt = "";
  image.decoding = "async";
  // Kimliksiz istek: Wikimedia çerez bırakamaz.
  image.crossOrigin = "anonymous";
  image.src = photoUrl(place, "kucuk")!;
  image.onerror = () => {
    image.onerror = () => image.remove();
    image.removeAttribute("crossorigin");
    image.src = photoFallback(place);
  };
  const name = document.createElement("span");
  name.textContent = place.ad;
  el.append(image, name);
  el.addEventListener("click", open);
  return el;
}

interface Props {
  places: readonly Place[];
  selected: Place | null;
  near: Point | null;
  /** Wayback sürüm numarası; null güncel görüntü. */
  release: string | null;
  tilted: boolean;
  labels: boolean;
  onOpen: (place: Place) => void;
  onView: (view: View) => void;
  /** Seçilen yılın görüntüsü ekrana geldi. */
  onYear: (release: string | null) => void;
  onFail: () => void;
  /** Uydu servisi art arda yanıt vermeyince false, ilk görüntü gelince true. */
  onSatellite: (ok: boolean) => void;
}

export default function GizemHarita({ places, selected, near, release, tilted, labels, onOpen, onView, onYear, onFail, onSatellite }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const markers = useRef(new Map<string, Marker>());

  const fail = useEffectEvent(onFail);
  const done = useEffectEvent(onYear);
  const satellite = useEffectEvent(onSatellite);
  const open = useEffectEvent((id: string) => {
    const place = places.find((p) => p.id === id);
    if (place) onOpen(place);
  });
  const start = useEffectEvent(() =>
    selected ? { center: [selected.boy, selected.en] as [number, number], zoom: selected.yakin } : { center: [14, 32] as [number, number], zoom: small() ? 1 : 2.5 }
  );

  /** En bilinen, birbirine çakışmayan yerler fotoğrafla; kalanı nokta olarak kalır. */
  const drawMarkers = useEffectEvent((m: MapLibre) => {
    const { clientWidth: width, clientHeight: height } = m.getContainer();
    const phone = small();
    const gap = phone ? 66 : 104;
    const limit = phone ? 9 : 22;
    const taken: { x: number; y: number; half: number }[] = [];
    const keep = new Set<string>();
    const order = selected ? [selected, ...places.filter((p) => p !== selected)] : places;
    for (const place of order) {
      if (taken.length >= limit) break;
      if (!place.foto || !facing(m, place)) continue;
      const at = m.project([place.boy, place.en]);
      if (at.x < 36 || at.y < 36 || at.x > width - 36 || at.y > height - 90) continue;
      // Yazı fotoğraftan geniş olabilir; iki uzun ad yan yana düşünce birbirine binmesin.
      const half = Math.max(gap / 2, place.ad.length * (phone ? 3.6 : 3.9) + 4);
      if (taken.some((t) => Math.abs(t.x - at.x) < half + t.half && Math.abs(t.y - at.y) < gap * 0.85)) continue;
      taken.push({ x: at.x, y: at.y, half });
      keep.add(place.id);
      let marker = markers.current.get(place.id);
      if (!marker) {
        marker = new Marker({ element: markerElement(place, () => open(place.id)) }).setLngLat([place.boy, place.en]).addTo(m);
        markers.current.set(place.id, marker);
      }
      marker.getElement().classList.toggle("secili", place === selected && m.getZoom() > 8);
    }
    for (const [id, marker] of markers.current) {
      if (keep.has(id)) continue;
      marker.remove();
      markers.current.delete(id);
    }
  });
  const reportView = useEffectEvent((m: MapLibre) => {
    const bounds = m.getBounds();
    onView((p) => facing(m, p) && bounds.contains([p.boy, p.en]));
  });

  useEffect(() => {
    let m: MapLibre;
    try {
      m = new MapLibre({
        container: box.current!,
        ...start(),
        maxPitch: 75,
        attributionControl: { compact: true },
        style: STYLE,
        locale: LOCALE,
      });
    } catch {
      // WebGL kapalı: liste ve dosyalar yine çalışır.
      fail();
      return;
    }
    m.addControl(new NavigationControl({ visualizePitch: true }), "top-right");
    m.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");

    // Tek tek gelmeyen karolar haritayı bozmaz; konsola yığılmasınlar. Uydu görüntüsü art arda
    // gelmiyorsa ekran bunu söyler, ilk gelen karoda uyarı kalkar.
    let misses = 0;
    m.on("error", (e) => {
      if ((e as { sourceId?: string }).sourceId === "uydu" && ++misses === SATELLITE_MISSES) satellite(false);
    });
    m.on("sourcedata", (e) => {
      if (e.sourceId !== "uydu" || e.tile?.state !== "loaded") return;
      if (misses >= SATELLITE_MISSES) satellite(true);
      misses = 0;
    });

    const tip = new Popup({ closeButton: false, closeOnClick: false, offset: 12, className: "ipucu" });
    m.on("click", "nokta", (e) => {
      const id = e.features?.[0]?.properties.id;
      if (id) open(id);
    });
    m.on("mousemove", "nokta", (e) => {
      const f = e.features?.[0];
      if (!f || f.geometry.type !== "Point") return;
      m.getCanvas().style.cursor = "pointer";
      tip.setLngLat(f.geometry.coordinates as [number, number]).setText(f.properties.ad).addTo(m);
    });
    m.on("mouseleave", "nokta", () => {
      m.getCanvas().style.cursor = "";
      tip.remove();
    });
    let last = 0;
    m.on("move", () => {
      const now = performance.now();
      if (now - last < 160) return;
      last = now;
      drawMarkers(m);
    });
    m.on("moveend", () => {
      drawMarkers(m);
      reportView(m);
    });
    // Telefonda kaynaklar kapalı başlar; denetim onları ilk kaynak gelince kendisi açıyor.
    const fold = () => {
      const credits = m.getContainer().querySelector(".maplibregl-compact-show");
      if (!credits) return;
      credits.classList.remove("maplibregl-compact-show");
      credits.removeAttribute("open");
      m.off("sourcedata", fold);
    };
    if (small()) m.on("sourcedata", fold);
    // Stil hazır olunca; uydu karolarının hepsi beklenmez ("load" yavaş bağlantıda çok geç gelir).
    m.once("style.load", () => {
      setMap(m);
      reportView(m);
    });
    const drawn = markers.current;
    return () => {
      drawn.clear();
      setMap(null);
      m.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    map.getSource<GeoJSONSource>("yer")?.setData({
      type: "FeatureCollection",
      features: places.map((p) => ({
        type: "Feature",
        properties: { id: p.id, ad: p.ad, renk: KINDS[p.tur].color },
        geometry: { type: "Point", coordinates: [p.boy, p.en] },
      })),
    });
    drawMarkers(map);
  }, [map, places]);

  // Kabartma yalnız yakın ölçekte ve kamera durunca açılır. Hareket sürerken açılırsa yarıda kesilen
  // karolar bir daha istenmiyor ve zeminde boşluk kalıyor; küre görünümünde de sis hesaplanamıyor.
  useEffect(() => {
    if (!map) return;
    const relief = (on: boolean) => {
      if (on === Boolean(map.getTerrain())) return;
      map.setProjection({ type: on ? "mercator" : "globe" });
      map.setTerrain(on ? { source: "yukselti", exaggeration: 1.3 } : null);
    };
    const near = () => tilted && map.getZoom() >= RELIEF_ZOOM;
    let check: ReturnType<typeof setTimeout> | undefined;
    const leave = () => {
      clearTimeout(check);
      if (!near()) relief(false);
    };
    const rest = () => {
      relief(near());
      clearTimeout(check);
      // Kaydırırken yarıda kesilen karolar için yükselti yenilenir; eksikler yeniden istenir.
      check = setTimeout(() => {
        const terrain = map.getTerrain();
        if (!terrain || map.isMoving() || map.areTilesLoaded()) return;
        map.setTerrain(null);
        map.setTerrain(terrain);
      }, 1500);
    };
    map.on("zoom", leave);
    map.on("moveend", rest);
    const duration = still() ? 0 : 1400;
    if (tilted) map.easeTo({ pitch: 60, bearing: map.getBearing() + 25, zoom: Math.min(map.getZoom(), 14.5), duration });
    else {
      relief(false);
      if (map.getPitch() > 0 && !map.isMoving()) map.easeTo({ pitch: 0, duration: duration / 2 });
    }
    return () => {
      clearTimeout(check);
      map.off("zoom", leave);
      map.off("moveend", rest);
    };
  }, [map, tilted]);

  // Dosya açılınca yere iner, kapanınca yükselir. İlk açılışta harita zaten oradadır.
  const flown = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!map) return;
    const id = selected?.id ?? null;
    const before = flown.current;
    flown.current = id;
    if (before === undefined || before === id) return;
    const camera = selected
      ? { center: [selected.boy, selected.en] as [number, number], zoom: selected.yakin, pitch: 0, bearing: 0 }
      : { zoom: Math.min(map.getZoom(), small() ? 2.4 : 4.2), pitch: 0, bearing: 0 };
    if (still()) map.jumpTo(camera);
    else if (selected) travel(map, selected, { ...camera, duration: 3200, curve: 1.5 });
    else map.easeTo({ ...camera, duration: 1600 });
  }, [map, selected]);

  useEffect(() => {
    if (map && near) travel(map, near, { center: [near.boy, near.en], zoom: 5, duration: still() ? 0 : 2000 });
  }, [map, near]);

  useEffect(() => {
    if (!map) return;
    const id = release && `yil-${release}`;
    if (id && !map.getLayer(id)) {
      map.addSource(id, { type: "raster", tileSize: 256, maxzoom: 18, tiles: [YEAR_TILES(release)] });
      map.addLayer({ id, type: "raster", source: id }, "sinir");
    }
    const settle = () => {
      // Yıl geldikten sonra güncel uydu kapanır: haritayı kaydırırken iki dönem birbirine karışmasın.
      map.setLayoutProperty("uydu", "visibility", "none");
      done(release);
    };
    if (id) map.once("idle", settle);
    else map.setLayoutProperty("uydu", "visibility", "visible");
    // Önceki görüntü, yenisi üstüne gelene kadar altta kalır: siyah boşluk görünmez.
    const timer = setTimeout(
      () => {
        for (const layer of map.getStyle().layers) {
          if (!layer.id.startsWith("yil-") || layer.id === id) continue;
          map.removeLayer(layer.id);
          map.removeSource(layer.id);
        }
      },
      id ? 900 : 0
    );
    return () => {
      clearTimeout(timer);
      map.off("idle", settle);
    };
  }, [map, release]);

  useEffect(() => {
    if (!map) return;
    for (const id of LABELS) map.setLayoutProperty(id, "visibility", labels ? "visible" : "none");
  }, [map, labels]);

  return <div ref={box} className="gizem-harita !absolute inset-0" data-hazir={map ? "" : undefined} />;
}
