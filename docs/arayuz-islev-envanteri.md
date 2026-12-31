# Arayüz işlev envanteri (31 Aralık 2026)

Kaynak: `5f7ff5c` üzerindeki `frontend/src`. Bu liste yeni arayüzün kabul ölçütüdür: her satır yeni arayüzde bir yer bulur, hiçbir işlev kaldırılmaz. Görünüm burada anlatılmaz. Yeni arayüzdeki yerleri ve nasıl denendikleri [denetim belgesinde](denetim-2026-12-30.md) (1 Ocak 2027): listedeki işlevlerin hepsi taşındı.

## 1. Rotalar

| Rota | İş | Erişim |
| --- | --- | --- |
| `/` | Harita, arama, tarama, kanıt paneli | Herkes |
| `/explore` | Bulgu listesi, süzme, sıralama, sayfalama | Herkes |
| `/explore/[id]` | Bulgu ayrıntısı ve kanıt | Herkes |
| `/profile/[username]` | Profil; kendi profilinde hesap ayarları | Oturum gerekir |
| `/auth/login` | Giriş | Oturum açıksa yönlendirir |
| `/auth/register` | Kayıt | Oturum açıksa yönlendirir |
| `/auth/verify-email` | E-posta doğrulama | Herkes |
| `/auth/forgot-password` | Sıfırlama bağlantısı isteme | Herkes |
| `/auth/reset-password` | Yeni şifre belirleme | Bağlantıyla |

Bunların dışında: sayfa bulunamadı (`not-found`), genel hata (`error`), kök hata (`global-error`), bulgu hata sınırı (`explore/[id]/error`), `/api/og`, `robots`, `sitemap`.

Yönlendirme (`proxy`): `/profile`, `/verify`, `/settings`, `/dashboard` oturumsuz açılırsa `/auth/login?redirect=…`; oturum varken giriş ve kayıt sayfaları `redirect` adresine döner.

## 2. Ortak kabuk

- "İçeriğe geç" bağlantısı, marka bağlantısı, Harita ve Bulgular gezinmesi, etkin sayfa işareti.
- Hesap alanı: Giriş, kullanıcı adı (profile gider), sunucuya ulaşılamıyorsa "Çevrimdışı".
- Bildirimler: başarı, bilgi ve hata; açıklama satırı taşıyabilir.

## 3. Harita (`/`)

**Eylemler**

| İşlev | Ayrıntı |
| --- | --- |
| Arama | Yalnız gönderince çalışır; yer adı ya da koordinat; en az 2 harf. Sonuç seçilince harita uçar. Escape ve odak kaybı kapatır. Nominatim atfı görünür. |
| Bu noktayı tara | Haritanın ortasındaki karoyu tarar. Yakınlık 12 ve üstünde taranacak karo çizilir. |
| Tarama kartı | Sırada, karşılaştırılıyor, adım adı, ilerleme; gizlenebilir. |
| Yakınlaştır, uzaklaştır, konumum | Konumda üç ayrı hata: izin yok, desteklenmiyor, zaman aşımı. |
| Altlık | Açık, koyu, Esri uydu, MapTiler uydu (yalnız anahtar varsa), IGN ("Yalnız Fransa"). |
| Kategori süzgeci | Dört kategori, sayıları; üretilmeyenler "Kapalı" rozeti ve gerekçesiyle. |
| En düşük puan | 0 ile 100 arası, 5'er adım; 50 çizgisinin açıklaması. |
| Son bulgular | En yeni 20 kayıt; seçince harita uçar ve kanıt açılır. |
| İşaret ve küme | Kümeye tıklayınca yakınlaşır; işarette ipucu; seçilen karonun çerçevesi. |
| Durum çubuğu | İmleç ya da nişan koordinatı, yakınlık, koordinatı kopyala. |
| Kanıt paneli | Özet, tam sayfada aç, kapat. Escape kapatır, odak geldiği yere döner. |
| Mobil çekmece | Süzgeçler ve son bulgular. |

**Sayaçlar:** Bulgu, İnceleme bekliyor (`PENDING` ve `UNDER_REVIEW`), Doğrulandı.

