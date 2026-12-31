// Sitenin kök adresi. Tanımlı değilse yerel adres kullanılır: kod, sahibi olmadığımız bir alan
// adını canonical/OG adresi yapmaz.
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** Tarayıcının gördüğü API adresi; nginx arkasında göreli olabilir ("/api/v1"). */
export const PUBLIC_API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1").replace(/\/$/, "");

/**
 * Sunucu tarafı isteklerin API adresi. Docker'da konteynerin gördüğü adres tarayıcınınkinden
 * farklıdır; göreli adres sunucuda çözülemez, o zaman compose'daki servis adı kullanılır.
 */
export const SERVER_API_URL = (
  process.env.API_INTERNAL_URL ||
  (PUBLIC_API_URL.startsWith("/") ? `http://backend:8000${PUBLIC_API_URL}` : PUBLIC_API_URL)
).replace(/\/$/, "");

/** API'nin göreli medya yolunu (/media/...) tarayıcının açabileceği adrese çevirir. */
export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (!url.startsWith("/media/") || PUBLIC_API_URL.startsWith("/")) return url;
  return new URL(url, PUBLIC_API_URL).toString();
}

/** <script> içine gömülen JSON: "</script>" ile kapanıp HTML'e taşamaz. */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Giriş sonrası dönüş adresi: yalnız bu sitenin yolu kabul edilir. */
export function safeRedirect(target: string | null | undefined, fallback = "/"): string {
  if (!target || !target.startsWith("/")) return fallback;
  try {
    // "//kotu.site" ve "/\kotu.site" tarayıcıda başka kökene gider; çözülen kökene bakılır.
    const base = "http://ic.adres";
    const url = new URL(target, base);
    if (url.origin !== base || url.pathname.startsWith("/auth/")) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export function loginHref(returnTo: string): string {
  return `/auth/login?redirect=${encodeURIComponent(returnTo)}`;
}
