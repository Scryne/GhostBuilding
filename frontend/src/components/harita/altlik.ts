// Haritanın kendi stili: hazır kabartma + OpenFreeMap vektörü. Vektör kaynağı düşerse kabartma,
// işaretler ve uydu altlıkları çalışmaya devam eder.
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import { EUROPE_BOUNDS, WORLD_MAX } from "./kabartma";

export const TILE_HOST = "https://tiles.openfreemap.org";
/** Etiketlerin en altındaki katman: uydu altlığı ve izler bunun altına girer. */
export const LABELS_START = "yol-adi";

const LIGHT = {
  sea: "#8fc0c5",
  water: "#97c6ca",
  land: "#e0e8d0",
  green: "#c2d8b4",
  field: "#e4e6c4",
  built: "#d9dccf",
  building: "#c0c8bd",
  road: "#ffffff",
  casing: "#b9c7b6",
  rail: "#a9b8b2",
  runway: "#f7f7f2",
  border: "#5c7f7b",
  text: "#173f49",
  halo: "rgba(244,250,245,0.88)",
};
const DARK: typeof LIGHT = {
  sea: "#0d2f3b",
  water: "#0f3543",
  land: "#1d3a40",
  green: "#1f4243",
  field: "#223f42",
  built: "#263f45",
  building: "#335056",
  road: "#4b6b71",
  casing: "#16323a",
  rail: "#5a777b",
  runway: "#6e898c",
  border: "#8fb0b0",
  text: "#dcebe7",
  halo: "rgba(10,40,50,0.85)",
};

type Expr = never; // MapLibre ifadeleri iç içe demetlerdir; burada yazımı kısa tutmak için tek yerde daraltılır.
const e = (...parts: unknown[]) => parts as Expr;
const byZoom = (...stops: number[]) => e("interpolate", ["linear"], ["zoom"], ...stops);
/** Türkçe ad, yoksa Latin harfli ad. */
const NAME = e("coalesce", ["get", "name:tr"], ["get", "name:latin"], ["get", "name"]);

