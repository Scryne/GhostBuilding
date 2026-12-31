# İşletim rehberi

Alarmların (`monitoring/prometheus/alert_rules.yml`) her biri buradaki bir başlığa bağlanır. Komutlar üretim
yığını içindir; `dc` = `docker compose -f docker-compose.prod.yml`.

<a id="hata-orani"></a>

## Hata oranı

Son 5 dakikadaki 5xx oranı %5'i geçti.

1. `curl -s localhost:8000/api/v1/health`: hangi bileşen `error`?
2. `dc logs --tail 200 backend | grep '"level": "error"'`: kayıtlardaki `request_id` yanıtın `X-Request-ID` başlığıyla aynıdır.
3. Veritabanı kapalıysa `dc ps db`, disk doluysa `df -h`. Şema geride kaldıysa `dc run --rm migrate`.

<a id="yavas-yanit"></a>

## Yavaş yanıt

p95 yanıt süresi 2 sn'yi geçti ya da eşzamanlı istek 100'ü aştı.

1. Panodaki "Request Rate by Endpoint" ile hangi ucun yavaş olduğunu bulun.
2. Yer araması Nominatim'e gider; o servis yavaşsa yalnız arama etkilenir.
3. Redis kapalıysa her istek bağlantı denemesi kadar bekler: `dc ps redis`.

<a id="api-kapali"></a>

## API kapalı

`dc ps backend`, ardından `dc logs --tail 100 backend`. Açılışta düşüyorsa neden genellikle ayardır: eksik ya da kısa
`SECRET_KEY` açık bir iletiyle açılışı durdurur.

<a id="gorevler-dusuyor"></a>

## Görevler düşüyor

Celery görevlerinin %10'undan fazlası başarısız.

1. `dc logs --tail 200 celery_worker`.
2. "erişim reddedildi" MapTiler anahtarının geçersiz ya da kotasının dolu olduğunu söyler. Fransa dışında taramalar bu
   durumda başarısız olur, çünkü karşılaştıracak ikinci kaynak kalmaz.
3. Açık deniz ve kutup noktalarındaki taramalar da başarısız sayılır; tek tük görülmeleri normaldir.

<a id="isci-kapali"></a>

## İşçi kapalı

Taramalar kuyrukta bekler, kullanıcı "sırada" görür. `dc up -d celery_worker celery_maintenance`. İşçi sürekli yeniden
başlıyorsa kaydın ilk satırlarına bakın; `VersionMismatch` celery, kombu ve redis sürümlerinin uyuşmadığını gösterir.

<a id="yavas-tarama"></a>

## Yavaş tarama

Bir tarama normalde 1 saniyenin altındadır. Dakikalar sürüyorsa karo kaynaklarından biri yanıt vermiyordur; kaynak başına
hız sınırı ve üç deneme beklemeyi uzatır. `dc logs celery_worker | grep deneme`.
