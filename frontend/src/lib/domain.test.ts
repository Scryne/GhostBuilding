import { expect, it } from "vitest";
import { byProvider, changeLabel, findingSentence, focusPair } from "./domain";
import { AnomalyCategory, type AnomalyDetail } from "./types";

const image = (provider: string) => ({ provider }) as AnomalyDetail["images"][number];
const base = { images: [image("esri"), image("maptiler"), image("ign")] };

it("sansürde bulanık ve keskin kaynağı cümleye koyar", () => {
  const detail = {
    ...base,
    category: AnomalyCategory.CENSORED_AREA,
    meta_data: { most_blurred_provider: "Esri", sharpest_provider: "IGN" },
  };
  expect(focusPair(detail)).toEqual(["esri", "ign"]);
  expect(findingSentence(detail)).toBe("Esri burayı IGN'den daha bulanık gösteriyor.");
});

it("karosu olmayan kaynağı çift saymaz, genel cümleye düşer", () => {
  const detail = {
    images: [image("esri")],
    category: AnomalyCategory.IMAGE_DISCREPANCY,
    meta_data: { max_diff_pair: ["esri", "ign"] as [string, string] },
  };
  expect(focusPair(detail)).toBeNull();
  expect(findingSentence(detail)).toMatch(/Kaynaklar aynı yeri/);
});

it("eski kaydın ölçülmemiş etiketini değil değişim türünü yazar (M12)", () => {
  expect(changeLabel({ change_type: "STRUCTURE_APPEARED", label: "Yeni yapı belirdi" })).toBe(
    "Yüzey belirgin biçimde açıldı"
  );
});

it("tanınmayan kaynağı sona dizer", () => {
  expect(byProvider([image("yeni"), image("ign"), image("esri")]).map((i) => i.provider)).toEqual(["esri", "ign", "yeni"]);
});