export function mapStyle(dark: boolean, origin: string): StyleSpecification {
  const c = dark ? DARK : LIGHT;
  const relief = (id: string, source: string): LayerSpecification => ({
    id,
    type: "raster",
    source,
    paint: {
      "raster-fade-duration": 120,
      "raster-opacity": byZoom(8, 1, 11.5, 0),
      ...(dark ? { "raster-brightness-max": 0.34, "raster-saturation": -0.25, "raster-contrast": 0.12 } : { "raster-saturation": -0.08 }),
    },
  });
  const vector = { source: "vektor" } as const;
  const place = (id: string, cls: string[], size: Expr, opts: { min?: number; max?: number; bold?: boolean } = {}): LayerSpecification => ({
    id,
    type: "symbol",
    ...vector,
    "source-layer": "place",
    minzoom: opts.min ?? 0,
    maxzoom: opts.max ?? 24,
    filter: e("match", ["get", "class"], cls, true, false),
    layout: {
      "text-field": NAME,
      "text-font": [opts.bold ? "Noto Sans Bold" : "Noto Sans Regular"],
      "text-size": size,
      "text-max-width": 8,
      "text-padding": 6,
      "symbol-sort-key": e("coalesce", ["get", "rank"], 99),
    },
    paint: { "text-color": c.text, "text-halo-color": c.halo, "text-halo-width": 1.4 },
  });
  const road = (id: string, classes: string[], width: Expr, min: number, color = c.road): LayerSpecification => ({
    id,
    type: "line",
    ...vector,
    "source-layer": "transportation",
    minzoom: min,
    filter: e("match", ["get", "class"], classes, true, false),
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": width, "line-opacity": byZoom(min, 0, min + 1, 1) },
  });

  return {
    version: 8,
    glyphs: `${TILE_HOST}/fonts/{fontstack}/{range}.pbf`,
    sources: {
      kabartma: { type: "raster", tiles: [`${origin}/kabartma/{z}/{x}/{y}.webp`], tileSize: 512, maxzoom: WORLD_MAX },
      "kabartma-avrupa": {
        type: "raster",
        tiles: [`${origin}/kabartma/{z}/{x}/{y}.webp`],
        tileSize: 512,
        minzoom: 5,
        maxzoom: 6,
        bounds: EUROPE_BOUNDS,
      },
      vektor: { type: "vector", url: `${TILE_HOST}/planet` },
    },
    layers: [
      { id: "zemin", type: "background", paint: { "background-color": e("interpolate", ["linear"], ["zoom"], 8, c.sea, 11, c.land) } },
      relief("kabartma", "kabartma"),
      { ...relief("kabartma-avrupa", "kabartma-avrupa"), minzoom: 5 } as LayerSpecification,
      {
        id: "yesil",
        type: "fill",
        ...vector,
        "source-layer": "landcover",
        minzoom: 8,
        filter: e("match", ["get", "class"], ["wood", "grass", "farmland"], true, false),
        paint: { "fill-color": e("match", ["get", "class"], "farmland", c.field, c.green), "fill-opacity": byZoom(8, 0, 11.5, 0.9) },
      },
      {
        id: "yerlesim",
        type: "fill",
        ...vector,
        "source-layer": "landuse",
        minzoom: 9,
        paint: { "fill-color": c.built, "fill-opacity": byZoom(9, 0, 12, 0.7) },
      },
      { id: "su", type: "fill", ...vector, "source-layer": "water", paint: { "fill-color": c.water, "fill-opacity": byZoom(4, 0, 7, 0.45, 10, 1) } },
      {
        id: "akarsu",
        type: "line",
        ...vector,
        "source-layer": "waterway",
        minzoom: 6,
        paint: { "line-color": c.water, "line-width": byZoom(6, 0.8, 14, 3) },
      },
      { id: "pist-alani", type: "fill", ...vector, "source-layer": "aeroway", minzoom: 10, filter: e("==", ["geometry-type"], "Polygon"), paint: { "fill-color": c.runway, "fill-opacity": 0.7 } },
      {
        id: "pist",
        type: "line",
        ...vector,
        "source-layer": "aeroway",
        minzoom: 10,
        filter: e("==", ["geometry-type"], "LineString"),
        paint: { "line-color": c.runway, "line-width": e("interpolate", ["exponential", 2], ["zoom"], 10, ["match", ["get", "class"], "runway", 1.2, 0.4], 17, ["match", ["get", "class"], "runway", 46, 14]) },
      },
      { id: "bina", type: "fill", ...vector, "source-layer": "building", minzoom: 13, paint: { "fill-color": c.building, "fill-opacity": byZoom(13, 0, 14.5, 1) } },
      road("yol-kenar", ["motorway", "trunk", "primary", "secondary"], byZoom(9, 1.6, 13, 5.5, 17, 19), 9, c.casing),
      road("yol-ince", ["minor", "service", "track", "path"], byZoom(12, 0.6, 15, 2.5, 17, 7), 12),
      road("yol-orta", ["tertiary", "secondary"], byZoom(9, 0.6, 13, 2.6, 17, 13), 9),
      road("yol-ana", ["motorway", "trunk", "primary"], byZoom(6, 0.6, 10, 1.6, 13, 3.8, 17, 16), 6),
      road("demiryolu", ["rail"], byZoom(10, 0.6, 16, 2), 10, c.rail),
      {
        id: "sinir",
        type: "line",
        ...vector,
        "source-layer": "boundary",
        filter: e("all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]),
        paint: { "line-color": c.border, "line-width": byZoom(2, 0.5, 8, 1.4), "line-opacity": 0.6, "line-dasharray": [3, 2] },
      },
      {
        id: LABELS_START,
        type: "symbol",
        ...vector,
        "source-layer": "transportation_name",
        minzoom: 13.5,
        layout: { "symbol-placement": "line", "text-field": NAME, "text-font": ["Noto Sans Regular"], "text-size": 12 },
        paint: { "text-color": c.text, "text-halo-color": c.halo, "text-halo-width": 1.4 },
      },
      place("yer-koy", ["village", "suburb", "hamlet"], byZoom(10, 11, 15, 14), { min: 10 }),
      place("yer-kasaba", ["town"], byZoom(7, 11, 14, 16), { min: 7 }),
      place("yer-sehir", ["city"], byZoom(4, 11.5, 12, 19), { min: 4, max: 15 }),
      place("yer-ulke", ["country"], byZoom(2, 11, 6, 16), { min: 1.5, max: 6.5, bold: true }),
    ],
  };
}
