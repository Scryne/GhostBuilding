// Tarih, sayı ve koordinat biçimleri. Bilinmeyen ya da bozuk değer her zaman "—" olur.

/**
 * API zamanlarını Date'e çevirir. Sunucu UTC yazar; dilim eki olmayan bir değer tarayıcıda
 * yerel saat sanılmasın diye UTC kabul edilir. Bozuk değerde null döner.
 */
export function parseApiDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(iso);
  const date = new Date(iso.includes("T") && !hasZone ? `${iso}Z` : iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
// Yalnız gün taşıyan değerler (arşiv tarihi) UTC'de okunur: batı dilimlerinde bir gün geri kaymaz.
const dayOnly = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "12 Nis 2026 15:30" */
export function formatDate(iso: string | null | undefined): string {
  const date = parseApiDate(iso);
  return date ? dateTime.format(date) : "—";
}

/** "12 Nis 2026" */
export function formatDay(iso: string | null | undefined): string {
  const date = parseApiDate(iso);
  return date ? dayOnly.format(date) : "—";
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "az önce", "5 dakika önce", "3 ay önce", "2 yıl önce" */
export function formatRelativeTime(iso: string | null | undefined, now: number = Date.now()): string {
  const date = parseApiDate(iso);
  if (!date) return "—";
  const elapsed = now - date.getTime();
  if (elapsed < MINUTE) return "az önce";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} dakika önce`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} saat önce`;
  const days = Math.floor(elapsed / DAY);
  if (days < 30) return `${days} gün önce`;
  if (days < 365) return `${Math.min(11, Math.max(1, Math.floor(days / 30.44)))} ay önce`;
  return `${Math.max(1, Math.floor(days / 365.25))} yıl önce`;
}

const oneDecimal = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("tr-TR");

/** Puanı tek ondalıkla yazar (53,1). */
export function formatScore(score: number): string {
  return Number.isFinite(score) ? oneDecimal.format(score) : "—";
}

export function formatCount(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? "—" : integer.format(value);
}

/** 41°0′29.5″K 28°58′42.2″D */
export function formatCoordsDMS(lat: number, lng: number): string {
  const dms = (value: number): string => {
    // Saniye onda bire yuvarlandıktan sonra bölünür: 59,96 saniye "60.0″" olarak yazılmaz.
    const tenths = Math.round(Math.abs(value) * 36_000);
    const deg = Math.floor(tenths / 36_000);
    const min = Math.floor((tenths % 36_000) / 600);
    const sec = ((tenths % 600) / 10).toFixed(1);
    return `${deg}°${min}′${sec}″`;
  };
  return `${dms(lat)}${lat >= 0 ? "K" : "G"} ${dms(lng)}${lng >= 0 ? "D" : "B"}`;
}

/** "41.0082, 28.9784": arama kutusuna geri yapıştırılabilen biçim. */
export function formatCoords(lat: number, lng: number, precision = 4): string {
  return `${lat.toFixed(precision)}, ${lng.toFixed(precision)}`;
}

/** "48.3055, -4.5140" biçimindeki metni koordinata çevirir; değilse null. */
export function parseCoords(text: string): { lat: number; lng: number } | null {
  const match = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
