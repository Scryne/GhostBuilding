// ═══════════════════════════════════════════════════════════════════════════
// Oturum deposu — token'lar, yenileme ve bütün bileşenlerin paylaştığı oturum durumu.
//
// "Beni hatırla" işaretliyse token'lar localStorage'da, değilse sessionStorage'da durur.
// Proxy (src/proxy.ts) bu depoları göremez; ona yalnız "oturum var" çerezi yazılır, token yazılmaz.
// ═══════════════════════════════════════════════════════════════════════════
import type { TokenResponse, UserProfile } from "./types";

const ACCESS_KEY = "ghostbuilding_access_token";
const REFRESH_KEY = "ghostbuilding_refresh_token";
export const SESSION_COOKIE = "ghostbuilding_session";
const REFRESH_LOCK = "ghostbuilding-refresh";

export interface Tokens {
  access: string;
  refresh: string | null;
}

export type SessionState =
  /** Saklanan token var, profil henüz okunmadı (ya da sunucu tarafı çizim). */
  | { status: "loading"; user: null }
  | { status: "anonymous"; user: null }
  | { status: "authenticated"; user: UserProfile }
  /** Token geçerli olabilir ama sunucuya ulaşılamadı: oturum silinmez, yeniden denenir. */
  | { status: "unreachable"; user: null };

const LOADING: SessionState = { status: "loading", user: null };
const ANONYMOUS: SessionState = { status: "anonymous", user: null };

let state: SessionState = LOADING;
const listeners = new Set<() => void>();

export function getSession(): SessionState {
  return state;
}
export function getServerSession(): SessionState {
  return LOADING;
}
export function setSession(next: SessionState): void {
  if (next.status === state.status && next.user === state.user) return;
  state = next;
  listeners.forEach((notify) => notify());
}
export function subscribeSession(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

// ── Token deposu ──────────────────────────────────────────────────────────

/** Tarayıcı depolamayı kapatmış olabilir (gizli mod, kurumsal ilke): okuma da yazma da fırlatabilir. */
function attempt<T>(run: () => T, fallback: T): T {
  try {
    return run();
  } catch {
    return fallback;
  }
}

function stores(): Storage[] {
  if (typeof window === "undefined") return [];
  return [attempt<Storage | null>(() => window.sessionStorage, null), attempt<Storage | null>(() => window.localStorage, null)].filter(
    (s): s is Storage => s !== null
  );
}

function holder(): Storage | null {
  return stores().find((s) => attempt(() => s.getItem(ACCESS_KEY) ?? s.getItem(REFRESH_KEY), null) !== null) ?? null;
}

export function readTokens(): Tokens | null {
  const store = holder();
  if (!store) return null;
  const access = store.getItem(ACCESS_KEY) ?? "";
  const refresh = store.getItem(REFRESH_KEY);
  return access || refresh ? { access, refresh } : null;
}

/** JWT'nin bitiş zamanı (ms); okunamıyorsa 0, yani süresi dolmuş sayılır. */
export function tokenExpiry(token: string | null | undefined): number {
  if (!token) return 0;
  return attempt(() => {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp * 1000 : 0;
  }, 0);
}

/** Bitmesine 30 saniye kalan token bitmiş sayılır: istek yoldayken geçersizleşmesin. */
export function isExpired(token: string | null | undefined, now: number = Date.now()): boolean {
  return tokenExpiry(token) - 30_000 <= now;
}

function writeMarker(value: Tokens | null, persistent: boolean): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  const base = `Path=/; SameSite=Lax${secure}`;
  // Eski sürüm erişim token'ını çereze yazıyordu; kalan kopya her durumda silinir.
  document.cookie = `${ACCESS_KEY}=; Max-Age=0; ${base}`;
  if (!value) {
    document.cookie = `${SESSION_COOKIE}=; Max-Age=0; ${base}`;
    return;
  }
  const until = Math.max(tokenExpiry(value.refresh), tokenExpiry(value.access));
  const seconds = Math.max(0, Math.floor((until - Date.now()) / 1000));
  document.cookie = `${SESSION_COOKIE}=1; ${persistent ? `Max-Age=${seconds}; ` : ""}${base}`;
}

