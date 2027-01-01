import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, describe, expect, it } from "vitest";
import api, { anomalyApi, getApiError } from "./api";
import { SessionEndedError } from "./session";

const config = { headers: {} } as InternalAxiosRequestConfig;
const fail = (status: number, data: unknown) => new AxiosError("x", "ERR", config, null, { status, data, statusText: "", headers: {}, config });
const adapter = api.defaults.adapter;
afterEach(() => {
  api.defaults.adapter = adapter;
});

describe("hata metni", () => {
  const down = "Sunucu şu an yanıt veremiyor. Biraz sonra yeniden deneyin.";
  it.each([
    [500, { detail: "x" }],
    [500, { message: "Traceback (most recent call last)" }],
    [502, "<html><body>Bad Gateway</body></html>"],
    [503, { detail: { error: "bilinmeyen", message: "pool timeout" } }],
    [504, null],
  ])("%i gövdesi kullanıcıya basılmaz", (status, data) => {
    expect(getApiError(fail(status, data))).toBe(down);
  });

  it("5xx'te bilinen neden kendi cümlemizle söylenir, gövdenin metniyle değil", () => {
    const text = getApiError(fail(503, { detail: { error: "scan_queue_unavailable", message: "redis down" } }));
    expect(text).toMatch(/^Tarama kuyruğuna ulaşılamadı/);
    expect(getApiError(fail(503, { detail: { error: "email_disabled", message: "x" } }))).toMatch(/^E-posta gönderimi bu sunucuda kapalı/);
  });

  it("ağ kopması ne yapılacağını söyler", () => {
    expect(getApiError(new AxiosError("Network Error", "ERR_NETWORK", config))).toBe("Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.");
    expect(getApiError(new AxiosError("timeout of 30000ms exceeded", "ECONNABORTED", config))).not.toContain("timeout");
  });

  it("bizim yazdığımız 4xx iletisi geçer", () => {
    expect(getApiError(fail(401, { detail: { error: "invalid_credentials", message: "E-posta ya da şifre hatalı." } }))).toBe("E-posta ya da şifre hatalı.");
    expect(getApiError(fail(422, { detail: "Arama en az 2 karakter olmalı." }))).toBe("Arama en az 2 karakter olmalı.");
    expect(getApiError(fail(422, { detail: { messages: ["Bir rakam ekleyin.", "Bir büyük harf ekleyin."] } }))).toBe("Bir rakam ekleyin. Bir büyük harf ekleyin.");
    expect(getApiError(fail(422, { detail: [{ loc: ["body", "username"], type: "string_too_short", msg: "String should…" }] }))).toBe("Kullanıcı adı çok kısa.");
  });

  it("tanınmayan 4xx gövdesi durum koduna göre yazılır", () => {
    expect(getApiError(fail(404, { detail: "Not Found" }))).toBe("İstenen kayıt bulunamadı.");
    expect(getApiError(fail(413, "<html>Request Entity Too Large</html>"))).toBe("İstek tamamlanamadı. Bilgileri kontrol edip yeniden deneyin.");
    expect(getApiError(fail(429, { error: "Rate limit exceeded: 60 per 1 minute" }))).toMatch(/^Çok fazla istek/);
  });

  it("programın kendi hatası ekrana düşmez; oturum bitişi düşer", () => {
    expect(getApiError(new TypeError("Cannot read properties of undefined"))).toMatch(/^Sunucudan beklenmeyen bir yanıt geldi/);
    expect(getApiError(new SessionEndedError())).toMatch(/Yeniden giriş yapın/);
  });

  it("200 ile gelen HTML başarı sayılmaz", async () => {
    api.defaults.adapter = async (c) => ({ status: 200, data: "<html>Bakım</html>", statusText: "", headers: {}, config: c });
    const error = await anomalyApi.getStats().catch((e: unknown) => e);
    expect(getApiError(error)).toMatch(/^Sunucudan beklenmeyen bir yanıt geldi/);
  });
});
