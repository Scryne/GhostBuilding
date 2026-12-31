// Altlıklar: kendi haritamızın açık ve koyu hali ile motorun karşılaştırdığı uydu kaynakları. Bir bulgu,
// motorun baktığı görüntünün aynısıyla haritada görülebilir.
export type BasemapId = "light" | "dark" | "esri" | "maptiler" | "ign";

interface Basemap {
  label: string;
  hint?: string;
  /** Seçicideki küçük resim (depodan gelir). */
  preview: string;
  tiles?: string[];
  attribution?: string;
  maxzoom?: number;
}

const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPLIBRE_TOKEN;

const ALL: Record<BasemapId, Basemap> = {
  light: { label: "Kabartma", preview: "/kabartma/5/16/11.webp" },
  dark: { label: "Koyu kabartma", preview: "/kabartma/5/16/11.webp" },
  esri: {
    label: "Esri uydu",
    preview: "/karo/brest_esri.webp",
    // blankTile=false: görüntü olmayan yerde "Map data not yet available" resmi yerine 404 gelir.
    tiles: [
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false",
    ],
    attribution: "Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxzoom: 19,
  },
  maptiler: {
    label: "MapTiler uydu",
    preview: "/karo/brest_maptiler.webp",
    tiles: MAPTILER_KEY
      ? [`https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=${MAPTILER_KEY}`]
      : undefined,
    attribution: "© MapTiler © OpenStreetMap contributors",
    maxzoom: 20,
  },
  ign: {
    label: "IGN ortofoto",
    hint: "Yalnız Fransa",
    preview: "/karo/brest_ign.webp",
    tiles: [
      "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg",
    ],
    attribution: "© IGN – Géoplateforme (Licence Ouverte Etalab 2.0)",
    maxzoom: 19,
  },
};

/** Bu kurulumda kullanılabilen altlıklar: MapTiler yalnız anahtar varsa görünür. */
export const BASEMAPS = (Object.entries(ALL) as [BasemapId, Basemap][]).filter(
  ([id, b]) => id === "light" || id === "dark" || b.tiles
);

export const basemap = (id: BasemapId): Basemap => ALL[id];
export const isBasemap = (id: string | null): id is BasemapId => BASEMAPS.some(([key]) => key === id);

/** Kendi haritamızın kaynakları; her altlıkta etiketler bunlardan gelir. */
export const MAP_CREDITS = "OpenFreeMap © OpenMapTiles, veri: © OpenStreetMap katkıcıları";
export const RELIEF_CREDITS = "Kabartma: AWS Terrain Tiles (SRTM, GMTED2010, ETOPO1, EU-DEM)";
