# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
### Gizem haritası (Ocak 2027)
- **Yeni açılış ekranı:** gerçek uydu küresinde 1.514 gizemli yer, 10 tür, 571 yazılı ve kaynaklı dosya; yıl kaydırıcısı (Esri
  Wayback), yandan bakış, arama, rastgele yer, yakındakiler.
- **Adresler:** her yerin sayfası `/yer/<ad>`. Uydu karşılaştırma haritası `/gizlenen`'e taşındı; eski `/?a=…` bağlantıları
  sorgusuyla oraya yönlenir.
- **Oy:** `GET /places/{id}/votes`, `PUT|DELETE /places/{id}/vote`, göç `a5`.
- **Arayüz:** bütün sayfalar koyu dile geçti; telefonda ekrandan taşan hesap düğmesi düzeltildi.
- **Yakınlık:** her yer gerçek boyuna göre açılır; 175 kraterin çapı ve büyük doğal yerlerin ölçüsü kaynaktan alındı.
- **Konum:** kaynakla karşılaştırılan yerlerden 13'ü düzeltildi; var olmadığı anlaşılan adalar ve belirsiz noktalar "yaklaşık" sayılır.
- **Eksik karo:** bir ölçekte uydu görüntüsü yoksa üst ölçeğin parçası büyütülür; servis kesilirse ekran söyler.

### Aralık 2026 denetimi
Ayrıntı: `docs/denetim-2026-12-30.md`.
- **Arayüz yeniden yapıldı:** karolar merkezde (yan yana, perde, fark, değiştir; 1×/2×/4×), harita ve süzgeç durumu adreste,
  profilde ad ve şifre değiştirme.
- **Motor:** taban kaynak sayısına göre ayrı uygulanıyor; taban ve referans taraması yeniden ölçüldü (işaretlenen tesis 3 → 2).
- **Göç `a4`:** oy ve kullanıcı adı tekilliği (harf farkı dahil), mesafe sorgusu için coğrafya indeksi.
- **Davranış:** üretimde varsayılan `SECRET_KEY` ile API açılmaz; `X-Forwarded-For` yalnız `TRUSTED_PROXY_COUNT` kadar vekilden
  okunur; hazır olmayan `/health/readiness` 503, bilinmeyen tarama 404 döner.
- **Dağıtım:** üretim yığını göç, bakım işçisi, ortak medya hacmi ve TLS ile; izlemede varsayılan parola yok.

### Added
- SMTP e-posta gönderimi (`SMTP_*`, `FRONTEND_URL`); yapılandırılmamışsa uygulama çalışır ve "e-posta kapalı" der.
- E-posta doğrulama sayfası (`/auth/verify-email`): doğrulandı, zaten doğrulanmış, süresi dolmuş, geçersiz, yeniden gönder.
- Şifre sıfırlama: `/auth/forgot-password`, `/auth/reset-password`; tek kullanımlık, 30 dakikalık bağlantı;
  hesap varlığını sızdırmayan yanıt; IP ve adres başına hız sınırı; sıfırlamada tüm eski oturumlar geçersiz.
- API: `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/forgot-password`, `POST /auth/reset-password`.

### Changed
- Doğrulama bağlantısı artık `APP_NAME` yerine `FRONTEND_URL` kökünden kurulur; token URL parçasında taşınır.
- Kayıt/giriş/doğrulama log'larına e-posta adresi ve token yazılmaz.
- `GET /auth/verify-email` hata kodları: `token_expired` ve `invalid_token` (eskiden ortak `invalid_or_expired_token`).

## [v0.1.0] - 2026-04-13
### Added (Initial Release Core Features)
- **MapLibre GL Interface**: High-performance interactive map with multi-provider tile layering.
- **FastAPI Backend**: Asynchronous core engine for fast data retrieval and routing.
- **Celery Scan Orchestration**: Grid-based background scanning queue for continuous intelligence gathering.
- **Computer Vision Pipelines**: Basic implementation of `BlurDetector` and `PixelDiffAnalyzer`.
- **Authentication System**: Secure JWT-based registration and login protocols.
- **Trust Scoring System**: Gamified user evaluation system for anomaly verification.
- **Automated Alerts**: Email and dashboard notification architecture for critical anomalies.
- **Production Monitoring Stack**: Complete Prometheus + Grafana Sentry observability ecosystem.

### Known Limitations
- High-density urban areas with heavy 3D building data may currently trigger false positive `GHOST_BUILDING` returns.
- Apple Maps tile parsing is currently experimental and not fully integrated into SSIM comparisons.
- NASA GIBS historical time-series alignment has a ±15 meter geometric shift that needs algorithmic correction.

### Future Roadmap
- Complete YOLOv8 integration for automated object detection inside bounding boxes.
- Edge-based processing for anomaly detection running on the client.
- Mobile responsive optimizations for the exploration grid.
