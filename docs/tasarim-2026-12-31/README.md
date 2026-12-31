# Kapı A: üç tasarım yönü (31 Aralık 2026)

Durum: **1, Kabartma seçildi** ve `DESIGN.md`'ye işlendi. Kalabalık'tan sıradan yerlerle kıyas şeridi alındı. Bu klasörde yalnız kendi prototiplerimizin kareleri var; komşu ürünlerin ekran görüntüleri depoya konmadı. Karolar, puanlar ve arşiv kareleri gerçektir (`docs/reference-scan.json`). İşlevlerin tam listesi: [`docs/arayuz-islev-envanteri.md`](../arayuz-islev-envanteri.md).

Karo atıfları: Esri, Maxar, Earthstar Geographics, and the GIS User Community · © MapTiler © OpenStreetMap contributors · © IGN – Géoplateforme (Licence Ouverte Etalab 2.0). Harita: OpenFreeMap © OpenMapTiles, OpenStreetMap; yükseklik: Mapzen, SRTM, ETOPO1.

## 1. Kabartma

Harita öncelikli, aydınlık ve oyunlu. Her yer, karolarından oluşan bir istif; yaprakların arası puan kadar açık.

![Kabartma, ana ekran](kabartma-ana-1440.jpg)
![Kabartma, bulgu ayrıntısı](kabartma-ayrinti-1440.jpg)

Telefon: [ana ekran](kabartma-ana-390.jpg), [ayrıntı](kabartma-ayrinti-390.jpg)

- **Güçlü yanı:** Ürünün işini tek bakışta gösterir: katmanlar uyuşuyor ya da ayrışıyor. Rakiplerin hiçbirinde yok. Harita, liste, arşiv ve ayrıntı aynı nesneyi kullanır.
- **Zayıf yanı:** Eğik yaprakta ince ayrıntı okunmaz; asıl inceleme için Yan yana ya da Perde gerekir. Yakın yerlerde istifler üst üste biner, kümeleme tasarlanmalı.
- **Yanlış anlatabileceği:** Açıklık, kaynaklar arasındaki görsel uzaklık sanılabilir; oysa puanı gösterir. Avord bulanık Esri yüzünden değil, IGN ile MapTiler arasındaki ton farkı yüzünden açıktır.
- **Telefonda:** Üstte harita, altta çekilebilir liste. Ayrıntıda istif döner, üç mercek aynı noktayı gösterir.

## 2. Mercek

Görüntü öncelikli, sinemasal ve sakin. Ekranın tamamı bir kaynak; sürüklenen mercek aynı yerde ötekini gösterir.

![Mercek, ana ekran](mercek-ana-1440.jpg)
![Mercek, bulgu ayrıntısı](mercek-ayrinti-1440.jpg)

Telefon: [ana ekran](mercek-ana-390.jpg), [ayrıntı](mercek-ayrinti-390.jpg)

- **Güçlü yanı:** Kanıt en büyük ve en dürüst halinde. Okuma sütunu kaydıkça soldaki görüntü bölüme göre değişir. En etkileyici ilk açılış.
- **Zayıf yanı:** Bir seferde tek yer görünür; karşılaştırma ve tarama zayıf, harita ikinci planda. Koyu ton, reddedilen koyu zemine en yakın olan.
- **Yanlış anlatabileceği:** Mercek "saklananı ortaya çıkarma" hissi verir; bulanık karo kasıt gibi okunabilir. Halkadaki puan, mercekteki çifte ait olmayabilir (Avord), altında yazıyor.
- **Telefonda:** En iyi çalışan telefon hali: mercek parmakla gezer, şerit kayar. Ayrıntıda üst yarı görüntü, alt yarı metin.

## 3. Kalabalık

Dağılım öncelikli, canlı ve açıklayıcı. 60 sıradan yer ile taranan 27 yer aynı eksende, her biri kendi karosuyla.

