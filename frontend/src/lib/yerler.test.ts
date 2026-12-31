import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ofThem } from "./ek";
import { describeScore } from "./score";
import {
  QUIET_PLACES,
  REFERENCE_PLACES,
  axisPosition,
  baselineFor,
  baselineMatches,
  lineSample,
  measuredTone,
  placeTiles,
  quietPlacesExcept,
  quietSentence,
  rankAmong,
  rankSentence,
} from "./yerler";

describe("sayı ekleri", () => {
  it("okunuşa göre gelir", () => {
    expect([19, 39, 2, 40, 6, 20, 58, 100].map((n) => ofThem(n))).toEqual(["19'u", "39'u", "2'si", "40'ı", "6'sı", "20'si", "58'i", "100'ü"]);
    expect([18, 19, 3, 40].map((n) => ofThem(n, "den"))).toEqual(["18'inden", "19'undan", "3'ünden", "40'ından"]);
    expect([2, 6].map((n) => ofThem(n, "de"))).toEqual(["2'sinde", "6'sında"]);
  });
});

describe("taban ve referans verisi", () => {
  it("ton ölçümü yalnız aynı yerin aynı kaydına verilir", () => {
    expect(measuredTone(51.6566, 5.708, 92.1)).toBe(5.57);
    expect(measuredTone(51.6566, 5.708, 80)).toBeNull();
    expect(measuredTone(47.053, 2.633, 99.78)).toBeNull(); // üç kaynak: ölçülen çift başka
    expect(measuredTone(10, 10, 92.1)).toBeNull();
  });

  it("60 sıradan ve 27 referans yeri taşır; karoları depodadır", () => {
    expect([baselineFor(2)!.places.length, baselineFor(3)!.places.length]).toEqual([40, 20]);
    expect([REFERENCE_PLACES.length, QUIET_PLACES.length]).toEqual([27, 25]);
    for (const p of REFERENCE_PLACES) for (const t of placeTiles(p)) expect(existsSync(`public${t.image_url}`), t.image_url).toBe(true);
    for (const n of [2, 3]) expect(existsSync(`public/karo/taban-${n}.webp`)).toBe(true);
  });

  it("çizginin altında kalan sayısı metindekiyle aynıdır", () => {
    const under = [2, 3].flatMap((n) => baselineFor(n)!.places.filter((p) => p.diff <= baselineFor(n)!.diff.p99));
    expect(under.length).toBe(58);
    expect(lineSample(2, "diff")).toBe("ölçülen 40 sıradan yerin 39'u");
    expect(lineSample(3, "diff")).toBe("ölçülen 20 sıradan Fransız yerinin 19'u");
    expect(lineSample(2, "blur")).toBe("ölçülen 40 sıradan yerin hepsi");
    expect(lineSample(4, "diff")).toBeNull();
    expect(describeScore(89.6, 3)).toContain("20 sıradan Fransız yerinin 19'u");
    expect(describeScore(89.6)).not.toContain("%");
  });
});

describe("sıradan yerler arasındaki konum", () => {
  it("hepsinden farklı demeden önce tabana bakar", () => {
    const max = baselineFor(3)!.diff.max;
    expect(rankSentence(3, "diff", 99.78)).toBe("Ölçülen 20 sıradan Fransız yerinin hepsinden daha farklı.");
    const almost = rankSentence(3, "diff", max - 0.01)!;
    expect(almost).toContain("19'undan daha farklı");
    expect(almost).toContain(rankAmong(3, "diff", max - 0.01)!.above[0].name);
    expect(rankSentence(3, "diff", max)).not.toContain("hepsinden");
    expect(rankSentence(5, "diff", 50)).toBeNull();
  });

  it("eksen tek yönlü artar ve çizgiler sabit yerde durur", () => {
    const l = baselineFor(3)!.diff;
    const at = [0, 20, l.p90, 95, l.p99, 99.5, 100].map((v) => axisPosition(v, l));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[0]).toBe(0);
    expect(at.at(-1)).toBeCloseTo(1);
    // İki kaynaklı bulanıklıkta p90 = p99: eksen yine kırılmaz.
    expect(axisPosition(20, baselineFor(2)!.blur)).toBeCloseTo(0.62);
    expect(axisPosition(60, baselineFor(2)!.blur)).toBeGreaterThan(0.76);
  });
});

describe("kayıtla uyum", () => {
  const detail = (p90: number) =>
    ({
      images: [{}, {}, {}],
      meta_data: { score_breakdown: { raw_max_diff: 99, raw_censorship: 30, raw_max_diff_p90: p90, raw_censorship_p90: 21 } },
    }) as unknown as Parameters<typeof baselineMatches>[0];
  it("başka tabanla ölçülmüş kaydı kıyaslamaz", () => {
    expect(baselineMatches(detail(91.85))).toBe(true);
    expect(baselineMatches(detail(80))).toBe(false);
  });

  it("aynı karoda kayıt varsa referans yeri tekrarlanmaz", () => {
    const p = QUIET_PLACES[0];
    expect(quietPlacesExcept([{ lat: p.lat, lng: p.lng }])).toHaveLength(24);
    expect(quietPlacesExcept([])).toHaveLength(25);
  });

  it("eşik altı yerin cümlesi nedeni söyler", () => {
    const all = QUIET_PLACES.map(quietSentence);
    expect(all.every((s) => s.includes("sıradan yer") || s.includes("kayıt açılmadı"))).toBe(true);
  });
});