**Durumlar:** harita yükleniyor; sayılar alınamadı; bulgu yok; liste hatası ve yeniden dene; kanıt iskeleti, bulunamadı, hata; arama sürüyor, sonuç yok, arama hatası; atıflar.

**Tarama sonuçları:** bulgu bulundu (kanıt açılır), "Bu noktada bulgu yok", tamamlanamadı, tarama kaydı bulunamadı, bazı kaynaklar okunamadı (kısmi), durum okunamadı, istek sınırı (429), oturum yok (bildirim, 1,6 saniye sonra giriş), oturum süresi doldu (401).

**Yenileme:** liste 30 sn, sayaçlar 60 sn, tarama durumu 2 sn.

**Adres:** `a` (seçili bulgu), `lat`, `lng`, `z`. Geri tuşu seçimi geri alır. `ghostbuilding:flyto` olayı haritayı uçurur.

## 4. Bulgular (`/explore`)

- **Sayaçlar:** Bulgu, Son 30 gün, İnceleme bekliyor, Doğrulandı.
- **Süzgeç:** kategori (çoklu), en düşük puan, durum (çoklu; reddedilenler başlangıçta gizli). Etkin süzgeç sayısı ve sıfırlama.
- **Sıralama:** en yüksek puan, en yeni.
- **Sayfalama:** 20 kayıt; Önceki, sayfa numaraları, atlama işareti, Sonraki.
- **Satır:** karo görselleri, kategori, durum, veri cümlesi, yer, puan, tarih; ayrıntıya gider.
- **Mobil:** çekmece ve "N bulguyu göster" düğmesi.
- **Durumlar:** iskelet; hata ve yeniden dene; üç ayrı boş hal (hiç kategori ya da durum seçilmedi, süzgece uyan yok, hiç bulgu yok).
- **Adres:** `kategori`, `durum`, `puan`, `sira=yeni`, `sayfa`.

## 5. Bulgu ayrıntısı (`/explore/[id]`)

