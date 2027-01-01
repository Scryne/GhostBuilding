// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { loadNow, parentPart } from "@/components/gizem/yilKarosu";
import { split } from "../../scripts/yerler-uret.mjs";
import { KINDS, distanceKm, filterPlaces, nearest, photoUrl, yearText } from "./gizem";
import { ALL_PLACES, FIRST_PLACES, KIND_COUNTS, findPlace } from "./gizem-sunucu";

const json = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf-8"));

it("üretilen dosyalar elle bakılan kaynakla aynıdır (npm run yerler)", () => {
  const { index, files, ids } = JSON.parse(JSON.stringify(split(ALL_PLACES)));
  expect(json("../../public/veri/dizin.json")).toEqual(index);
  expect(json("../../public/veri/dosyalar.json")).toEqual(files);
  expect(json("../../../backend/app/place_ids.json")).toEqual(ids);
});

it("her yerin kimliği tek, konumu ve kaynağı geçerlidir", () => {
  const bad = ALL_PLACES.filter(
    (p) =>
      !/^[a-z0-9-]{1,120}$/.test(p.id) ||
      !(p.tur in KINDS) ||
      !(Math.abs(p.en) <= 90 && Math.abs(p.boy) <= 180) ||
      !p.ad.trim() ||
      !p.kaynak.startsWith("https://")
  );
  expect(bad.map((p) => p.id)).toEqual([]);
  expect(new Set(ALL_PLACES.map((p) => p.id)).size).toBe(ALL_PLACES.length);
});

it("yazılı dosya eksiksizdir: başlık varsa bilinen ve durum da vardır", () => {
  const written = ALL_PLACES.filter((p) => p.baslik);
  expect(written.length).toBeGreaterThan(500);
  expect(written.filter((p) => !p.bilinen || p.durum === undefined).map((p) => p.id)).toEqual([]);
});

it("aynı yer iki kez konmamıştır", () => {
  const twins: string[] = [];
  const key = (s: string) => s.toLocaleLowerCase("tr").replace(/[\s'’-]/g, "");
  const byName = new Map<string, typeof ALL_PLACES>();
  for (const b of ALL_PLACES) {
    const same = byName.get(key(b.ad)) ?? [];
    for (const a of same) if (distanceKm(a, b) < 25) twins.push(`${a.id} = ${b.id}`);
    byName.set(key(b.ad), [...same, b]);
  }
  expect(twins).toEqual([]);
});

it("arama aksan ve büyük harf ayırmaz, tür ve ülkeyle birleşir", () => {
  const find = (query: string, kinds: (keyof typeof KINDS)[] = []) => filterPlaces(ALL_PLACES, new Set(kinds), query).map((p) => p.id);
  expect(find("GOBEKLI")).toContain("gobekli-tepe");
  expect(find("göbekli türkiye")).toContain("gobekli-tepe");
  expect(find("gobekli", ["ufo"])).toEqual([]);
  expect(find("", ["ufo"])).toHaveLength(KIND_COUNTS.ufo);
  expect(find("böyle bir yer yok")).toEqual([]);
});

it("uzaklık ve en yakınlar", () => {
  expect(distanceKm({ en: 41.0082, boy: 28.9784 }, { en: 39.9334, boy: 32.8597 })).toBeCloseTo(349, -1);
  const near = nearest(ALL_PLACES, findPlace("gobekli-tepe")!, 3, "gobekli-tepe");
  expect(near).toHaveLength(3);
  expect(near.map((n) => n.place.id)).not.toContain("gobekli-tepe");
  expect(near[0].km).toBeLessThanOrEqual(near[2].km);
});

it("yıl, fotoğraf adresi ve ilk liste", () => {
  expect([yearText(-9500), yearText(1947), yearText()]).toEqual(["MÖ 9500", "1947", ""]);
  expect(photoUrl({ ...ALL_PLACES[0], foto: "a/ab/X.svg" }, "kucuk")).toBe(
    "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.svg/250px-X.svg.png"
  );
  expect(FIRST_PLACES.every((p) => !("bilinen" in p))).toBe(true);
});

it("eksik yıl karosu bir üst karonun doğru parçasından gelir", () => {
  expect(parentPart(18, 159415, 101829, 1)).toEqual({ z: 17, x: 79707, y: 50914, crop: { x: 128, y: 128, size: 128 } });
  expect(parentPart(18, 159414, 101829, 0)).toEqual({ z: 18, x: 159414, y: 101829, crop: { x: 0, y: 0, size: 256 } });
});

it("yıllar insan ölçeğindedir: kraterin yaşı takvim yılı gibi yazılmaz, yüzyıl kaydı bir eksik kalmaz", () => {
  const odd = ALL_PLACES.filter((p) => p.yil !== undefined && (p.tur === "krater" || p.yil > 2027 || (p.yil < -100 && -p.yil % 100 === 99)));
  expect(odd.map((p) => `${p.id} ${p.yil}`)).toEqual([]);
});

it("yer, kendi boyuna uygun yakınlıkta açılır: kırk kilometrelik halka da küçük krater de ekrana sığar", () => {
  const zoom = (id: string) => findPlace(id)!.yakin;
  expect(zoom("sahranin-gozu")).toBeLessThan(10.5);
  expect(zoom("vredefort")).toBeLessThan(8);
  expect(zoom("arizona-goktasi-krateri")).toBeGreaterThan(13.5);
  expect(new Set(ALL_PLACES.filter((p) => p.tur === "krater").map((p) => p.yakin)).size).toBeGreaterThan(40);
  expect(ALL_PLACES.filter((p) => !(p.yakin >= 4 && p.yakin <= 17.5)).map((p) => p.id)).toEqual([]);
});

it("bu ölçekte uydu görüntüsü yoksa üst karoya çıkılır; servis kesintisi yokluk sayılmaz", async () => {
  const asked: string[] = [];
  let online = true;
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url.split("/MapServer/")[1]);
    if (online && url.includes("/tilemap/")) return Response.json({ data: [0] });
    if (online && url.includes("/tile/17/")) return new Response("x");
    throw new TypeError("Failed to fetch");
  });
  const bitmap = vi.fn(async (...args: unknown[]) => args.length && "parça");
  vi.stubGlobal("createImageBitmap", bitmap);
  const signal = new AbortController().signal;
  await expect(loadNow("uydu://18/101/203", signal)).resolves.toBe("parça");
  expect(asked).toEqual(["tile/18/101/203?blankTile=false", "tilemap/18/96/200/8/8", "tile/17/50/101?blankTile=false"]);
  expect(bitmap.mock.calls[0].slice(1, 5)).toEqual([128, 128, 128, 128]);
  // Aynı öbekteki komşu karo yok olduğu bilindiği için istenmez.
  asked.length = 0;
  await loadNow("uydu://18/102/203", signal);
  expect(asked).toEqual(["tile/17/51/101?blankTile=false"]);
  online = false;
  await expect(loadNow("uydu://18/5001/5001", signal)).rejects.toThrow("alınamadı");
  vi.unstubAllGlobals();
});
