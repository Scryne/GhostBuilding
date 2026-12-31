import { expect, it } from "vitest";
import { DEFAULT_FILTERS, countActive, filtersToParams, filtersToSearch, parseFilters } from "./filters";
import { AnomalyCategory, AnomalyStatus } from "./types";

it("varsayılan süzgeç adrese yazılmaz", () => {
  expect(filtersToSearch(DEFAULT_FILTERS)).toBe("");
  expect(parseFilters("")).toEqual(DEFAULT_FILTERS);
  expect(countActive(DEFAULT_FILTERS)).toBe(0);
});
it("adrese yazılan süzgeç aynen geri okunur (F11)", () => {
  const f = {
    categories: [AnomalyCategory.CENSORED_AREA],
    statuses: [AnomalyStatus.VERIFIED, AnomalyStatus.REJECTED],
    minScore: 60,
    sort: "newest" as const,
    page: 3,
  };
  expect(parseFilters(filtersToSearch(f))).toEqual(f);
  expect(countActive(f)).toBe(3);
});
it("hiçbiri seçili değilse seçim korunur ve istek atılmaz", () => {
  const f = { ...DEFAULT_FILTERS, categories: [] };
  expect(parseFilters(filtersToSearch(f)).categories).toEqual([]);
  expect(filtersToParams(f, 20)).toBeNull();
});
it("bozuk değerler varsayılana döner ya da sınıra çekilir", () => {
  expect(parseFilters("?puan=abc&sayfa=-4&kategori=yok&sira=x")).toMatchObject({ minScore: 0, page: 1, categories: [], sort: "confidence" });
  expect(parseFilters("?puan=900")).toMatchObject({ minScore: 100 });
});
