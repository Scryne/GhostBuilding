"use client";

// Harita tuvali. Yalnız tarayıcıda, kabuk çizildikten sonra yüklenir (MapScreen → next/dynamic).
import { useCallback, useEffect, useMemo, useState } from "react";
import Map, { Layer, Marker, Popup, Source, type ViewStateChangeEvent } from "react-map-gl/maplibre";
import { setWorkerUrl, type Map as MapLibre } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { CATEGORIES, INK, byProvider } from "@/lib/domain";
import { formatCoords, formatScore } from "@/lib/format";
import { isUnusual } from "@/lib/score";
import { tileAt, tileRing } from "@/lib/tile";
import { placeById, placeScore, placeTiles, quietPlacesExcept, shortName } from "@/lib/yerler";
import type { MapBounds } from "@/lib/types";
import { cn } from "@/lib/cn";
import { useAnomalyDetail, useMapAnomalies } from "@/hooks/useAnomaly";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { writeUrlSearch } from "@/hooks/useUrlSearch";
import { Istif } from "@/components/istif/Istif";
import { stackBox } from "@/components/istif/geometri";
import { LABELS_START, mapStyle } from "./altlik";
import { basemap } from "./basemaps";
import { clusterPins, type Cluster, type Pin } from "./kume";
import { INITIAL_VIEW, PHONE_VIEW, parseView, useMapState, viewToSearch } from "./state";

// Paketleyici MapLibre 6 worker'ını yayımlamadığı için public/maplibre/ altından yüklenir
// (scripts/copy-maplibre-worker.mjs).
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

/** Motor her taramayı bu zoom'daki tek karoda yapar (backend: analysis_zoom). */
export const ANALYSIS_ZOOM = 16;
const MAX_ZOOM = 19;
const SPACER = "bosluk";
const LABEL = 30;

interface Item extends Pin {
  id: string;
  kind: "bulgu" | "yer";
  lat: number;
  lng: number;
  name: string;
  note: string;
  tiles: { provider: string; image_url: string }[];
  size: number;
}

function readBounds(map: MapLibre): MapBounds {
  const b = map.getBounds();
  return { north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() };
}

const square = (lat: number, lng: number) => ({
  type: "Feature" as const,
  properties: {},
  geometry: { type: "Polygon" as const, coordinates: [tileRing(tileAt(lat, lng, ANALYSIS_ZOOM))] },
});

/** Adın çevresindeki hap; ölçmek yerine harf sayısından kestirilir, "+n" için de yer bırakılır. */
const labelWidth = (i: { name: string; lat: number; lng: number; score: number }) =>
  Math.min(160, 56 + shortName(i.name, i.lat, i.lng).length * 7 + (isUnusual(i.score) ? 22 : 0));

