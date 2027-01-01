// ═══════════════════════════════════════════════════════════════════════════
// Tipli API istemcisi. Oturum kuralları src/lib/session.ts'tedir; burada yalnız istek katmanı var.
// ═══════════════════════════════════════════════════════════════════════════

import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import {
  SessionEndedError,
  isExpired,
  readTokens,
  refreshAccess,
} from "./session";
import { PUBLIC_API_URL } from "./site";
import type {
  PaginatedResponse,
  AnomalyListItem,
  AnomalyDetail,
  AnomalyHistory,
  AnomalyMlFootprints,
  ScanRequest,
  ScanResponse,
  ScanStatusResponse,
  TileCompareResponse,
  StatsResponse,
  RegisterRequest,
  RegisterResponse,
  LoginRequest,
  TokenResponse,
  LogoutRequest,
  MessageResponse,
  UserProfile,
  ProfileUpdateRequest,
  VerifyRequest,
  VerifyResponse,
  VerificationSummary,
  ApiError,
  MyVerification,
  VerifyEmailResponse,
  ResendVerificationRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  PlaceResult,
  PlaceVoteSummary,
  PlaceVoteValue,
} from "./types";

const api = axios.create({
  baseURL: PUBLIC_API_URL,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
  // FastAPI diziyi "providers=esri&providers=ign" biçiminde okur; axios varsayılanı "providers[]=" yazar.
  paramsSerializer: { indexes: null },
});

type RetriableRequest = InternalAxiosRequestConfig & { _retried?: boolean };

/**
 * Oturumu olmayanın kullandığı uçlar. Buradaki 401 "şifre yanlış" ya da "bağlantı geçersiz"
 * demektir; token yenileme denenmez, yoksa asıl hata iletisi kaybolur.
 */
const SESSIONLESS = /^\/auth\/(login|register|refresh|logout|verify-email|resend-verification|forgot-password|reset-password)$/;

const refresh = () =>
  refreshAccess(
    (token) =>
      axios
        .post<TokenResponse>(`${PUBLIC_API_URL}/auth/refresh`, { refresh_token: token }, { timeout: 15_000 })
        .then((r) => r.data),
    (error) => axios.isAxiosError(error) && [400, 401, 403, 422].includes(error.response?.status ?? 0)
  );

api.interceptors.request.use(async (config) => {
  const tokens = readTokens();
  if (!tokens) return config;
  let access = tokens.access;
  if (isExpired(access) && !SESSIONLESS.test(config.url ?? "")) {
    try {
      access = await refresh();
    } catch {
      // Yenilenemedi: herkese açık uçlar yine çalışsın, korumalı uç kendi 401'ini versin.
      access = "";
    }
  }
  if (access) config.headers.Authorization = `Bearer ${access}`;
  return config;
});

// Aradaki bir vekil 200 ile HTML sayfası döndürebilir; gövde JSON değilse yanıt başarılı sayılmaz.
api.interceptors.response.use((response) => {
  if (typeof response.data === "string" && response.data.trim() !== "") {
    throw new AxiosError("JSON olmayan yanıt", "ERR_BAD_RESPONSE", response.config, response.request, response);
  }
  return response;
});

api.interceptors.response.use(undefined, async (error: AxiosError<ApiError>) => {
  const request = error.config as RetriableRequest | undefined;
  const sentToken = Boolean(request?.headers?.Authorization);
  if (error.response?.status !== 401 || !request || request._retried || !sentToken || SESSIONLESS.test(request.url ?? "")) {
    return Promise.reject(error);
  }
  request._retried = true;
  try {
    request.headers.Authorization = `Bearer ${await refresh()}`;
  } catch (refreshError) {
    return Promise.reject(refreshError instanceof SessionEndedError ? refreshError : error);
  }
  return api(request);
});

// ── API Helper ────────────────────────────────────────────────────────────

type ValidationIssue = { loc?: unknown[]; msg?: string; type?: string };

const FIELD_LABELS: Record<string, string> = {
  email: "E-posta adresi",
  username: "Kullanıcı adı",
  password: "Şifre",
  new_password: "Yeni şifre",
  lat: "Enlem",
  lng: "Boylam",
  comment: "Yorum",
};

/** Sunucunun İngilizce doğrulama iletisini kullanıcıya gösterilecek Türkçe cümleye çevirir. */
function validationMessage(issues: ValidationIssue[]): string {
  const first = issues[0];
  const field = String(first.loc?.[first.loc.length - 1] ?? "");
  const label = FIELD_LABELS[field] ?? "Gönderilen bilgi";
  if (field === "email") {
    return "E-posta adresi geçerli değil. Gerçek bir alan adıyla (ör. ad@alanadi.com) yeniden deneyin.";
  }
  if (first.type?.startsWith("string_too_short")) return `${label} çok kısa.`;
  if (first.type?.startsWith("string_too_long")) return `${label} çok uzun.`;
  if (first.type === "missing") return `${label} gerekli.`;
  return `${label} geçerli değil. Kontrol edip yeniden deneyin.`;
}

