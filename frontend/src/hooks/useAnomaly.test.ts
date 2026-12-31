import { expect, it } from "vitest";
import { boundsToBbox } from "./useAnomaly";

it("kutu batı,güney,doğu,kuzey sırasında (F8)", () => {
  expect(boundsToBbox({ west: -5, south: 42, east: 9, north: 52 })).toBe("-5.0000,42.0000,9.0000,52.0000");
});
it("180. meridyeni aşan görünüm sarılır", () => {
  expect(boundsToBbox({ west: 170, south: -10, east: 200, north: 10 })).toBe("170.0000,-10.0000,-160.0000,10.0000");
});
it("tüm dünya görünüyorsa kutu gönderilmez", () => {
  expect(boundsToBbox({ west: -250, south: -80, east: 250, north: 80 })).toBeUndefined();
});
