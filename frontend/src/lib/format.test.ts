import { describe, expect, it } from "vitest";
import {
  formatCoordsDMS,
  formatDate,
  formatDay,
  formatRelativeTime,
  formatScore,
  parseApiDate,
  parseCoords,
} from "./format";

const now = Date.parse("2026-12-31T12:00:00Z");
const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();

describe("tarih (F15)", () => {
  it("bozuk değerde 'Invalid Date' yazmaz", () => {
    expect(formatDate("bozuk")).toBe("—");
    expect(formatDay(null)).toBe("—");
    expect(formatRelativeTime("bozuk", now)).toBe("—");
  });
  it("dilim eki olmayan zamanı UTC okur", () => {
    expect(parseApiDate("2026-11-12T22:48:00")?.toISOString()).toBe("2026-11-12T22:48:00.000Z");
  });
  it("yılı ay olarak saymaz, ay sınırında boşluk bırakmaz", () => {
    expect(formatRelativeTime(ago(800), now)).toBe("2 yıl önce");
    expect(formatRelativeTime(ago(365), now)).toBe("1 yıl önce");
    expect(formatRelativeTime(ago(364), now)).toBe("11 ay önce");
    expect(formatRelativeTime(ago(30), now)).toBe("1 ay önce");
    expect(formatRelativeTime(ago(29), now)).toBe("29 gün önce");
  });
});

describe("koordinat", () => {
  it("60,0 saniye yazmaz, dakikaya taşır", () => {
    expect(formatCoordsDMS(41.99999, -0.0166666)).toBe("42°0′0.0″K 0°1′0.0″B");
  });
  it("arama metnini ayrıştırır, sınır dışını reddeder", () => {
    expect(parseCoords("48.3055, -4.5140")).toEqual({ lat: 48.3055, lng: -4.514 });
    expect(parseCoords("95, 10")).toBeNull();
    expect(parseCoords("Paris")).toBeNull();
  });
});

it("puan Türkçe biçimli", () => {
  expect(formatScore(89.56)).toBe("89,6");
  expect(formatScore(Number.NaN)).toBe("—");
});
