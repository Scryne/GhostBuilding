# GhostBuilding

**Gizemli, perili ve açıklanamayan yerlerin uydu haritası: 1.514 yer, kaynaklı dosyalar ve aynı yerin yıllar içindeki
görüntüleri. İkinci bölümü, uydu sağlayıcılarının sakladığı yerleri karoları karşılaştırarak arar.**

![Gerçek uydu küresinin üstünde gizemli yerler, solda tür süzgeçleri ve liste](docs/screenshots/gizem-haritasi.webp)

## Gizem haritası

- **1.514 yer, 10 tür:** perili yerler, UFO olayları, kayıplar, yaratık efsaneleri, terk edilmiş yerler, hayalet adalar, yer
  çizimleri, antik taşlar, göktaşı izleri, açıklanamayanlar.
- **571 yerin dosyası Türkçe yazıldı** ve kaynağıyla karşılaştırıldı. Her dosya *anlatılanı* (söylence) *bilinenden* (kaynağın
  dediği) ayırır ve durumunu söyler: açıklandı, tartışmalı, hâlâ gizemli. Kalan yerlerde hikâye uydurulmaz; dosyanın
  yazılmadığı belirtilir ve kaynak verilir.
- **Uydu:** her yere inilir, 2014'ten bugüne yıllar arasında gezilir, arazi yandan izlenir.
- Arama, tür süzgeci, rastgele yer, yakındakiler ve topluluk oyu ("Açıklandı" / "Hâlâ gizemli").
- Yerler ve dosyalar depodadır; sunucu kapalıyken de harita çalışır. Yalnız oylar veritabanındadır.

| | |
|---|---|
| ![Göbekli Tepe dosyası: anlatılan, bilinen ve 2014 uydu görüntüsü](docs/screenshots/gizem-dosyasi.webp) | ![Machu Picchu arazisi yandan](docs/screenshots/gizem-yandan.webp) |
| Dosya ve aynı yerin 2014'teki görüntüsü | "Yandan bak": yükselti verisiyle arazi |

Uygulama hayalet ya da UFO bulmaz; kayda geçmiş anlatıları kaynağıyla gösterir. Yakın tarihli cinayet ve kayıp kişi dosyaları
bilerek eklenmedi.

## Gizlenen yerler