function statusMessage(status: number): string {
  if (status === 401) return "Oturumunuz sona erdi. Yeniden giriş yapın.";
  if (status === 403) return "Bu işlem için yetkiniz yok.";
  if (status === 404) return "İstenen kayıt bulunamadı.";
  if (status === 429) return "Çok fazla istek gönderildi. Biraz bekleyip yeniden deneyin.";
  if (status >= 500) return "Sunucu şu an yanıt veremiyor. Biraz sonra yeniden deneyin.";
  return "İstek tamamlanamadı. Bilgileri kontrol edip yeniden deneyin.";
}

/** FastAPI'nin kendi İngilizce iletileri; kullanıcıya durum koduna göre Türkçesi söylenir. */
const FRAMEWORK_MESSAGES = new Set(["Not Found", "Method Not Allowed", "Not authenticated", "Internal Server Error"]);

/** 5xx'te kullanıcının ne yapacağını değiştiren bilinen nedenler. Gövdenin metni gösterilmez, yalnız kodu okunur. */
const OUTAGES: Record<string, string> = {
  scan_queue_unavailable: "Tarama kuyruğuna ulaşılamadı. Hakkınızdan düşülmedi, biraz sonra yeniden deneyin.",
  email_disabled: "E-posta gönderimi bu sunucuda kapalı; bu işlem şu an yapılamıyor.",
};

const UNEXPECTED = "Sunucudan beklenmeyen bir yanıt geldi. Sayfayı yenileyip yeniden deneyin.";

/** Arka ucun 4xx gövdesine kullanıcı için yazdığı ileti; tanınmayan gövdede null. */
function writtenMessage(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const { message, detail } = data as { message?: unknown; detail?: unknown };
  if (typeof message === "string") return message;
  if (typeof detail === "string") return FRAMEWORK_MESSAGES.has(detail) ? null : detail;
  // FastAPI doğrulama hatası (422): { detail: [{ loc: ["body", "email"], msg, type }] }
  if (Array.isArray(detail)) return detail.length > 0 ? validationMessage(detail as ValidationIssue[]) : null;
  if (typeof detail !== "object" || detail === null) return null;
  const inner = detail as { message?: unknown; messages?: unknown };
  if (typeof inner.message === "string") return inner.message;
  // Şifre kuralı ihlali: { detail: { messages: [...] } }
  return Array.isArray(inner.messages) && inner.messages.length > 0 ? inner.messages.map(String).join(" ") : null;
}

/**
 * Kullanıcıya gösterilecek cümle. Sunucunun metni yalnız 4xx'te ve bizim yazdığımız biçimdeyse
 * geçer; 5xx, ağ kopması ve beklenmeyen yanıtta ne olduğunu ve ne yapılacağını biz söyleriz.
 */
export function getApiError(error: unknown): string {
  if (error instanceof SessionEndedError) return error.message;
  if (!axios.isAxiosError(error)) return UNEXPECTED;
  if (!error.response) return "Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.";
  const { status, data } = error.response;
  if (status >= 500) return OUTAGES[getApiErrorCode(error) ?? ""] ?? statusMessage(status);
  if (status < 400) return UNEXPECTED;
  return writtenMessage(data) ?? statusMessage(status);
}

/** Backend'in makine-okunur hata kodu (`detail.error` ya da kök `error`), yoksa null. */
export function getApiErrorCode(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null;
  const data = error.response?.data as
    | { error?: unknown; detail?: unknown }
    | undefined;
  if (!data) return null;
  if (typeof data.detail === "object" && data.detail !== null) {
    const code = (data.detail as { error?: unknown }).error;
    if (typeof code === "string") return code;
  }
  return typeof data.error === "string" ? data.error : null;
}

/** HTTP durum kodu; ağ hatasında null. */
export function getApiStatus(error: unknown): number | null {
  return axios.isAxiosError(error) ? error.response?.status ?? null : null;
}

// ═══════════════════════════════════════════════════════════════════════════
// AUTH ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════

export const authApi = {
  /** POST /auth/register — Yeni kullanıcı kaydı */
  register: (body: RegisterRequest) =>
    api.post<RegisterResponse>("/auth/register", body).then((r) => r.data),

  /** POST /auth/login — Giriş yap, token al */
  login: (body: LoginRequest) =>
    api.post<TokenResponse>("/auth/login", body).then((r) => r.data),

  /** POST /auth/logout — Oturumu kapat */
  logout: (body?: LogoutRequest) =>
    api.post<MessageResponse>("/auth/logout", body || {}).then((r) => r.data),

  /** GET /auth/me/verifications — Kullanıcının kendi oy geçmişi */
  getMyVerifications: (limit = 20) =>
    api
      .get<MyVerification[]>("/auth/me/verifications", { params: { limit } })
      .then((r) => r.data),

  /** GET /auth/me — Profil bilgisi */
  getProfile: () =>
    api.get<UserProfile>("/auth/me").then((r) => r.data),

  /** PATCH /auth/me — Profil güncelle */
  updateProfile: (body: ProfileUpdateRequest) =>
    api.patch<UserProfile>("/auth/me", body).then((r) => r.data),

  /** POST /auth/verify-email — E-posta doğrulama (token gövdede: erişim log'larına düşmez) */
  verifyEmail: (token: string) =>
    api.post<VerifyEmailResponse>("/auth/verify-email", { token }).then((r) => r.data),

  /** POST /auth/resend-verification — Yeni doğrulama bağlantısı (hesap varlığını sızdırmaz) */
  resendVerification: (body: ResendVerificationRequest) =>
    api
      .post<MessageResponse>("/auth/resend-verification", body)
      .then((r) => r.data),

  /** POST /auth/forgot-password — Şifre sıfırlama bağlantısı iste */
  forgotPassword: (body: ForgotPasswordRequest) =>
    api.post<MessageResponse>("/auth/forgot-password", body).then((r) => r.data),

  /** POST /auth/reset-password — Tek kullanımlık bağlantıyla yeni şifre belirle */
  resetPassword: (body: ResetPasswordRequest) =>
    api.post<MessageResponse>("/auth/reset-password", body).then((r) => r.data),
};

