import { beforeEach, expect, it, vi } from "vitest";
import { createUrlStore, writeUrlSearch } from "./useUrlSearch";

beforeEach(() => window.history.replaceState(null, "", "/?eski=1"));

it("abone olunmadan adres okunmaz: ilk çizim önceki sayfanın sorgusunu görmez", () => {
  const store = createUrlStore();
  expect(store.get()).toBeNull();
  window.history.replaceState(null, "", "/?lat=1&lng=2");
  store.subscribe(() => undefined);
  expect(store.get()).toBe("?lat=1&lng=2");
});
it("yazınca aboneler haberdar olur, aynı adres yeniden yazılmaz", () => {
  const store = createUrlStore();
  const seen = vi.fn();
  const stop = store.subscribe(seen);
  writeUrlSearch("?a=1", "push");
  writeUrlSearch("?a=1", "push");
  expect(store.get()).toBe("?a=1");
  expect(seen).toHaveBeenCalledTimes(1);
  stop();
});