/** Dünya pikseli: kümeleme haritanın o anki kaymasından bağımsızdır. */
function worldPixel(lat: number, lng: number, zoom: number) {
  const n = 512 * 2 ** zoom;
  return { x: ((lng + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n };
}

export default function MapCanvas() {
  const state = useMapState();
  const { mapRef, search, setReady, bounds, setBounds, selectedId, select, placeId, selectPlace, basemapId, showQuiet, minScore } = state;
  const { data } = useMapAnomalies(bounds, state);
  const { data: selected } = useAnomalyDetail(selectedId);
  const wide = useMediaQuery("(min-width: 1024px)");
  const [zoom, setZoom] = useState<number | null>(null);
  const [center, setCenter] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const [hover, setHover] = useState<Item | null>(null);
  const [members, setMembers] = useState<Cluster<Item> | null>(null);

  const start = useMemo(() => (search === null ? null : (parseView(search) ?? (wide ? INITIAL_VIEW : PHONE_VIEW))), [search, wide]);
  const level = zoom ?? start?.zoom ?? INITIAL_VIEW.zoom;
  const place = placeById(placeId);

  const items = useMemo<Item[]>(() => {
    const unit = wide ? 1 : 0.82;
    const make = (i: Omit<Item, keyof Pin | "size"> & { score: number }): Item => {
      const size = (isUnusual(i.score) ? 66 : i.score > 0 ? 50 : 34) * unit;
      const box = stackBox(size, Math.max(1, i.tiles.length), i.score);
      return { ...i, ...worldPixel(i.lat, i.lng, level), key: `${i.kind}-${i.id}`, size, width: Math.max(44, box.width, i.score > 0 ? labelWidth(i) : 0), height: Math.max(44, box.height + (i.score > 0 ? LABEL : 0)) };
    };
    const records = data?.data ?? [];
    const quiet = showQuiet ? quietPlacesExcept(records).filter((p) => placeScore(p) >= minScore) : [];
    return [
      ...records.map((a) =>
        make({
          id: a.id,
          kind: "bulgu",
          lat: a.lat,
          lng: a.lng,
          score: a.confidence_score,
          name: a.location_label ?? a.title ?? "Adsız konum",
          note: CATEGORIES[a.category].label,
          tiles: byProvider(a.tiles ?? []),
        })
      ),
      ...quiet.map((p) =>
        make({
          id: p.id,
          kind: "yer",
          lat: p.lat,
          lng: p.lng,
          score: placeScore(p),
          name: p.short,
          note: "Referans yeri, çizginin altında",
          tiles: placeTiles(p),
        })
      ),
    ];
  }, [data, showQuiet, minScore, level, wide]);

  const selectedKey = selectedId ? `bulgu-${selectedId}` : placeId ? `yer-${placeId}` : null;
  const clusters = useMemo(() => clusterPins(items, selectedKey), [items, selectedKey]);
  const spacers = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: clusters.map(({ lead }) => ({
        type: "Feature" as const,
        properties: { w: lead.width / 16, h: lead.height / 16, score: lead.score },
        geometry: { type: "Point" as const, coordinates: [lead.lng, lead.lat] },
      })),
    }),
    [clusters]
  );

  // Panel haritanın üstünde durur: "merkez" (nişan) görünen alanın ortasıdır.
  const padding = useMemo(() => (wide ? { top: 0, bottom: 0, left: 0, right: 460 } : { top: 60, bottom: 220, left: 0, right: 0 }), [wide]);
  useEffect(() => {
    mapRef.current?.getMap().jumpTo({ padding });
  }, [padding, mapRef]);

  const settle = useCallback(
    (map: MapLibre) => {
      setBounds(readBounds(map));
      setZoom(map.getZoom());
      const c = map.getCenter().wrap();
      setCenter({ lat: c.lat, lng: c.lng, zoom: map.getZoom() });
    },
    [setBounds]
  );

  const onMoveEnd = (e: ViewStateChangeEvent) => {
    settle(e.target);
    const c = e.target.getCenter().wrap();
    writeUrlSearch(viewToSearch(window.location.search, { latitude: c.lat, longitude: c.lng, zoom: e.target.getZoom() }), "replace");
  };

  const open = (item: Item) => {
    setMembers(null);
    setHover(null);
    if (item.kind === "bulgu") select(item.id);
    else selectPlace(item.id);
  };

  const press = (cluster: Cluster<Item>) => {
    if (cluster.rest.length === 0) {
      open(cluster.lead);
      return;
    }
    const all = [cluster.lead, ...cluster.rest];
    const [lats, lngs] = [all.map((i) => i.lat), all.map((i) => i.lng)];
    const [w, e, s, n] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)];
    // Aynı karodaki kayıtlar yakınlaşınca da ayrılmaz: üyeleri listele.
    const a = worldPixel(n, w, MAX_ZOOM - 1);
    const b = worldPixel(s, e, MAX_ZOOM - 1);
    if (level >= MAX_ZOOM - 1 || Math.hypot(a.x - b.x, a.y - b.y) < 90) {
      setMembers(cluster);
      return;
    }
    mapRef.current?.fitBounds([w, s, e, n], {
      padding: { top: 150, bottom: 90, left: 90, right: 90 },
      maxZoom: MAX_ZOOM - 1,
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 700,
    });
  };

  const raster = basemap(basemapId);
  const dark = basemapId !== "light";
  const style = useMemo(() => (typeof window === "undefined" ? undefined : mapStyle(dark, window.location.origin)), [dark]);
  if (start === null) return null;
  const outlined = selected ?? place;

  return (
    <Map
      ref={mapRef}
      initialViewState={{ ...start, padding }}
      mapStyle={style}
      onStyleData={(e) => {
        const map = e.target;
        if (!map.hasImage(SPACER)) map.addImage(SPACER, { width: 16, height: 16, data: new Uint8Array(16 * 16 * 4) });
        // "load" bütün kaynakları bekler; vektör kaynağı düşse de denetimler açılmalı.
        if (center === null) {
          map.getCanvas().style.cursor = "crosshair";
          settle(map);
          setReady(true);
        }
      }}
      onError={() => undefined} // Düşen karo haritayı durdurmaz; kabartma ve işaretler kalır.
      onZoom={(e) => {
        const z = e.viewState.zoom;
        if (Math.abs(z - level) > 0.2) setZoom(z);
      }}
      onMoveEnd={onMoveEnd}
      onClick={() => setMembers(null)}
      attributionControl={false}
      minZoom={2}
      maxZoom={MAX_ZOOM}
      maxPitch={60}
      dragRotate={false}
      pitchWithRotate={false}
      touchPitch={false}
      style={{ width: "100%", height: "100%" }}
    >
      {raster.tiles && (
        <Source key={basemapId} id={`altlik-${basemapId}`} type="raster" tiles={raster.tiles} tileSize={256} maxzoom={raster.maxzoom}>
          <Layer id={`altlik-${basemapId}`} type="raster" beforeId={LABELS_START} />
        </Source>
      )}

      {/* Taramanın bakacağı karo: kullanıcı neyi taradığını görür. */}
      <Source
        id="tarama"
        type="geojson"
        data={{ type: "FeatureCollection", features: center && center.zoom >= 12 ? [square(center.lat, center.lng)] : [] }}
      >
        <Layer id="tarama-karosu" type="line" paint={{ "line-color": "#fff", "line-width": 6 }} />
        <Layer id="tarama-cizgi" type="line" paint={{ "line-color": INK, "line-width": 2, "line-dasharray": [3, 2] }} />
      </Source>

      <Source id="secili" type="geojson" data={{ type: "FeatureCollection", features: outlined ? [square(outlined.lat, outlined.lng)] : [] }}>
        <Layer id="secili-zemin" type="line" paint={{ "line-color": "#fff", "line-width": 8 }} />
        <Layer id="secili-karo" type="line" paint={{ "line-color": INK, "line-width": 4 }} />
      </Source>

      {/* Görünmez yer tutucular: yer adları istiflerin altında yarım kalmaz, başka yere kayar ya da çekilir. */}
      <Source id="istif-yeri" type="geojson" data={spacers}>
        {[0, 1].map((row) => (
          <Layer
            key={row}
            id={`istif-yeri-${row}`}
            type="symbol"
            filter={[">", ["get", "h"], ["*", ["get", "w"], row]]}
            layout={{
              "icon-image": SPACER,
              "icon-size": ["get", "w"],
              "icon-offset": [0, -16 * (row + 0.5)],
              "icon-allow-overlap": true,
            }}
          />
        ))}
      </Source>

      {clusters.map((c) => (
        <Marker
          key={c.lead.key}
          longitude={c.lead.lng}
          latitude={c.lead.lat}
          anchor="bottom"
          style={{ zIndex: c.lead.key === selectedKey ? 3 : isUnusual(c.lead.score) ? 2 : 1 }}
        >
          <Pinned cluster={c} selected={c.lead.key === selectedKey} onPress={() => press(c)} onHover={setHover} />
        </Marker>
      ))}

      {hover && !members && (
        <Popup longitude={hover.lng} latitude={hover.lat} closeButton={false} closeOnClick={false} anchor="top" offset={8} maxWidth="280px" className="kart">
          <p className="font-display text-base font-bold leading-snug">{hover.name}</p>
          <p className="text-sm text-muted">{hover.note}</p>
          <p className="nums mt-1 flex justify-between gap-5 text-sm">
            <span className="text-muted">{formatCoords(hover.lat, hover.lng)}</span>
            <span className="font-semibold">{formatScore(hover.score)} / 100</span>
          </p>
        </Popup>
      )}

      {members && (
        <Popup longitude={members.lead.lng} latitude={members.lead.lat} closeOnClick={false} onClose={() => setMembers(null)} anchor="top" offset={8} maxWidth="300px" className="kart">
          <p className="pr-8 font-display text-base font-bold">Bu karoda {members.rest.length + 1} kayıt</p>
          <ul className="mt-2 max-h-56 overflow-y-auto">
            {[members.lead, ...members.rest].map((i) => (
              <li key={i.key}>
                <button type="button" onClick={() => open(i)} className="flex min-h-11 w-full items-center justify-between gap-4 rounded-sm px-2 text-left text-sm font-semibold hover:bg-tint">
                  <span className="truncate">{i.name}</span>
                  <span className="nums">{formatScore(i.score)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Popup>
      )}
    </Map>
  );
}

function Pinned({
  cluster,
  selected,
  onPress,
  onHover,
}: {
  cluster: Cluster<Item>;
  selected: boolean;
  onPress: () => void;
  onHover: (item: Item | null) => void;
}) {
  const { lead, rest } = cluster;
  const labelled = lead.score > 0 || selected || rest.length > 0;
  return (
    <button
      type="button"
      aria-label={
        rest.length > 0
          ? `${lead.name} ve ${rest.length} yer daha. Yakınlaştır.`
          : `${lead.name}, ${lead.note}, puan ${formatScore(lead.score)}`
      }
      aria-pressed={selected}
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      onMouseEnter={() => onHover(rest.length ? null : lead)}
      onMouseLeave={() => onHover(null)}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover(rest.length ? null : lead)}
      onBlur={() => onHover(null)}
      className={cn("press group flex min-h-11 min-w-11 flex-col items-center justify-end rounded-md pt-2", selected && "[&_.leaf]:shadow-[0_0_0_2.5px_#FFB547]")}
    >
      <Istif tiles={lead.tiles} score={lead.score} size={lead.size} />
      {labelled && (
        <span
          className={cn(
            "nums -mt-1 flex max-w-40 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[0.8125rem] font-semibold shadow-pill",
            selected ? "bg-ink text-ground" : "bg-surface text-ink"
          )}
        >
          <span className="truncate">{shortName(lead.name, lead.lat, lead.lng)}</span>
          {isUnusual(lead.score) && <span className={selected ? "" : "text-mark"}>{Math.round(lead.score)}</span>}
          {rest.length > 0 && <span className={cn("rounded-full px-1.5", selected ? "bg-ground/15" : "bg-rule")}>+{rest.length}</span>}
        </span>
      )}
    </button>
  );
}