Hassas tesisler uydu görüntülerinde çoğu zaman gizlenir: bir sağlayıcı bölgeyi bulanıklaştırır,
bir başkası mozaikler, üçüncüsü eski bir çekimi gösterir. GhostBuilding bir koordinat için
Esri World Imagery, MapTiler Satellite ve (Fransa'da) IGN ortofoto karolarını aynı zoom'da indirir,
aralarındaki piksel ve keskinlik farkını ölçer, bu farkı **sıradan konumlardan ölçülmüş bir taban
dağılımıyla** kıyaslar. Puan bir "gizli tesis olasılığı" değildir; sinyalin, ölçülen sıradan
konumlara göre ne kadar sıra dışı olduğunu söyler. Her bulgu karoları yan yana, gerekçesi ve eşik değerleriyle
birlikte gösterilir; son kararı topluluk doğrulaması verir.

![Île Longue, Esri World Imagery altlığında: denizaltı üssü bulanık bir yamayla örtülü](docs/screenshots/harita-ile-longue-esri.webp)

Île Longue (Fransa'nın nükleer denizaltı üssü) aynı zoom'da iki kaynakta iki farklı yöntemle
gizleniyor: Esri'de bulanık bir yama, MapTiler'da piksel mozaiği.

![Aynı konum MapTiler Satellite altlığında: ada piksel mozaiğiyle örtülü](docs/screenshots/harita-ile-longue-maptiler.webp)

### Ne yapar

| | |
|---|---|
| **Tarama** | Bir koordinat (ya da ızgara) için tüm uygun kaynaklardan z16 karo indirir. Tarama giriş ister, çünkü her tarama MapTiler kotasından harcar. Celery kuyruğunda çalışır, ilerleme bildirilir. |
| **Görüntü farkı** | Karolar aynı boyuta ölçeklenir; SSIM, mutlak fark ve histogram ayrışmasıyla "en farklı iki kaynak" bulunur. |
| **Sansür (bulanıklık)** | Laplacian varyansı, FFT'de yüksek frekans kaybı ve bölgesel bulanıklık haritasıyla bir kaynağın diğerlerinden belirgin biçimde bulanık olup olmadığı ölçülür. Her kural isabeti gerekçe olarak yazılır ve puan katkısını taşır. |
| **Puanlama** | Ham ölçümler taban dağılımına göre 0–100'e çevrilir: taban p90'a kadar 0, p90→p99 arası 0→50, p99 üstü 50→100. 50 çizgisi ölçülen 60 sıradan konumun 58'inin altında kaldığı değerdir (iki kaynakta 40'ın 39'u, üç kaynakta 20'nin 19'u). |
| **Bulgu** | Eşiği geçen sonuç PostGIS'e yazılır; aynı konum yeniden tarandığında kayıt güncellenir (tarama sayısı artar), kopya üretilmez. |
| **Doğrulama** | Kayıtlı kullanıcılar oy verir. 10+ etkin oy ve %75 onayla bulgu doğrulanır, 5+ oy ve %25 altı onayla reddedilir. İsabetli oy güven puanını artırır; güven puanı 55'i geçen kullanıcının oyu iki kat sayılır. |

Kapalı sinyaller gizlenmez, gerekçesiyle listelenir. Her bulguya puana katılmayan iki kanıt daha eklenir: Esri Wayback
arşivinden aynı karonun yıllar içindeki görüntüleri ve Microsoft'un bağımsız bina izleriyle kıyas. Zaman serisi puana
katılmaz, çünkü ölçüldüğünde ayırt edici çıkmadı ([algorithms.md](docs/algorithms.md) §5). OSM binaları ile uydu görüntüsünü
karşılaştıran "hayalet bina / gizli yapı" analizi, hava görüntüsünde bina tanıyan ağırlıklar
(`BUILDING_DETECTOR_WEIGHTS`) verilmedikçe kapalıdır. Genel amaçlı bir COCO modeli yukarıdan bina
tanımaz; açık olsaydı sonuç uydurma olurdu.

### Nasıl ölçüldü

Eşikler elle seçilmedi, `backend/scripts/calibrate_diff.py` ile ölçüldü:

| Taban | Konum | Piksel farkı p90 / p99 | Sansür skoru p90 / p99 |
|---|---|---|---|
| Esri + MapTiler | 40 sıradan konum, z16 ([veri](docs/calibration-z16.json)) | %81,1 / %83,2 | 20 / 20 |
| Esri + MapTiler + IGN | 20 sıradan Fransız konumu ([veri](docs/calibration-z16-fransa.json)) | %91,9 / %98,9 | 21 / 58,4 |

Üç kaynakta ölçü "en farklı çift" olduğu için dağılım yukarı kayar; bu yüzden kaynak sayısına göre
ayrı taban kullanılır. Kalibrasyondan önceki eşikler (%15 / %30) sıradan 40 konumun 39'unu
ve 37'sini aşıyordu. Sağlayıcılar mozaiklerini yeniledikçe taban kayar; son ölçüm 2026-12-31.

**Referans taraması** (`backend/scripts/seed_data.py`, [rapor](docs/reference-scan.json)): kamuya
açık kaynaklarda adı geçen 20 askeri/nükleer tesis ve 7 sıradan kontrol konumu aynı motordan
geçirildi. 2 tesis işaretlendi, kontrollerin hiçbiri işaretlenmedi:

| Konum | Bulgu | Puan |
|---|---|---|
| Avord hava üssü (BA 702), Fransa | Görüntü farkı (MapTiler ↔ IGN, %99,8) | 89,6 |
| Volkel hava üssü, Hollanda | Görüntü farkı (Esri ↔ MapTiler, %92,1) | 76,5 |

**Île Longue bu ölçümde işaretlenmiyor.** Gözle bakınca gizlendiği açık, motor da en bulanık kaynağı doğru
buluyor (ham sansür skoru 55), ama üç kaynaklı sıradan konumların p99'u 58,4. Önceki rapordaki "3 tesis"
sonucu, üç kaynaklı konumlara yanlışlıkla iki kaynaklı sansür tabanı uygulandığı için çıkıyordu. Yöntem
yirmi tesisten ikisini yakalıyor: tarama tek başına bir dedektör değil, insan incelemesi için eleme aracıdır.

Area 51, Pine Gap, Dimona gibi tesisler de işaretlenmedi: bu kaynaklarda o konumlar gizlenmiyor ya da
fark sıradan konumların içinde kalıyor. Demo verisi yalnız bu taramadan gelir; elle yazılmış skor yoktur.

## Mimari

```
            ┌──────────── Next.js 16 (MapLibre) ─────────────┐
            │ gizem haritası · gizlenen yerler · bulgular    │
            └──────────────────────┬─────────────────────────┘
                                   │ REST /api/v1
┌──────────────────────────────────▼──────────────────────────────────┐
│ FastAPI ── Redis (önbellek, hız sınırı) ── PostgreSQL + PostGIS     │
│    │                                                                │
│    └─► Celery: tarama · zaman şeridi · bina izi · bakım             │
│          karo indir (Esri, MapTiler, IGN) ─► piksel farkı ─┐        │
│                                           ─► bulanıklık ───┼─► taban│
│                                                            │  puanı │
│                                                            ▼        │
│                                            bulgu (upsert) + görsel  │
└─────────────────────────────────────────────────────────────────────┘
```

Backend: FastAPI, SQLAlchemy 2 (async), GeoAlchemy2, Celery, OpenCV, scikit-image, PyJWT.
Frontend: Next.js 16, React 19, MapLibre GL 6, Tailwind. Tasarım dili [DESIGN.md](DESIGN.md)'de.

## Veri kaynakları ve kullanım koşulları

| Kaynak | Kullanım | Koşul |
|---|---|---|
| Esri World Imagery | Analiz karosu + altlık | Esri, Maxar, Earthstar Geographics atfı |
| Esri Wayback | Yıl kaydırıcısı, tarihsel sürümler | Esri atfı |
| MapTiler Satellite | Analiz karosu + altlık | API anahtarı (`MAPTILER_API_KEY`), © MapTiler atfı |
| IGN Géoplateforme ortofoto | Fransa'da üçüncü kaynak + altlık | Licence Ouverte Etalab 2.0, anahtarsız |
| OpenStreetMap, OpenFreeMap | Harita altlığı, yer arama, (açıksa) bina verisi | ODbL, © OpenStreetMap contributors, © OpenMapTiles |
| Wikidata, Vikipedi | Gizemli yerlerin konumu ve dosyaların kaynağı | CC0; Vikipedi CC BY-SA, her dosyada bağlantı |
| Wikimedia Commons | Yer fotoğrafları, Commons'tan gösterilir | Her fotoğrafta lisans ve yazar sayfasına bağlantı |
| AWS Terrain Tiles | "Yandan bak" arazisi; kabartma zemin hazır görüntü olarak depoda | SRTM, GMTED2010, ETOPO1, EU-DEM atfı |

Tüm istekler projeyi tanıtan sabit bir User-Agent ile yapılır. Atıflar her karonun yanında
gösterilir. Ayrıntı: [docs/data-sources.md](docs/data-sources.md).

## Yapay zekâ ile nasıl geliştirildi

İlk sürüm (Nisan 2026) bir proje planı dokümanından yapay zekâ ajanlarıyla iki günde, beş fazda
kuruldu. Eylül 2026'daki denetim, çalışan her parçanın gerçekten neyi ölçtüğünü sordu. Ortaya
çıkanlar:

- Eşikler hiç ölçülmemişti: sıradan konumların %97'si "anomali" sayılıyordu.
- Karolar merkezden kırpılarak hizalanıyordu. Bu yüzden farklı çözünürlükteki kaynaklar
  kıyaslanamıyordu.
- Piksel farkı bir yerde OSM harita çizimini uydu fotoğrafıyla karşılaştırıyordu.
- Görüntüler, sağlayıcıların resmî olmayan uçlarından rastgele User-Agent'la çekiliyordu.
- Demo verisi elle yazılmış güven skorları taşıyordu.
- Testler SQLite üzerinde, kopya modellerle koşuyordu.

Düzeltme de yapay zekâ ile yapıldı, ama ölçüme bağlandı. Kaynaklar resmî uçlara taşındı,
kalibrasyon betiği yazıldı, eşikler taban dağılımından türetildi. Demo verisi gerçek taramayla
üretildi, her davranış değişikliği bir regresyon testiyle sabitlendi. Aralık 2026 denetimi motoru, dağıtımı ve
arayüzü yeniden ele aldı; bulgular ve kapanışları [docs/denetim-2026-12-30.md](docs/denetim-2026-12-30.md)'de. Ocak 2027'de gizem haritası
eklendi: yerler Wikidata'dan toplandı, dosyaları yapay zekâ yazdı, iddialar kaynak makalede tek tek arandı.

## Kurulum

```bash
git clone https://github.com/Scryne/GhostBuilding.git
cd GhostBuilding
cp .env.example .env          # MAPTILER_API_KEY ve NEXT_PUBLIC_MAPLIBRE_TOKEN'ı doldurun
docker compose up -d
docker compose exec backend alembic upgrade head
docker compose exec backend python scripts/seed_data.py      # referans taraması, birkaç dakika
```

Arayüz http://localhost:3000, API belgeleri http://localhost:8000/docs.

**E-posta (isteğe bağlı).** Doğrulama ve şifre sıfırlama bağlantıları SMTP ile gönderilir: `.env`'de
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_SECURITY`
(`starttls` | `ssl` | `none`) ve bağlantıların kökü olan `FRONTEND_URL`. `SMTP_HOST` boşsa uygulama çalışır;
`/api/v1/health` `"email": "disabled"` der, kayıt yanıtı bunu bildirir, şifre sıfırlama 503 döner.

Yerel geliştirme (Docker'sız backend):

```bash
cd backend
python -m venv .venv && .venv/Scripts/activate        # Linux/macOS: source .venv/bin/activate
pip install -r requirements-dev.txt                    # bina dedektörü: requirements-detector.txt
pytest -q && ruff check .
```

```bash
cd frontend
npm ci
npm run dev                    # kök .env'deki NEXT_PUBLIC_* değerlerini okur
npm run lint && npm run typecheck && npm test && npm run build
```

## Durum

- Backend 346 test, ayrıca gerçek PostGIS üzerinde 14 test (yarışlar, mekânsal sorgular, oylar); ön yüz 125 test. CI her push'ta
  bunları, göçleri ve üretim yığınının açılışını koşar.
- Bilinen açık: Pillow 13.0.0'da CVE-2026-137940. Düzeltme sürümü yayımlanana kadar bağımlılık denetimi bilerek kırmızı.
- Lighthouse (mobil, yerel, 2027-01-01): erişilebilirlik, en iyi uygulamalar ve SEO ana ekranda, yer sayfasında ve bulgularda 100;
  gizlenen yerlerde 96, 100, 100. Performans: bulgular 100, gizlenen yerler 92, yer sayfası 68, ana ekran 65 (uydu küresi ve harita motoru).
- Staging dağıtım iş akışı elle tetiklenir; henüz bir sunucu yok.

## Ekranlar

| | |
|---|---|
| ![Avord bulgusu: üç kaynağın üst üste karoları, puan ve sıradan yerlerle kıyas şeridi](docs/screenshots/bulgu-avord.webp) | ![Volkel: Esri ve MapTiler karoları perdeyle karşılaştırılıyor](docs/screenshots/karsilastir-volkel.webp) |
| Bulgu sayfası: üç kaynağın aynı karosu üst üste, yaprakların arası puan kadar; altında sıradan yerlerle kıyas | Perde: aynı karonun solu Esri, sağı MapTiler |
| ![Keşfet](docs/screenshots/kesfet.webp) | |
| Keşfet: süzgeçler adreste yaşar, liste paylaşılabilir | |

---

Araştırma, gazetecilik ve eğitim amaçlıdır. Uydu görüntüsündeki bir fark tek başına bir tesisin
varlığını ya da niteliğini kanıtlamaz; bulgular insan doğrulaması içindir.

Lisans: [MIT](LICENSE).
