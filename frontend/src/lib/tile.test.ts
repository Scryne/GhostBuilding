import { expect, it } from "vitest";
import { tileAt, tileRing } from "./tile";

it("motorun kaydettiği karo numarasını verir", () => {
  // Avord bulgusu: tile_x=33247, tile_y=23036, z16
  expect(tileAt(47.053, 2.633, 16)).toEqual({ x: 33247, y: 23036, z: 16 });
});
it("nokta kendi karosunun içindedir", () => {
  const [[w, n], , [e, s]] = tileRing(tileAt(-33.9, 151.2, 16));
  expect(w).toBeLessThanOrEqual(151.2);
  expect(e).toBeGreaterThan(151.2);
  expect(s).toBeLessThan(-33.9);
  expect(n).toBeGreaterThanOrEqual(-33.9);
});
it("kutup ve 180. meridyen sınır dışına çıkmaz", () => {
  expect(tileAt(90, 180, 4)).toEqual({ x: 0, y: 0, z: 4 });
  expect(tileAt(-90, 179.999, 4)).toEqual({ x: 15, y: 15, z: 4 });
});