| Bölüm | İşlev ve durumlar |
| --- | --- |
| Başlık | Kategori, durum, "Referans taraması" etiketi, veri cümlesi, yer, koordinat; Tüm bulgular, Haritada göster. |
| Yan yana | İki kaynakta eş nişan. Oklar gezdirir, Shift hızlandırır. |
| Perde | Sürüklenir; oklar, PageUp ve PageDown, Home ve End. |
| Fark | İki karonun piksel farkı. |
| Değiştir | Tıklayınca kaynak değişir; oynatınca 1,1 saniyede bir. |
| Yakınlık | 1×, 2×, 4×. |
| Kaynak seçimi | Sol ve sağ; aynı kaynak seçilirse yer değiştirir. En bulanık, en keskin ve en farklı çift işaretlenir. |
| Kaynak eksikleri | İkiden az kaynak hali; "Karo yüklenemedi". |
| Puan | Değer, 50 çizgisi, olasılık olmadığı açıklaması. |
| Neden işaretlendi | Piksel farkı ve bulanıklık farkı: puan, ham ölçüm, sıradan yerlerin p90 değeri; motorun gerekçeleri. Kapalı sinyaller gerekçesiyle: OSM bina kıyası, tarihsel değişim. |
| Topluluk | Oy yok, dağılım, son 5 yorum, güvenilir doğrulayıcı işareti. Onayla, Reddet, Emin değilim; yorum en çok 2.000 karakter, sayaçlı; önceki oy ve güncelleme; girişsiz çağrı; hata. |
| Yıllar içinde | Hazırlanıyor (5 sn'de bir yoklar), hazır, kare yok, başarısız, hata. Kare seçilince öncekiyle karşılaştırılır; değişim listesi; puana katılmadığı notu. |
| Bağımsız tanık | Microsoft bina izi. Kapalıysa gizli; hazırlanıyor (8 sn), bölge kapsanmıyor, başarısız, hata; hazır: işaret, bina az, olağan. Taban cümlesi. |
| Künye | Derece dakika saniye, tespit tarihi, karo z/x/y, indirilme zamanı ("çekim tarihi değildir"), yöntemler, kayıt numarası, sağlayıcı atıfları. |
| Arama motoru | JSON-LD, OG görseli; yalnız `VERIFIED` kayıtlar dizine girer. |

## 6. Hesap

- **Giriş:** e-posta, şifre, şifreyi göster, beni hatırla, kayıt ve şifre unutma bağlantıları, `redirect`; hatalı bilgi, istek sınırı, sunucu hatası.
- **Kayıt:** alan kuralları, şifre gücü, şifreyi göster, alan bazlı hata; e-postanın gönderilip gönderilmediğine göre ayrı ileti.
- **Şifremi unuttum:** form, gönderildi, e-posta kapalı (503), hata, başka adres dene.
- **Yeni şifre:** `#token=` ile; form, bitti, süresi dolmuş, geçersiz, bağlantısız.
- **E-posta doğrulama:** doğrulanıyor, doğrulandı, zaten doğrulanmış, süresi dolmuş ve yeniden gönder, geçersiz, bağlantısız, hata.
- **Profil:** yükleniyor, ulaşılamadı, oturum kapandı, başkasının profili. Kendi profilinde rol, doğrulanmadı uyarısı, güven puanı, oy ve tarama sayısı, son 20 oy, kullanıcı adı değiştir, şifre değiştir (bütün oturumlar kapanır), çıkış.

## 7. Bildirimler

Konum alınamadı · Kopyalanamadı (koordinat açıklamada) · Tarama başlatılamadı · Tarama tamamlanamadı · Tarama için giriş yapın · Bu noktada bulgu yok · Bulgu kaydedildi · Giriş yapıldı · Kullanıcı adınız değişti · Şifreniz değişti.

## 8. Ortam değişkeniyle açılan kollar

| Değişken | Etkisi |
| --- | --- |
| `NEXT_PUBLIC_MAPLIBRE_TOKEN` | MapTiler altlığı görünür. |
| `NEXT_PUBLIC_SENTRY_DSN` | Hata bildirimi ve hata ekranı metni. |
| `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `API_INTERNAL_URL` | Adresler, OG, site haritası. |
| `NEXT_PUBLIC_APP_VERSION`, `SENTRY_ORG`, `SENTRY_PROJECT`, `ANALYZE` | Sürüm ve derleme. |
| `BUILDING_DETECTOR_WEIGHTS` | "Gizli yapı" ve "Hayalet bina" kategorileri ile OSM kıyası açılır. |
| `ENABLE_ML_FOOTPRINTS` | Başlangıçta açık; kapatılırsa Bağımsız tanık bölümü gizlenir. |
| `SMTP_*` | Kayıt, doğrulama ve sıfırlama iletileri değişir. |
| `RATE_LIMIT_*` | 429 durumlarının sıklığı. |

## 9. Sorular

1, 2 ve 5 yapıldı. 3, 4 ve 6 açık: arayüzsüz uçlar, sayfasız korumalı adresler ve API'nin eşik altı sonucu döndürmemesi.

1. Haritadaki süzgeç ve altlık adreste tutulmuyor; paylaşılan bağlantı aynı görünümü açmıyor. Eklensin mi?
2. Harita en çok 100 kayıt alıyor ve kategoriyi istemcide süzüyor; daha çok kayıt olunca eksik gösterir. Süzme sunucuya geçsin mi?
3. Arayüzü olmayan uçlar var: `/anomalies/export` (JSON, CSV), `/anomalies/tiles/compare`, `/maps/reverse-geocode`, `/maps/region-stats`; istatistikteki `top_10` ve `region_distribution` da gösterilmiyor. Yeni arayüzde yer açılsın mı?
4. `proxy` sayfası olmayan `/verify`, `/settings` ve `/dashboard` adreslerini koruyor: girişten sonra 404'e düşer. Sayfalar planlı mı?
5. "Sıradan yerlerin %99'u" cümlesi üç kaynakta 20 yerlik örnekleme dayanıyor. "Ölçülen 20 yerin 19'u" denebilir mi?
6. Eşik altı taramalar kayıt oluşturmuyor, bu yüzden yalnız referans taramasında görülebiliyor. Yeni arayüz kullanıcının eşik altı sonucunu puanı ve gerekçesiyle göstersin mi?
