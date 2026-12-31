# Kurulum ve yayın

## Tek sunucu (önerilen)

`docker-compose.prod.yml` bütün yığını açar: PostGIS, Redis, göç, API, tarama işçisi, bakım işçisi, zamanlayıcı,
ön yüz ve nginx. CI her push'ta bu yığını derleyip açar ve `/api/v1/health` yanıtını denetler.

```bash
cp .env.example .env      # aşağıdaki değerleri doldurun
docker compose -f docker-compose.prod.yml --profile with-nginx up -d --build
curl -s http://localhost/api/v1/health
```

| Değişken | Not |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Zorunlu |
| `SECRET_KEY` | Zorunlu, en az 32 karakter. Varsayılan değerle üretimde API açılmaz. |
| `MAPTILER_API_KEY` | Zorunlu. Fransa dışında ikinci kaynak budur. |
| `NEXT_PUBLIC_APP_URL` | Zorunlu; sitenin açık adresi. Ön yüze derlemede gömülür, değişince `--build` gerekir. |
| `NEXT_PUBLIC_MAPLIBRE_TOKEN` | Tarayıcıdaki MapTiler altlığı. Anahtarı alan adınızla kısıtlayın. |
| `HTTP_PORT`, `HTTPS_PORT` | nginx'in sunucudaki kapıları; varsayılan 80 ve 443. |
| `SMTP_*` | İsteğe bağlı. Boşsa e-posta kapalıdır, uygulama çalışır. |
| `TRUSTED_PROXY_COUNT` | API'nin önündeki, sizin yönettiğiniz vekil sayısı. Bu yığında 1; önüne CDN koyarsanız 2. Yanlış değer hız sınırını bozar. |
| `METRICS_TOKEN` | Doluysa `/metrics` bu belirteci ister. |

**HTTPS.** Sertifikayı `nginx/certs/fullchain.pem` ve `nginx/certs/privkey.pem` olarak koyun, `.env`'e
`NGINX_CONF=nginx.tls.conf` yazın. 80 numaralı kapı 443'e yönlenir. Kendi vekiliniz varsa `with-nginx` profilini
açmayın; API ve ön yüz yalnız `127.0.0.1` üzerinde dinler.

**Kalıcı veri.** `postgres_data` (veritabanı) ve `media_data` (kanıt karoları) hacimlerini yedekleyin.

**İzleme.** `docker-compose.monitoring.yml` eklenir, `GRAFANA_ADMIN_PASSWORD` zorunludur. Alarmların karşılığı:
[runbook.md](runbook.md).

## Railway + Vercel

- **Railway:** PostGIS'li Postgres, Redis ve kökü `backend` olan **tek** servis. `backend/railway.toml` göçü çalıştırır,
  API ile işçiyi aynı serviste açar: Railway hacmi servisler arasında paylaşılamaz, karoları işçi yazar, API sunar.
  Hacmi `/app/data`'ya bağlayın. Değişkenler: `DATABASE_URL` (`postgresql+asyncpg://…`), `REDIS_URL`, `SECRET_KEY`,
  `ENVIRONMENT=production`, `MAPTILER_API_KEY`, `FRONTEND_URL`, `ALLOWED_ORIGINS=["https://siteniz"]`, `TRUSTED_PROXY_COUNT=1`.
- **Vercel:** kök `frontend`. `NEXT_PUBLIC_API_URL` ve `API_INTERNAL_URL` = `https://api-adresiniz/api/v1`,
  `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_MAPLIBRE_TOKEN`.

Bu yol yapılandırma olarak hazır, canlı bir hesapta denenmedi.

## Staging

`.github/workflows/deploy-staging.yml` yalnız elle tetiklenir; sunucu ve sırları tanımlanana kadar çalışmaz.
