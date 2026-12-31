# Algoritmalar ve kalibrasyon

Bir tarama, koordinat için uygun kaynaklardan (Esri World Imagery, MapTiler Satellite, Fransa'da
IGN ortofoto) aynı z16 karoyu indirir ve iki sinyal ölçer. Ham ölçümler doğrudan puan değildir:
her biri sıradan konumlardan ölçülmüş bir taban dağılımına göre 0–100'e çevrilir.

## 1. Görüntü farkı (`pixel_diff.py`)

- Karolar aynı boyuta **ölçeklenir** (eskiden merkezden kırpılıyordu; farklı çözünürlükteki
  kaynaklar bu yüzden kıyaslanamıyordu).
- Her kaynak çifti için SSIM, mutlak piksel farkı ve histogram ayrışması hesaplanır; "en farklı çift"
  ham farkı verir (%).
- Sıradan bir konum bile ~%70 fark verir (çekim tarihi, mevsim, renk dengesi). Bu yüzden ham fark
  tek başına anlam taşımaz.

## 2. Bulanıklık / sansür (`blur_detector.py`)

Beş kural, her isabet puan katkısıyla birlikte gerekçe olarak yazılır:

| Kural | Katkı |
|---|---|
| Üç ve daha çok kaynakta, en bulanık kaynağın Laplacian varyansı diğerlerinin ortalamasının yarısından az | +30 |
| Yalnız bir kaynakta FFT düşük geçiş izi (yüksek frekans kaybı) | +25 |
| Yalnız bir kaynakta bölgesel bulanıklık anomalisi | +20 |
| Bir kaynak şiddetli bulanık, en az bir kaynak keskin | +15 |
| Bulanık olan tek kaynak, en az iki kaynak keskin | +10 |

Toplam (en fazla 100) ham sansür skorudur.

## 3. Taban dağılımına göre puan

`backend/scripts/calibrate_diff.py` sıradan konumları aynı hattan geçirir ve dağılımı çıkarır:

| Taban | Konum | Fark p90 / p99 | Sansür p90 / p99 |
|---|---|---|---|
| 2 kaynak (Esri + MapTiler) | 40 konum, z16 | %81,1 / %83,2 | 20 / 20 |
| 3 kaynak (+ IGN) | 20 Fransız konumu, z16 | %91,9 / %98,9 | 21 / 58,4 |

Dönüşüm doğrusaldır: taban p90'a kadar 0, p90→p99 arası 0→50, p99→100 arası 50→100. Bir sinyal
50'yi geçerse, ölçülen sıradan konumlardan p99 çizgisinin altında kalanlardan (40'ın 39'u, 20'nin 19'u) sıra dışıdır. Üç kaynakta ölçü üç çiftin en büyüğü olduğu
için dağılım yukarı kayar; iki kaynaklı eşik orada sıradan 20 konumun 5'ini işaretlerdi.

Kalibrasyondan önceki eşikler (%15 / %30) sıradan 40 konumun 39'unu ve 37'sini aşıyordu.

**2026-12-31 yeniden ölçümü.** Sayılar üç nedenle değişti:

1. Sağlayıcılar mozaiklerini yeniledi: eylüldeki 60 taban konumunun 20'sinde ham fark değişti. Aynı gün
   yapılan iki ölçüm birebir aynı çıktı, yani oynaklık ölçümden gelmiyor.
2. "İki kaynaklı" tabandaki Lyon'a IGN de girmişti; betik artık dünya kümesinde yalnız iki kaynağı kullanır.
3. Sansür puanı da kaynak sayısına göre ayrı tabanla hesaplanıyor. Eskiden iki kaynaklı taban üç kaynaklı
   konumlara da uygulanıyordu; Île Longue'un "sansürlü alan" bulgusu bundan doğuyordu.