![Kalabalık, ana ekran](kalabalik-ana-1440.jpg)
![Kalabalık, bulgu ayrıntısı](kalabalik-ayrinti-1440.jpg)

Telefon: [ana ekran](kalabalik-ana-390.jpg), [ayrıntı](kalabalik-ayrinti-390.jpg)

- **Güçlü yanı:** Puanın anlamını en doğru anlatan yön: çizgiyi iki sıradan yerin de geçtiği saklanmaz. Ayrıntıda sıradan bir yerle yan yana kıyas var.
- **Zayıf yanı:** Coğrafya geri planda; görüntü küçük. Kullanıcının taradığı yeni yerler çoğaldıkça küme yoğunlaşır, toplulaştırma gerekir.
- **Yanlış anlatabileceği:** Sarı alan "tehlike" gibi okunabilir. Eksen bükülü: iki yer arasındaki uzaklık ham farkla orantılı değildir, metinde yazıyor.
- **Telefonda:** Eksen dikeye döner, aşağı indikçe sıra dışılaşır. Uzun kaydırma ister, adlar yalnız işaretlenenlerde görünür.

## Öneri

Kabartma. Ürünün ne yaptığını açıklama istemeden gösteriyor ve incelenen komşu ürünlerin hiçbirinde yok. Kalabalık yönünden tek ayrıntı taşınmalı: ayrıntı sayfasında sıradan bir yerle yan yana kıyas.

## Karar defteri

| Örnek | Alınan | Alınmayan |
| --- | --- | --- |
| Esri World Imagery Wayback | iki dönemi perdeyle açma ve yerel değişim olan tarihleri listeleme. | iki yanda aynı listenin tekrarı ve kuru koyu kabuk. |
| IGN Remonter le temps | tek tutamaklı geniş perde. | iki ayrı üst zaman şeridi; telefonda sığmıyor. |
| NASA Worldview | kıyas biçimini adıyla seçme (perde, saydamlık, mercek). | katman yığınıyla dolu yan panel. |
| Zoom Earth | görüntünün ekranı doldurması, denetimlerin kenara çekilmesi. | siyah cam menüler. |
| Google Earth Timelapse | yerleri küçük görüntüleriyle gezdirme. | haritayı üçte ikiye sıkıştıran beyaz sütun. |
| Copernicus Browser | girişsiz de kullanılabilme. | ilk açılışta 22 adımlık tanıtım penceresi. |
| Silvae | hava görüntüsünün panonun zemini olması ve tek vurgu rengi (Mercek). | lime vurgu, üst üste cam paneller. |
| Voyage | durumu cümleyle söyleyen başlık ve döndürülebilen ana nesne (Kabartma). | bölmeli sayaçlar, nane yeşili geçiş. |
| Raxon | tek güçlü renk alanıyla kontrast ve büyük sayı (Kalabalık). | turuncu palet, kart ızgarası. |

## Seçimden önce bilinmesi gerekenler

1. **İşaretlenen iki yerde fark neredeyse yalnız renk tonu.** Kanal ortalaması ve yayılımı eşitlenince Avord %99,8'den %7,0'a, Volkel %92,1'den %5,6'ya iniyor. Bulanık görünen Île Longue, Valduc, Istres ve Luxeuil ise çizginin altında kalıyor. Yöntem ve bütün yerler: [denetim belgesi](../denetim-2026-12-30.md#ton-farkı-ölçümü-2026-12-31). Algoritma değiştirilmedi.
2. **"Sıradan yerlerin %99'u" ifadesi örneklemden büyük.** Üç kaynaklı taban 20 yer; %98,94 çizgisi ara değerdir ve bir sıradan yer (%99,67) onu geçiyor. İki kaynaklı tabanda da 40 yerin biri geçiyor. Prototipler bu yüzden "20 yerin 19 tanesi" diyor.
3. Kabartma'daki gölgeli yükselti yeni bir dış kaynak (AWS Terrain Tiles) ister; CSP ve veri kaynakları belgesi değişir.
