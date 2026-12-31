// Altlıklar: iki sade harita ve motorun karşılaştırdığı uydu kaynaklarının kendileri. Bir bulgu,
// motorun baktığı görüntünün aynısıyla haritada görülebilir.
export type BasemapId = "light" | "dark" | "esri" | "maptiler" | "ign";

interface Basemap {
  label: string;
  hint?: string;
  tiles?: string[];
  attribution?: string;
  maxzoom?: number;
}

const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPLIBRE_TOKEN;

export const MAP_STYLES = {
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
} as const;

const ALL: Record<BasemapId, Basemap> = {
  light: { label: "Açık harita" },
  dark: { label: "Koyu harita" },
  esri: {
    label: "Esri uydu",
    // blankTile=false: görüntü olmayan yerde "Map data not yet available" resmi yerine 404 gelir.
    tiles: [
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false",
    ],
    attribution: "Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxzoom: 19,
  },
  maptiler: {
    label: "MapTiler uydu",
    tiles: MAPTILER_KEY
      ? [`https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=${MAPTILER_KEY}`]
      : undefined,
    attribution: "© MapTiler © OpenStreetMap contributors",
    maxzoom: 20,
  },
  ign: {
    label: "IGN ortofoto",
    hint: "Yalnız Fransa",
    tiles: [
      "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg",
    ],
    attribution: "© IGN – Géoplateforme",
    maxzoom: 19,
  },
};

/** Bu kurulumda kullanılabilen altlıklar: MapTiler yalnız anahtar varsa görünür. */
export const BASEMAPS = (Object.entries(ALL) as [BasemapId, Basemap][]).filter(
  ([id, b]) => id === "light" || id === "dark" || b.tiles
);

export const basemap = (id: BasemapId): Basemap => ALL[id];
