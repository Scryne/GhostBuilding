import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mapParams } from "@/hooks/useAnomaly";
import { CATEGORY_ORDER } from "@/lib/domain";
import { parseFilters, withMapFilters, withParam } from "@/lib/filters";
import { AnomalyCategory } from "@/lib/types";
import { leafGap, stackBox } from "@/components/istif/geometri";
import { mapStyle } from "./altlik";
import { hasRelief } from "./kabartma";
import { clusterPins, type Pin } from "./kume";

const bounds = { north: 50, south: 40, east: 10, west: 0 };

describe("harita isteği", () => {
  it("kategoriyi sunucuya gönderir: 100 kayıt sınırı süzmeden sonra uygulanır", () => {
    const p = mapParams(bounds, { categories: [AnomalyCategory.CENSORED_AREA], minScore: 55 });
    expect(p).toMatchObject({ category: "CENSORED_AREA", min_confidence: 55, limit: 100, bbox: "0.0000,40.0000,10.0000,50.0000" });
  });
  it("bütün kategoriler seçiliyken süzgeç yazmaz, hiçbiri seçili değilken istek atmaz", () => {
    expect(mapParams(bounds, { categories: CATEGORY_ORDER, minScore: 0 })).not.toHaveProperty("category");
    expect(mapParams(bounds, { categories: [], minScore: 0 })).toBeNull();
    expect(mapParams(null, { categories: CATEGORY_ORDER, minScore: 0 })).toBeNull();
  });
});

describe("harita adresi", () => {
  it("süzgeci yazar, konumu ve seçimi korur", () => {
    const s = withMapFilters("?a=1&lat=47.0000&altlik=esri", { categories: [AnomalyCategory.CENSORED_AREA], minScore: 60 });
    expect(s).toBe("?a=1&lat=47.0000&altlik=esri&kategori=censored_area&puan=60");
    expect(parseFilters(s)).toMatchObject({ categories: [AnomalyCategory.CENSORED_AREA], minScore: 60 });
    expect(withMapFilters(s, { categories: CATEGORY_ORDER, minScore: 0 })).toBe("?a=1&lat=47.0000&altlik=esri");
    expect(withParam("?altlik=esri", "altlik", null)).toBe("");
  });
});

describe("kümeleme", () => {
  const pin = (key: string, x: number, y: number, score: number): Pin => ({ key, x, y, score, width: 60, height: 60 });

  it("boş, tek ve ayrık istifler olduğu gibi kalır", () => {
    expect(clusterPins([])).toEqual([]);
    expect(clusterPins([pin("a", 0, 0, 1)])).toHaveLength(1);
    expect(clusterPins([pin("a", 0, 0, 1), pin("b", 200, 0, 2)])).toHaveLength(2);
  });

  it("çakışanları en yüksek puanlının altında toplar; seçili olan öne geçer", () => {
    const pins = [pin("a", 0, 0, 40), pin("b", 20, 10, 90), pin("c", 30, 0, 10)];
    expect(clusterPins(pins)[0].lead.key).toBe("b");
    expect(clusterPins(pins, "c")[0].lead.key).toBe("c");
    expect(clusterPins([...pins].reverse())).toEqual(clusterPins(pins));
  });

  it("150 kayıtta hiçbir istif kaybolmaz ve başlar çakışmaz", () => {
    const pins = Array.from({ length: 150 }, (_, i) => pin(`p${i}`, (i * 97) % 900, (i * 61) % 700, i % 100));
    const out = clusterPins(pins);
    expect(out.reduce((n, c) => n + 1 + c.rest.length, 0)).toBe(150);
    for (const a of out)
      for (const b of out)
        if (a !== b) expect(Math.abs(a.lead.x - b.lead.x) < 60 && Math.abs(a.lead.y - b.lead.y) < 60).toBe(false);
  });
});

describe("istif", () => {
  it("aralık yalnız puanla büyür", () => {
    expect(leafGap(90, 3)).toBeGreaterThan(leafGap(46, 3));
    expect(leafGap(-5, 2)).toBe(leafGap(0, 2));
    expect(stackBox(50, 2, 100).height).toBeGreaterThan(stackBox(50, 2, 0).height);
  });
});

describe("hazır kabartma", () => {
  it("kapsamda denen her karo depodadır", () => {
    for (let z = 0; z <= 6; z++)
      for (let x = 0; x < 2 ** z; x++)
        for (let y = 0; y < 2 ** z; y++) if (hasRelief(z, x, y)) expect(existsSync(`public/kabartma/${z}/${x}/${y}.webp`), `${z}/${x}/${y}`).toBe(true);
  });
  it("altlık yükselti için dışarı istek atmaz", () => {
    const style = mapStyle(false, "https://site.test");
    const hosts = JSON.stringify(style.sources).match(/https:\/\/[^/"]+/g)!;
    expect(new Set(hosts)).toEqual(new Set(["https://site.test", "https://tiles.openfreemap.org"]));
  });
});
