import { expect, it } from "vitest";
import { stackDots } from "./KiyasSeridi";
import { withoutSample } from "./Reasons";

it("şeritte aynı sıradaki karolar çakışmaz, hiçbiri düşmez", () => {
  const xs = [0, 5, 10, 60, 61, 200];
  const rows = stackDots(xs, 20);
  expect(rows).toHaveLength(xs.length);
  xs.forEach((x, i) => xs.forEach((y, j) => i !== j && rows[i] === rows[j] && expect(Math.abs(x - y)).toBeGreaterThanOrEqual(20)));
});

it("açıklamadaki yüzdeli örneklem çıkar, ölçüm kalır", () => {
  const text = "Kaynaklar arası piksel farkı %99,8 (MapTiler Satellite ↔ IGN Ortofoto); sıradan konumların %99'unda %98,9 altında. Bulanıklık farkı yok.";
  expect(withoutSample(text)).toBe("Kaynaklar arası piksel farkı %99,8 (MapTiler Satellite ile IGN Ortofoto). Bulanıklık farkı yok.");
  expect(withoutSample("Başka metin.")).toBe("Başka metin.");
});