/** Token'ları saklar. `remember` verilmezse (yenileme) mevcut depo korunur. */
export function saveTokens(tokens: Tokens, remember?: boolean): void {
  if (typeof window === "undefined") return;
  const current = holder();
  const local = attempt<Storage | null>(() => window.localStorage, null);
  const session = attempt<Storage | null>(() => window.sessionStorage, null);
  const target = remember === undefined ? (current ?? local) : remember ? local : session;
  const refresh = tokens.refresh ?? (remember === undefined ? (readTokens()?.refresh ?? null) : null);

  for (const store of stores()) {
    if (store === target) continue;
    store.removeItem(ACCESS_KEY);
    store.removeItem(REFRESH_KEY);
  }
  attempt(() => {
    target?.setItem(ACCESS_KEY, tokens.access);
    if (refresh) target?.setItem(REFRESH_KEY, refresh);
    else target?.removeItem(REFRESH_KEY);
  }, undefined);
  writeMarker({ access: tokens.access, refresh }, target === local);
}

export function clearTokens(): void {
  if (typeof window === "undefined") return;
  for (const store of stores()) {
    attempt(() => {
      store.removeItem(ACCESS_KEY);
      store.removeItem(REFRESH_KEY);
    }, undefined);
  }
  writeMarker(null, false);
  setSession(ANONYMOUS);
}

/** Saklanan token'larla proxy çerezini eşitler (çerez silinmiş ya da eski sürümden kalmış olabilir). */
export function syncMarker(): void {
  const tokens = readTokens();
  writeMarker(tokens, tokens !== null && holder() === attempt<Storage | null>(() => window.localStorage, null));
}

// ── Yenileme ──────────────────────────────────────────────────────────────

/** Sunucu yenileme token'ını reddetti: oturum gerçekten bitti. */
export class SessionEndedError extends Error {
  constructor() {
    super("Oturumunuz sona erdi. Yeniden giriş yapın.");
    this.name = "SessionEndedError";
  }
}

export type RefreshCall = (refreshToken: string) => Promise<TokenResponse>;

let inFlight: Promise<string> | null = null;

/**
 * Yeni erişim token'ı alır. Aynı anda gelen istekler tek çağrıyı paylaşır; sekmeler arasında
 * Web Locks ile sıraya girilir: yenileme token'ı tek kullanımlıktır, iki sekme aynı anda
 * harcarsa biri çıkışa düşerdi.
 *
 * @param isRejected Hatanın "token reddedildi" mi yoksa geçici mi olduğunu söyler. Geçici
 *   hatada (ağ, 429, 5xx) token'lar silinmez.
 */
export function refreshAccess(call: RefreshCall, isRejected: (error: unknown) => boolean): Promise<string> {
  const before = readTokens()?.access ?? null;
  inFlight ??= withLock(async () => {
    const tokens = readTokens();
    if (!tokens?.refresh) {
      clearTokens();
      throw new SessionEndedError();
    }
    // Kilidi beklerken başka sekme yenilemiş olabilir.
    if (tokens.access !== before && !isExpired(tokens.access)) return tokens.access;
    try {
      const fresh = await call(tokens.refresh);
      saveTokens({ access: fresh.access_token, refresh: fresh.refresh_token });
      return fresh.access_token;
    } catch (error) {
      if (!isRejected(error)) throw error;
      clearTokens();
      throw new SessionEndedError();
    }
  }).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

function withLock<T>(run: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  return locks ? (locks.request(REFRESH_LOCK, run) as Promise<T>) : run();
}

/** Başka sekmede giriş ya da çıkış yapıldığında haber verir. */
export function onExternalSessionChange(notify: () => void): () => void {
  const handler = (event: StorageEvent) => {
    if (event.key === null || event.key === ACCESS_KEY || event.key === REFRESH_KEY) notify();
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}
