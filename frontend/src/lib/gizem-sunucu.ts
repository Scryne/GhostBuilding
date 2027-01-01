// Yalnız sunucu bileşenleri, site haritası ve testler kullanır: bütün kayıtlar tarayıcı paketine
// girmesin diye istemci bileşeninden içe aktarılmaz.
import all from "../../veri/yerler.json";
import { KIND_ORDER, type Kind, type Place, type PlaceFile } from "./gizem";

export type PlaceRecord = Place & PlaceFile;
export const ALL_PLACES = all as PlaceRecord[];
const byId = new Map(ALL_PLACES.map((p) => [p.id, p]));
export const findPlace = (id: string): PlaceRecord | null => byId.get(id) ?? null;

export const KIND_COUNTS = Object.fromEntries(
  KIND_ORDER.map((kind) => [kind, ALL_PLACES.filter((p) => p.tur === kind).length])
) as Record<Kind, number>;

/** Dizin inene kadar listede görünen ilk yerler; uzun metinleri taşımaz. */
export const FIRST_PLACES: Place[] = ALL_PLACES.slice(0, 24).map((p) => {
  const place: Partial<PlaceRecord> = { ...p };
  delete place.anlatilan;
  delete place.bilinen;
  delete place.kaynak;
  return place as Place;
});