**+30 kuralı.** Eski koşul ayrıca z-skoru > 2 istiyordu; n kaynakta z en çok √(n−1) olduğu için (iki kaynakta 1,
üçte 1,41) kural hiç çalışmamıştı. İki seçenek ölçüldü: koşulu her kaynak sayısında uygulamak (iki kaynakta
sıradan konumların üçte birinden çoğunda tetikleniyor, seçilmedi) ve yalnız üç kaynakta uygulamak (seçilen).
Karar yalnız taban konumlarına bakılarak verildi. Referans sonucu bu seçime bağlı değil: kural tümden kapalı
kalsaydı da Île Longue (ham 25) üç kaynaklı tabanın p99'unun (32,1) altında kalırdı.

**Sınır.** p99, 40 ve 20 konumdan kestirildiği için neredeyse en yüksek değerdir; eşik kesin değil, kabadır.

Yeniden ölçmek için:

```bash
cd backend
python scripts/calibrate_diff.py --zoom 16 --json ../docs/calibration-z16.json
python scripts/calibrate_diff.py --zoom 16 --bolge fransa --json ../docs/calibration-z16-fransa.json
```

## 4. Kategori kuralları (`anomaly_engine.py`)

- **Sansürlü alan:** bulanıklık puanı 50'yi geçer.
- **Görüntü farkı:** piksel farkı puanı 50'yi geçer, bulanıklık sinyali yoktur.
- **Hayalet bina / gizli yapı:** OSM binaları ile hava görüntüsündeki bina tespitleri karşılaştırılır.
  Yalnız `BUILDING_DETECTOR_WEIGHTS` (hava görüntüsünde bina için eğitilmiş YOLO ağırlıkları) verilirse
  çalışır; `pip install -r requirements-detector.txt` gerekir. Genel amaçlı COCO modeli yukarıdan bina
  tanımadığı için varsayılan olarak kapalıdır.

Eşiği geçen sonuç konum başına tek kayıt olarak saklanır; yeniden taramada güncellenir.

## 5. Tarihsel değişim

`WaybackFetcher` Esri Wayback sürüm listesinden aynı karonun zaman serisini çeker, aynı görüntüyü
döndüren sürümleri (içerik özeti) eler; sürüm listesi 6 saat önbellekte tutulur. `TimeSeriesAnalyzer`
yıl başına bir kare seçer ve ardışık kareleri karşılaştırır.

**Puana katılmaz, ölçüldü (son ölçüm 2026-12-31, `scripts/calibrate_history.py`, `docs/calibration-history-z16.json`).**
60 sıradan konumun ham tarihsel skoru: medyan 100, p90 100, p99 100 (31'i tavanda). Esri şehirleri sık yeniler; her yeni
çekim "yapı belirdi/kayboldu" sayılır. 20 referans tesisin medyanı 46, 7 kontrol konumunun
100: tesisler sıradan şehirlerden **daha az** değişiyor. Sıradan konumları tesislerden ayırmayan bir sinyal puana girerse her şehri
işaretler. "Bulanıklık uygulandı" olayı 60 taban konumunda hiç görülmedi; tek başına eşik kurmaya yetecek
örnek yok. İki ölçüm arasında (10-31 → 12-31) medyan 95'ten 100'e çıktı; karar değişmedi.

**Kanıt olarak kullanılır.** Bir bulgu kaydedilince tarama görevi `build_anomaly_history` görevini kuyruğa
atar; konumun yıllar içindeki farklı görüntüleri ve değişim tarihleri `meta_data["history"]`'ye yazılır ve
bulgu sayfasında "Yıllar içinde" şeridinde gösterilir (`GET /anomalies/{id}/history`; yoksa bir kez
kuyruğa atılır, takılan iş 15 dk, başarısız iş 1 saat sonra yeniden denenir).

**Düzeltilen hata:** `_select_best_per_year`, Esri'nin ISO tarihlerini eski CDX biçimi sanıp
`int("2016-01-")` ile patlıyordu; geniş `except` hatayı yuttuğu için analiz her konumda 0 kare döndürüyordu
(referans taramasında 20/20).
