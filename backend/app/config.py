from typing import List, Literal, Optional

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET_KEY = "supersecretkey_change_in_production"
PRODUCTION_ENVIRONMENTS = ("production", "prod", "staging")


class Settings(BaseSettings):
    # APP Configuration
    APP_NAME: str = "GhostBuilding"
    VERSION: str = "0.1.0"
    DEBUG: bool = False
    ENVIRONMENT: str = "dev"
    # DEBUG | INFO | WARNING | ERROR (API ve işçi)
    LOG_LEVEL: str = "INFO"
    SECRET_KEY: str = DEFAULT_SECRET_KEY
    ALLOWED_ORIGINS: List[str] = ["*"]
    # Uygulamanın önündeki, X-Forwarded-For'a ekleme yapan bizim vekil sayımız (nginx = 1).
    # 0 iken başlık yok sayılır: istemci kendi adresini uyduramaz.
    TRUSTED_PROXY_COUNT: int = 0
    # Dış servislere (Nominatim, Overpass, karo sunucuları) giden isteklerde kimlik. Kendi kurulumunu
    # yayınlayan, iletişim adresini buraya yazar.
    HTTP_USER_AGENT: str = "GhostBuilding/0.2 (+https://github.com/Scryne/GhostBuilding)"
    MAX_SCAN_RADIUS_KM: int = 50
    # Anomali puanı 50 = sinyal, sıradan konumların p99'unu aşıyor (bkz. docs/algorithms.md).
    ANOMALY_CONFIDENCE_THRESHOLD: float = 50.0
    # Eşikler bu zoom seviyesinde ölçüldü; tarama bu seviyede analiz eder.
    ANALYSIS_ZOOM: int = 16

    # DATABASE Configuration
    DATABASE_URL: str
    DATABASE_POOL_SIZE: int = 20
    MAX_OVERFLOW: int = 10

    # REDIS Configuration
    REDIS_URL: str
    CACHE_TTL_SECONDS: int = 3600

    # API KEYS (Optional)
    # MapTiler Satellite: ikinci bağımsız uydu kaynağı (tile_fetcher). Yoksa karşılaştırma
    # yalnız Esri ile yapılır — tek kaynakla sağlayıcılar arası fark hesaplanamaz.
    MAPTILER_API_KEY: Optional[str] = None
    # Hava/uydu görüntüsünde bina ayak izi için eğitilmiş YOLO ağırlıkları (.pt). Tanımlı
    # değilse OSM ↔ görüntü karşılaştırması (hayalet bina / gizli yapı) ÇALIŞMAZ: genel
    # COCO modeli yukarıdan bina tanımaz, sonucu uydurma olur.
    BUILDING_DETECTOR_WEIGHTS: Optional[str] = None
    # Microsoft ML bina izleri kanıtı (docs/spike-bina-izleri.md Deneme 2): bulgu başına bir kez,
    # z9 dosyası (onlarca MB) STORAGE_ROOT/ml_footprints altına önbelleklenir. Puana girmez.
    ENABLE_ML_FOOTPRINTS: bool = True
    # Kullanılmıyor: Google tile'ları artık çekilmiyor (resmî olmayan uç). Eski .env'ler
    # bozulmasın diye alan duruyor.
    GOOGLE_MAPS_API_KEY: Optional[str] = None
    MAPBOX_API_KEY: Optional[str] = None
    SENTINEL_HUB_CLIENT_ID: Optional[str] = None
    SENTINEL_HUB_CLIENT_SECRET: Optional[str] = None
    OPENAI_API_KEY: Optional[str] = None

    # STORAGE Configuration (MinIO / Local)
    MINIO_ENDPOINT: str = "minio:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_SECURE: bool = False
    MINIO_BUCKET: str = "satellite-images"
    STORAGE_ROOT: str = "data"

    # RATE LIMITING Configuration
    # Sınır sınıfları (eşleşme: app/middleware/rate_limiter.py RATE_LIMIT_RULES):
    #   okuma  — GET/HEAD: harita açılışı tek başına 6-8 istek atıyor, 60/dk hızlı gezinmeyi kesiyordu
    #   yazma  — kalan her yöntem (oy, yorum, profil): sıkı
    #   kimlik / tarama / e-posta — kendi dar sınırları
    RATE_LIMIT_READ_PER_MINUTE: int = 240
    RATE_LIMIT_PER_MINUTE: int = 60
    RATE_LIMIT_SCAN_PER_HOUR: int = 10
    # Aynı hesabın saatlik taraması (IP sınırına ek; hesap paylaşılan adresten bağımsız sayılır).
    RATE_LIMIT_SCAN_PER_USER_PER_HOUR: int = 5
    # Üçüncü taraf kotası harcayan okuma uçları
    RATE_LIMIT_TILE_COMPARE_PER_MINUTE: int = 20
    RATE_LIMIT_GEOCODE_PER_MINUTE: int = 30
    RATE_LIMIT_LOGIN_PER_MINUTE: int = 5
    # Parola sıfırlama / doğrulama yeniden gönderme: IP başına (middleware) ve hedef adres
    # başına (auth_service) saatlik üst sınır. Adres sınırı aşılınca yanıt değişmez, yalnız
    # e-posta gönderilmez — aksi hâlde sınır hesabın varlığını sızdırırdı.
    RATE_LIMIT_EMAIL_ACTIONS_PER_HOUR: int = 5
    RATE_LIMIT_EMAIL_PER_ADDRESS_PER_HOUR: int = 3
    RATE_LIMIT_RESET_SUBMIT_PER_HOUR: int = 10

    # E-POSTA (SMTP) Configuration
    # SMTP_HOST tanımsızsa e-posta gönderimi KAPALIDIR: uygulama çalışır, açılışta ve
    # /health'te "kapalı" der, kayıt yanıtı bunu bildirir, parola sıfırlama 503 döner.
    SMTP_HOST: Optional[str] = None
    SMTP_PORT: int = 587
    SMTP_USERNAME: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    # Gönderen adresi, ör. "GhostBuilding <noreply@alanadi>". Tanımsızsa SMTP_USERNAME.
    SMTP_FROM: Optional[str] = None
    # "starttls" (587), "ssl" (465) ya da "none" (yalnız yerel/test sunucusu).
    SMTP_SECURITY: Literal["starttls", "ssl", "none"] = "starttls"
    SMTP_TIMEOUT_SECONDS: float = 10.0
    # E-postadaki bağlantıların kökü (ön yüz adresi). APP_NAME bir ad, adres değildir.
    FRONTEND_URL: str = "http://localhost:3000"
    EMAIL_VERIFY_TOKEN_HOURS: int = 24
    PASSWORD_RESET_TOKEN_MINUTES: int = 30

    # SENTRY Configuration
    SENTRY_DSN: Optional[str] = None
    SENTRY_TRACES_SAMPLE_RATE: float = 0.2
    SENTRY_PROFILES_SAMPLE_RATE: float = 0.1

    # MONITORING Configuration
    ENABLE_PROMETHEUS: bool = True
    # Tanımlıysa /metrics yalnız ``Authorization: Bearer <değer>`` ile açılır.
    METRICS_TOKEN: Optional[str] = None
    # Celery işçisinin kendi ölçüm portu (API süreci işçinin sayaçlarını göremez). 0 = kapalı.
    WORKER_METRICS_PORT: int = 0

    model_config = SettingsConfigDict(
        env_file=".env", 
        env_file_encoding="utf-8", 
        extra="ignore"
    )

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() in PRODUCTION_ENVIRONMENTS

    @model_validator(mode="after")
    def _production_needs_real_secret(self) -> "Settings":
        """Depodaki varsayılan anahtarla açılan üretim sunucusunda herkes yönetici token'ı üretebilir."""
        if self.is_production and (self.SECRET_KEY == DEFAULT_SECRET_KEY or len(self.SECRET_KEY) < 32):
            raise ValueError(
                "SECRET_KEY üretimde en az 32 karakterlik kendi değeriniz olmalı "
                "(ör. python -c \"import secrets; print(secrets.token_urlsafe(48))\")."
            )
        return self

settings = Settings()
