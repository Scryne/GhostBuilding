import { beforeEach, describe, expect, it, vi } from "vitest";
import { safeJsonLd, safeRedirect } from "./site";

describe("güvenli dönüş adresi (F4)", () => {
  it.each(["https://kotu.site", "//kotu.site", "/\\kotu.site", "/\t/kotu.site", "javascript:alert(1)", "", null, "/auth/login"])(
    "%j reddedilir",
    (target) => expect(safeRedirect(target)).toBe("/")
  );
  it("site içi yolu sorgusuyla korur", () => {
    expect(safeRedirect("/explore?status=PENDING#x")).toBe("/explore?status=PENDING#x");
  });
});

it("JSON-LD script etiketinden taşamaz (F16)", () => {
  expect(safeJsonLd({ name: "</script><script>alert(1)" })).not.toContain("<");
});

describe("medya adresi", () => {
  beforeEach(() => vi.resetModules());
  it("göreli API adresinde hata vermez", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "/api/v1");
    const { resolveMediaUrl, SERVER_API_URL } = await import("./site");
    expect(resolveMediaUrl("/media/a.png")).toBe("/media/a.png");
    expect(SERVER_API_URL).toBe("http://backend:8000/api/v1");
  });
  it("tam API adresinde API kökenini kullanır", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.ornek.dev/api/v1");
    const { resolveMediaUrl } = await import("./site");
    expect(resolveMediaUrl("/media/a.png")).toBe("https://api.ornek.dev/media/a.png");
  });
});
