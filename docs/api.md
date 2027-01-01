# API

Kök: `/api/v1`. Şemaların tamamı çalışan sunucuda `/docs` (OpenAPI) altındadır; burada akış ve kurallar var.
Kimlik gerektiren uçlar `Authorization: Bearer <access_token>` ister. Hatalar `{"detail": {"error": "<kod>",
"message": "<Türkçe ileti>"}}` biçimindedir; her yanıt `X-Request-ID` taşır.

## Bulgular

| Uç | Kimlik | Ne yapar |
|---|---|---|
| `GET /anomalies/` | | Liste. `category`, `status`, `min_confidence` (varsayılan 40), `sort=newest\|confidence`, `page`, `limit` (≤ 100); alan için `bbox=batı,güney,doğu,kuzey` ya da `lat`+`lng`+`radius_km` (≤ 500). `bbox` 180° meridyenini aşabilir. Her kayıt `tiles` alanında bütün kaynak karolarını taşır. |
| `GET /anomalies/{id}` | | Ayrıntı: karolar, puanın gerekçesi, oy özeti. |
| `GET /anomalies/{id}/history` | | Esri Wayback zaman şeridi (`pending`, `ready`, `empty`, `failed`). Puana katılmaz. |
| `GET /anomalies/{id}/ml-footprints` | | Microsoft bina izleriyle kıyas. Puana katılmaz. |
| `GET /anomalies/{id}/verifications` | | Oylar ve yorumlar. |
| `POST /anomalies/{id}/verify` | ✓ | `{"vote": "CONFIRM"\|"DENY"\|"UNCERTAIN", "comment": "…"}`. Kişi başı tek oy; yeniden gönderilen oy eskisini değiştirir. |
| `GET /anomalies/stats` | | Sayaçlar ve kategori dağılımı. |
| `GET /anomalies/export` | | `format=json\|csv`, aynı süzgeçler. |
| `GET /anomalies/tiles/compare` | | Bir koordinatın karolarını kayıt oluşturmadan karşılaştırır. MapTiler kotası harcadığı için ayrı sınırdadır. |

## Gizemli yerler

Yerlerin kendisi API'den değil, ön yüzün hazır dosyalarından gelir. API yalnız oyları tutar; bilinmeyen yer 404 döner.

| Uç | Kimlik | Ne yapar |
|---|---|---|
| `GET /places/{id}/votes` | | Oy sayıları; oturum varsa kendi oyu. |
| `PUT /places/{id}/vote` | ✓ | `{"vote": "EXPLAINED"\|"MYSTERY"}`. Kişi başı tek oy; yenisi eskisinin yerine geçer. |
| `DELETE /places/{id}/vote` | ✓ | Oyu geri alır. |

## Tarama

`POST /anomalies/scan` (kimlik gerekir): `{"lat": 51.6566, "lng": 5.708}`. Yanıt `task_id` ve `status_url` verir;
durum `GET /anomalies/scan/{task_id}/status` ile izlenir, bilinmeyen görev 404 döner.

Karşılaştırma her zaman z16'da, noktayı içeren tek karoda yapılır. `zoom` ve `radius_km` geriye uyum için kabul
edilir; yanıttaki `radius_applied`, yarıçapın bu kurulumda etkili olup olmadığını söyler (yalnız bina dedektörü açıkken).
Kuyruk kapalıysa yanıt 503 `scan_queue_unavailable` olur ve kullanıcının hakkı geri verilir.

## Kimlik

| Uç | Not |
|---|---|
| `POST /auth/register` | `email`, `username`, `password`. Yanıt e-postanın gönderilip gönderilmediğini söyler. |
| `POST /auth/login` | JSON `email`, `password`. Access token 1 saat, refresh token 30 gün. Beş yanlış denemede 15 dakika kilit. |
| `POST /auth/refresh`, `POST /auth/logout` | |
| `GET /auth/me`, `PATCH /auth/me`, `GET /auth/me/verifications` | Profil, ad/şifre değiştirme, kendi oyları. Şifre değişince bütün oturumlar kapanır. |
| `POST /auth/verify-email`, `POST /auth/resend-verification` | |
| `POST /auth/forgot-password`, `POST /auth/reset-password` | Yanıt hesabın var olup olmadığını söylemez. SMTP kapalıysa 503. |

## Harita ve sistem

`GET /maps/search?q=`, `GET /maps/reverse-geocode` (Nominatim; önbellekli, saniyede en çok bir istek),
`GET /maps/region-stats`, `GET /health` (bileşen durumu), `/health/liveness`, `/health/readiness` (hazır değilse 503).

## Hız sınırları

IP başına; değerler `.env` ile değişir (`RATE_LIMIT_*`). Aşımda 429, `Retry-After` ve süreyi söyleyen ileti döner.

| Sınıf | Sınır |
|---|---|
| Okuma | 240/dk |
| Yazma | 60/dk |
| Yer arama | 30/dk |
| Karo karşılaştırma | 20/dk |
| Giriş | 5/dk |
| Kayıt, e-posta işlemleri | 5/saat |
| Tarama | IP başına 10/saat, hesap başına 5/saat |
