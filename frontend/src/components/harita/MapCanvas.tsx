"use client";

// Harita tuvali. Yalnız tarayıcıda, kabuk çizildikten sonra yüklenir (MapScreen → next/dynamic).
import { useCallback, useMemo, useState } from "react";
import Map, {
  AttributionControl,
  Layer,
  Popup,
  Source,
  type MapLayerMouseEvent,
  type ViewStateChangeEvent,
} from "react-map-gl/maplibre";
import { setWorkerUrl, type GeoJSONSource, type Map as MapLibre } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { INK, MARK } from "@/lib/domain";
import { formatCoords, formatScore } from "@/lib/format";
import { tileAt, tileRing } from "@/lib/tile";
import type { AnomalyListItem, MapBounds } from "@/lib/types";
import { useAnomalyDetail, useMapAnomalies } from "@/hooks/useAnomaly";
import { writeUrlSearch } from "@/hooks/useUrlSearch";
import { CategoryTag } from "@/components/ui/CategoryMark";
import { MAP_STYLES, basemap } from "./basemaps";
import { CLUSTER_IMAGE, MARKER_RATIO, drawMissing, markerId } from "./marker";
import { INITIAL_VIEW, parseView, useMapState, viewToSearch } from "./state";

// Paketleyici MapLibre 6 worker'ını yayımlamadığı için public/maplibre/ altından yüklenir
// (scripts/copy-maplibre-worker.mjs).
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const POINTS = "bulgular";
const CLUSTERS = "kumeler";
/** Motor her taramayı bu zoom'daki tek karoda yapar (backend: analysis_zoom). */
export const ANALYSIS_ZOOM = 16;

function readBounds(map: MapLibre): MapBounds {
  const b = map.getBounds();
  return { north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() };
}

const square = (lat: number, lng: number) => ({
  type: "Feature" as const,
  properties: {},
  geometry: { type: "Polygon" as const, coordinates: [tileRing(tileAt(lat, lng, ANALYSIS_ZOOM))] },
});