// ═══════════════════════════════════════════════════════════════════════════
// ANOMALY ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════

export interface AnomalyListParams {
  lat?: number;
  lng?: number;
  radius_km?: number;
  /** batı,güney,doğu,kuzey (batı > doğu ise kutu 180. meridyeni aşar) */
  bbox?: string;
  category?: string;
  min_confidence?: number;
  status?: string;
  sort?: "newest" | "confidence";
  page?: number;
  limit?: number;
}

export const anomalyApi = {
  /** GET /anomalies — Anomali listesi (mekansal + filtre) */
  list: (params?: AnomalyListParams) =>
    api
      .get<PaginatedResponse<AnomalyListItem>>("/anomalies/", { params })
      .then((r) => r.data),

  /** GET /anomalies/:id — Anomali detayı */
  getById: (id: string) =>
    api.get<AnomalyDetail>(`/anomalies/${id}`).then((r) => r.data),

  /** GET /anomalies/:id/history — Esri Wayback zaman serisi (yoksa kuyruğa atılır) */
  getHistory: (id: string) =>
    api.get<AnomalyHistory>(`/anomalies/${id}/history`).then((r) => r.data),

  /** GET /anomalies/:id/ml-footprints — Microsoft ML bina izi kanıtı (yoksa kuyruğa atılır) */
  getMlFootprints: (id: string) =>
    api.get<AnomalyMlFootprints>(`/anomalies/${id}/ml-footprints`).then((r) => r.data),

  /** GET /anomalies/stats — İstatistikler */
  getStats: () =>
    api.get<StatsResponse>("/anomalies/stats").then((r) => r.data),

  /** POST /anomalies/scan — Tarama başlat */
  startScan: (body: ScanRequest) =>
    api.post<ScanResponse>("/anomalies/scan", body).then((r) => r.data),

  /** GET /anomalies/scan/:taskId/status — Tarama durumu */
  getScanStatus: (taskId: string) =>
    api
      .get<ScanStatusResponse>(`/anomalies/scan/${taskId}/status`)
      .then((r) => r.data),

  /** GET /anomalies/tiles/compare — Tile karşılaştırma */
  compareTiles: (params: {
    lat: number;
    lng: number;
    zoom?: number;
    providers?: string[];
  }) =>
    api
      .get<TileCompareResponse>("/anomalies/tiles/compare", { params })
      .then((r) => r.data),
};

// ═══════════════════════════════════════════════════════════════════════════
// VERIFICATION ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════

export const verificationApi = {
  /** POST /anomalies/:id/verify — Oy ver */
  verify: (anomalyId: string, body: VerifyRequest) =>
    api
      .post<VerifyResponse>(`/anomalies/${anomalyId}/verify`, body)
      .then((r) => r.data),

  /** GET /anomalies/:id/verifications — Doğrulama özeti */
  getSummary: (anomalyId: string, page?: number, limit?: number) =>
    api
      .get<VerificationSummary>(`/anomalies/${anomalyId}/verifications`, {
        params: { page, limit },
      })
      .then((r) => r.data),
};

export const placesApi = {
  /** GET /maps/search — Yer adı araması (Nominatim; sunucuda önbelleklenir ve sıraya alınır) */
  search: (q: string) =>
    api.get<PlaceResult[]>("/maps/search", { params: { q, limit: 5 } }).then((r) => r.data),
};

export const placeVotesApi = {
  /** GET /places/:id/votes — Gizemli yerin oy sayıları (girişliyse kendi oyu da) */
  get: (id: string) => api.get<PlaceVoteSummary>(`/places/${id}/votes`).then((r) => r.data),

  /** PUT /places/:id/vote — Oy ver ya da değiştir */
  put: (id: string, vote: PlaceVoteValue) => api.put<PlaceVoteSummary>(`/places/${id}/vote`, { vote }).then((r) => r.data),

  /** DELETE /places/:id/vote — Oyu geri al */
  remove: (id: string) => api.delete<PlaceVoteSummary>(`/places/${id}/vote`).then((r) => r.data),
};

export default api;
