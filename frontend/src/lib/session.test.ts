import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api, { anomalyApi, authApi, getApiError } from "./api";
import { clearTokens, getSession, isExpired, readTokens, saveTokens, SESSION_COOKIE } from "./session";

const token = (seconds: number, id = "") =>
  `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds, id }))}.s`;

type Reply = [status: number, body: unknown] | "network";
let calls: { url: string; auth: string | undefined }[] = [];

/** Ağı taklit eder: her isteği kaydeder, verilen işlevin yanıtını döndürür. */
function serve(handler: (url: string, auth: string | undefined) => Reply) {
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const url = (config.url ?? "").replace(/^https?:\/\/[^/]+\/api\/v1/, "");
    const auth = config.headers?.Authorization as string | undefined;
    calls.push({ url: axios.getUri({ ...config, baseURL: undefined, url }), auth });
    const reply = handler(url, auth);
    if (reply === "network") throw new AxiosError("Network Error", "ERR_NETWORK", config);
    const [status, data] = reply;
    const response = { status, data, statusText: "", headers: {}, config };
    if (status >= 400) throw new AxiosError("hata", "ERR", config, null, response);
    return response;
  };
  api.defaults.adapter = adapter;
  axios.defaults.adapter = adapter;
}

const originalAdapter = axios.defaults.adapter;
beforeEach(() => {
  calls = [];
  clearTokens();
});
afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  vi.useRealTimers();
});

describe("token deposu", () => {
  it("beni hatırla kapalıysa token yalnız sekmede kalır (F3)", () => {
    saveTokens({ access: token(3600), refresh: token(9999) }, false);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(2);
    saveTokens({ access: token(3600, "yeni"), refresh: null });
    expect(localStorage.length).toBe(0);
    expect(readTokens()?.refresh).toBeTruthy();
  });
  it("çereze token yazmaz", () => {
    saveTokens({ access: token(3600), refresh: token(9999) }, true);
    expect(document.cookie).toBe(`${SESSION_COOKIE}=1`);
  });
  it("dolmasına az kalan token dolmuş sayılır, dolmuş token geçerli sayılmaz (F5)", () => {
    expect(isExpired(token(10))).toBe(true);
    expect(isExpired(token(-10))).toBe(true);
    expect(isExpired(token(120))).toBe(false);
    expect(isExpired("bozuk")).toBe(true);
  });
});

describe("yenileme (F5, F6)", () => {
  it("erişim token'ı dolunca oturum düşmez, yenilenir", async () => {
    const fresh = token(3600, "taze");
    saveTokens({ access: token(-5), refresh: token(9999) }, true);
    serve((url) => (url === "/auth/refresh" ? [200, { access_token: fresh, refresh_token: token(9999, "2") }] : [200, { username: "a" }]));
    await authApi.getProfile();
    expect(calls.map((c) => c.url)).toEqual(["/auth/refresh", "/auth/me"]);
    expect(calls[1].auth).toBe(`Bearer ${fresh}`);
  });
  it("aynı anda gelen istekler tek yenileme yapar", async () => {
    saveTokens({ access: token(-5), refresh: token(9999) }, true);
    serve((url) => (url === "/auth/refresh" ? [200, { access_token: token(3600), refresh_token: null }] : [200, {}]));
    await Promise.all([authApi.getProfile(), anomalyApi.getStats(), authApi.getMyVerifications()]);
    expect(calls.filter((c) => c.url === "/auth/refresh")).toHaveLength(1);
  });
  it.each<[string, Reply]>([
    ["ağ hatası", "network"],
    ["429", [429, { message: "yavaş" }]],
    ["500", [500, {}]],
  ])("%s token'ları silmez", async (_ad, reply) => {
    saveTokens({ access: token(-5), refresh: token(9999) }, true);
    serve((url) => (url === "/auth/refresh" ? reply : [401, {}]));
    await expect(authApi.getProfile()).rejects.toBeTruthy();
    expect(readTokens()).not.toBeNull();
  });
  it("yenileme reddedilince oturum kapanır; herkese açık uç yine çalışır", async () => {
    saveTokens({ access: token(-5), refresh: token(9999) }, true);
    serve((url) => (url === "/auth/refresh" ? [401, {}] : [200, { total_count: 3 }]));
    await expect(anomalyApi.getStats()).resolves.toMatchObject({ total_count: 3 });
    expect(readTokens()).toBeNull();
    expect(getSession().status).toBe("anonymous");
  });
  it("401 bir kez yenilenir, sonsuz döngüye girmez", async () => {
    saveTokens({ access: token(3600), refresh: token(9999) }, true);
    serve((url) => (url === "/auth/refresh" ? [200, { access_token: token(3600, "x"), refresh_token: null }] : [401, {}]));
    await expect(authApi.getProfile()).rejects.toBeTruthy();
    expect(calls.map((c) => c.url)).toEqual(["/auth/me", "/auth/refresh", "/auth/me"]);
  });
});

it("yanlış şifrede yenileme denenmez, asıl ileti görünür (F7)", async () => {
  saveTokens({ access: token(-5), refresh: token(9999) }, true);
  serve(() => [401, { detail: { error: "invalid_credentials", message: "E-posta ya da şifre hatalı." } }]);
  const error = await authApi.login({ email: "a@b.co", password: "x" }).catch((e: unknown) => e);
  expect(calls.map((c) => c.url)).toEqual(["/auth/login"]);
  expect(getApiError(error)).toBe("E-posta ya da şifre hatalı.");
});

it("kaynak listesi FastAPI'nin okuduğu biçimde gider", async () => {
  serve(() => [200, {}]);
  await anomalyApi.compareTiles({ lat: 1, lng: 2, providers: ["esri", "ign"] });
  expect(decodeURIComponent(calls[0].url)).toContain("providers=esri&providers=ign");
});