export default function MapCanvas() {
  const { mapRef, search, setReady, bounds, setBounds, selectedId, select, categories, minScore, basemapId } = useMapState();
  const { data } = useMapAnomalies(bounds, minScore);
  const { data: selected } = useAnomalyDetail(selectedId);
  const [hover, setHover] = useState<AnomalyListItem | null>(null);
  const [center, setCenter] = useState<{ lat: number; lng: number; zoom: number } | null>(null);

  const visible = useMemo(() => (data?.data ?? []).filter((a) => categories.includes(a.category)), [data, categories]);
  const points = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: visible.map((a) => ({
        type: "Feature" as const,
        properties: { id: a.id, icon: markerId(a.category), score: a.confidence_score },
        geometry: { type: "Point" as const, coordinates: [a.lng, a.lat] },
      })),
    }),
    [visible]
  );

  const settle = useCallback(
    (map: MapLibre) => {
      setBounds(readBounds(map));
      const c = map.getCenter().wrap();
      setCenter({ lat: c.lat, lng: c.lng, zoom: map.getZoom() });
    },
    [setBounds]
  );

  const onMoveEnd = (e: ViewStateChangeEvent) => {
    settle(e.target);
    const c = e.target.getCenter().wrap();
    const view = { latitude: c.lat, longitude: c.lng, zoom: e.target.getZoom() };
    writeUrlSearch(viewToSearch(window.location.search, view), "replace");
  };

  const onHover = (e: MapLayerMouseEvent) => {
    const id = e.features?.find((f) => f.layer.id === POINTS)?.properties?.id as string | undefined;
    e.target.getCanvas().style.cursor = e.features?.length ? "pointer" : "crosshair";
    setHover((prev) => (prev?.id === id ? prev : (visible.find((a) => a.id === id) ?? null)));
  };

  const onClick = (e: MapLayerMouseEvent) => {
    const feature = e.features?.[0];
    if (!feature) return;
    if (feature.layer.id === CLUSTERS && feature.geometry.type === "Point") {
      const target = feature.geometry.coordinates as [number, number];
      const source = e.target.getSource("anomalies") as GeoJSONSource | undefined;
      source
        ?.getClusterExpansionZoom(feature.properties?.cluster_id as number)
        .then((zoom) => mapRef.current?.easeTo({ center: target, zoom: zoom + 0.5, duration: 600 }))
        .catch(() => undefined); // küme bu arada yeniden hesaplanmış: tıklama boşa düşer
      return;
    }
    if (feature.properties?.id) {
      setHover(null);
      select(feature.properties.id as string);
    }
  };

  if (search === null) return null;
  const raster = basemap(basemapId);

  return (
    <Map
      ref={mapRef}
      initialViewState={parseView(search) ?? INITIAL_VIEW}
      mapStyle={basemapId === "light" ? MAP_STYLES.light : MAP_STYLES.dark}
      interactiveLayerIds={[POINTS, CLUSTERS]}
      onLoad={(e) => {
        const map = e.target;
        map.getCanvas().style.cursor = "crosshair";
        settle(map);
        setReady(true);
      }}
      onStyleData={(e) => {
        // Çözücü haritaya bağlıdır, stile değil: altlık değişse de işaretler yeniden çizilir.
        const map = e.target;
        map.setMissingStyleImageResolver((id) => {
          const image = drawMissing(id);
          if (image && !map.hasImage(id)) map.addImage(id, image, { pixelRatio: MARKER_RATIO });
        });
        // CARTO ülke adlarını tarayıcının diline göre büyütür: Türkçede "BELGİUM" çıkar.
        for (const layer of map.getStyle()?.layers ?? []) {
          if (layer.type === "symbol" && map.getLayoutProperty(layer.id, "text-transform")) {
            map.setLayoutProperty(layer.id, "text-transform", undefined);
          }
        }
      }}
      onMoveEnd={onMoveEnd}
      onMouseMove={onHover}
      onMouseOut={() => setHover(null)}
      onClick={onClick}
      attributionControl={false}
      minZoom={2}
      maxZoom={19}
      dragRotate={false}
      pitchWithRotate={false}
      touchPitch={false}
      style={{ width: "100%", height: "100%" }}
    >
      {/* Kaynak atıfları kullanım koşulu gereği her altlıkta görünür. */}
      <AttributionControl compact position="top-right" />

      {/* Taramanın bakacağı karo: kullanıcı neyi taradığını görür. */}
      <Source
        id="tarama"
        type="geojson"
        data={{ type: "FeatureCollection", features: center && center.zoom >= 12 ? [square(center.lat, center.lng)] : [] }}
      >
        <Layer id="tarama-karosu" type="line" paint={{ "line-color": "#fff", "line-width": 4, "line-opacity": 0.85 }} />
        <Layer id="tarama-cizgi" type="line" paint={{ "line-color": INK, "line-width": 1.5, "line-dasharray": [3, 2] }} />
      </Source>

      <Source
        id="secili"
        type="geojson"
        data={{ type: "FeatureCollection", features: selected ? [square(selected.lat, selected.lng)] : [] }}
      >
        <Layer id="secili-zemin" type="line" paint={{ "line-color": "#fff", "line-width": 5 }} />
        <Layer id="secili-karo" type="line" paint={{ "line-color": MARK, "line-width": 2.5 }} />
      </Source>

      <Source id="anomalies" type="geojson" data={points} cluster clusterMaxZoom={13} clusterRadius={42}>
        <Layer
          id={CLUSTERS}
          type="symbol"
          filter={["has", "point_count"]}
          layout={{
            "icon-image": CLUSTER_IMAGE,
            "icon-size": ["step", ["get", "point_count"], 1, 10, 1.2, 50, 1.45],
            "icon-allow-overlap": true,
            "text-field": ["get", "point_count_abbreviated"],
            "text-font": ["Open Sans Bold"],
            "text-size": 13,
            "text-allow-overlap": true,
          }}
          paint={{ "text-color": "#fff" }}
        />
        <Layer
          id={`${POINTS}-secili`}
          type="circle"
          filter={["==", ["get", "id"], selectedId ?? ""]}
          paint={{ "circle-radius": 19, "circle-opacity": 0, "circle-stroke-width": 3, "circle-stroke-color": MARK }}
        />
        <Layer
          id={POINTS}
          type="symbol"
          filter={["!", ["has", "point_count"]]}
          layout={{
            "icon-image": ["get", "icon"],
            "icon-size": ["interpolate", ["linear"], ["get", "score"], 50, 0.95, 100, 1.35],
            "icon-allow-overlap": true,
            "symbol-sort-key": ["get", "score"],
          }}
        />
      </Source>

      {/* En sonda durur: altına gireceği katman ondan önce eklenmiş olmalı. */}
      {raster.tiles && (
        <Source
          key={basemapId}
          id={`altlik-${basemapId}`}
          type="raster"
          tiles={raster.tiles}
          tileSize={256}
          maxzoom={raster.maxzoom}
          attribution={raster.attribution}
        >
          <Layer id={`altlik-${basemapId}`} type="raster" beforeId="tarama-karosu" />
        </Source>
      )}

      {hover && (
        <Popup longitude={hover.lng} latitude={hover.lat} closeButton={false} closeOnClick={false} offset={18} maxWidth="260px">
          <div className="space-y-1 bg-raised p-3 font-sans text-sm text-ink">
            <CategoryTag category={hover.category} />
            <p className="font-semibold leading-snug">{hover.location_label ?? hover.title ?? "Adsız konum"}</p>
            <p className="type-data flex justify-between gap-4 text-muted">
              <span>{formatCoords(hover.lat, hover.lng)}</span>
              <span className="text-ink">{formatScore(hover.confidence_score)} / 100</span>
            </p>
          </div>
        </Popup>
      )}
    </Map>
  );
}
