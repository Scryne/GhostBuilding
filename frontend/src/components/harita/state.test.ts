import { expect, it } from "vitest";
import { parseView, viewToSearch } from "./state";

it("eksik ya da bozuk koordinat başlangıç görünümüne bırakılır", () => {
  expect(parseView("?a=1")).toBeNull();
  expect(parseView("?lat=&lng=")).toBeNull();
  expect(parseView("?lat=95&lng=2")).toBeNull();
});
it("görünüm adrese yazılınca seçim korunur (F11)", () => {
  const search = viewToSearch("?a=abc", { latitude: 47.05301, longitude: 2.633, zoom: 15.04 });
  expect(search).toBe("?a=abc&lat=47.0530&lng=2.6330&z=15");
  expect(parseView(search)).toEqual({ latitude: 47.053, longitude: 2.633, zoom: 15 });
});
