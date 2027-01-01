// @vitest-environment node
import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "./proxy";

const visit = (path: string, session: boolean) =>
  proxy(new NextRequest(`http://site.test${path}`, session ? { headers: { cookie: "ghostbuilding_session=1" } } : {})).headers.get(
    "location"
  );

it("oturumsuz profil girişe gider ve dönüş adresini taşır", () => {
  expect(visit("/profile/ada?x=1", false)).toBe("http://site.test/auth/login?redirect=%2Fprofile%2Fada%3Fx%3D1");
  expect(visit("/profile/ada", true)).toBeNull();
});
it("girişliyken giriş sayfası güvenli adrese döner", () => {
  expect(visit("/auth/login?redirect=/explore", true)).toBe("http://site.test/explore");
  expect(visit("/auth/login?redirect=//kotu.site", true)).toBe("http://site.test/");
  expect(visit("/auth/reset-password", true)).toBeNull();
});
it("eski karşılaştırma haritası bağlantıları yeni adresine sorgusuyla gider", () => {
  expect(visit("/?a=12&r=5844", false)).toBe("http://site.test/gizlenen?a=12&r=5844");
  expect(visit("/", false)).toBeNull();
  expect(visit("/?utm_source=x", false)).toBeNull();
});
