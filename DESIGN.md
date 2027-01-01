---
version: alpha
name: GhostBuilding Gece Küresi
description: Gerçek uydu küresinin üstünde gizemli yerler; koyu, sessiz bir çerçeve, rengi yalnız yerlerin kendisi taşır.
colors:
  ink: "#F1F3EE"
  muted: "#AAB4B3"
  surface: "#12171A"
  tint: "#1C2327"
  rule: "#2A3338"
  ground: "#0C1012"
  night: "#06090B"
  sea: "#FFB547"
  deep: "#D5DAD3"
  mark: "#FF8F7A"
  mark-bright: "#F0532C"
  sand: "#FFD257"
  error: "#FF9A85"
typography:
  display:
    fontFamily: Rethink Sans
    fontSize: 3.25rem
    lineHeight: 1.04
    fontWeight: 800
    letterSpacing: -0.035em
  title:
    fontFamily: Rethink Sans
    fontSize: 1.75rem
    lineHeight: 1.14
    fontWeight: 800
    letterSpacing: -0.025em
  heading:
    fontFamily: Rethink Sans
    fontSize: 1.125rem
    lineHeight: 1.3
    fontWeight: 700
    letterSpacing: -0.01em
  body:
    fontFamily: Rethink Sans
    fontSize: 1rem
    lineHeight: 1.55
    fontWeight: 400
  small:
    fontFamily: Rethink Sans
    fontSize: 0.875rem
    lineHeight: 1.45
    fontWeight: 400
rounded:
  leaf: 4px
  sm: 10px
  md: 14px
  lg: 18px
  xl: 26px
spacing:
  gutter: 20px
  section: 88px
---

## Overview

GhostBuilding gizemli, perili ve açıklanamayan yerlerin haritasıdır. Açılış ekranı dünyanın kendisidir: gerçek uydu görüntüsü,
üstünde fotoğraflı yerler. Bir yere basınca harita oraya iner ve dosyası açılır. Ürpertiyi arayüz değil yerler verir; süs efekti,
ani ses ve korku yazı tipi yoktur.

Her dosya iki şeyi ayırır: **Anlatılan** (söylence, iddia) ve **Bilinen** (kaynağın söylediği). Durum etiketi kaynaklara dayanır;
topluluk oyu onu değiştirmez. Hiçbir ekran bir iddiayı kanıtlanmış gibi göstermez.

İkinci bölüm, "Gizlenen yerler", uydu kaynaklarının aynı yeri farklı gösterdiği noktalardır. Onun nesnesi **istif**tir: bir yerin
gerçek karoları üst üste durur, yaprakların arası puan kadar açılır. Logo da odur. Puan "gizli tesis olasılığı" değildir, ölçülmüş
sıradan yerlere göre sıra dışılıktır; istif ya da puan gösteren her ekran bunu söyler ya da söyleyen yere bir adım uzaktadır.

## Colors

- Renk uydu görüntüsünden, yer fotoğraflarından ve on türün işaretinden gelir. Arayüz neredeyse renksiz koyu yüzeydir.
- `sea` (kehribar) seçili yer, kendi oyun, etkin gezinme ve odak içindir. Ana düğme `ink` zeminlidir.
- Tür renkleri `frontend/src/lib/gizem.ts` içindedir ve yalnız nokta, fotoğraf halkası ve simgede kullanılır. Tür hiçbir yerde tek
  başına renkle anlatılmaz: simgesi ya da adı yanındadır.
- `mark` yalnız çizgiyi geçen uydu puanı içindir ve yanında "Sıra dışı" yazısı, sayı ya da açık istif bulunur. Hata metni `error`
  alır ve simge taşır.
- `mark-bright` ve `sand` yalnız şekil dolgusudur, metin rengi olmaz.

## Typography

- Tek aile: Rethink Sans. Hiyerarşi ağırlık ve boyutla kurulur.
- Koordinat, yıl, karo numarası ve sayaç `tabular-nums` alır.
- Cümle düzeni, "siz" dili. Büyük harfli etiket, bölüm numarası ve uzun tire yok.

## Layout

- Gizem ekranı: geniş ekranda solda 420 px panel (liste ya da dosya), sağda harita. Telefonda harita üstte, panel altta %56.
  Dosya açılıp kapanırken harita yeniden kurulmaz.
- Diğer ekranlarda üst sıra zeminin üstünde yüzer; telefonda gezinme ikinci satıra iner, hesap düğmesi hep görünür.
- Gizlenen yerler haritası tam sayfadır; tek panel listeyi, bulguyu ya da referans yerini gösterir. Telefonda iki kademeli çekmecedir.
- Bulgu sayfası sahneyle açılır: istif o yerin gerçek haritasının üstünde, aynı kamerada durur. Altı kart yığını değildir; kanıt tam
  genişlikte bantlarla sürer.
- Kart yalnız haritanın ya da kabartmanın üstünde yüzen panel, sahne ve form içindir. Bir bölümün içinde kart açılmaz.

## Elevation & Depth

- Derinlik dünyada ve istiftedir. Gölge, yüzen panelin ya da yaprağın zemine uzaklığını anlatır; düz sayfadaki öğe gölge almaz.
- Hesap, hata ve bulgu sayfaları hazır kabartmayı karartılmış olarak kullanır (`frontend/public/kabartma`).

## Shapes

- Yer işareti daire fotoğraf, adsız yer noktadır. Karo köşesi neredeyse keskindir (`leaf`): kanıt yuvarlatılmaz.
- Denetimler `sm` ve `md`, yüzen panel `xl`. Kanıt karosu yeniden örneklenmez; büyütülünce piksel görünür.

## Components

- **Yer işareti:** en bilinen, birbirine çakışmayan yerler fotoğrafla; kalanı tür renginde nokta. Adlar birbirinin üstüne binmez.
- **Yıl kaydırıcısı:** 2014'ten bugüne aynı yer. O yılın karosu yoksa bir üst ölçek büyütülür; eski yıl seçiliyken bugünün görüntüsü
  gösterilmez, yüklenirken bunu söyler.
- **Yandan bak:** kabartma kamera durunca açılır, zoom 8'in altında kapanır.
- **İstif, sahne, küme, kıyas şeridi:** Esri altta, IGN üstte; aralık yalnız puana bağlıdır. Beş bakış aynı yaprakların hareketidir.
- **Örneklem dili:** "%99" yazılmaz; "ölçülen 20 yerin 19'u" yazılır.
- Hareket yalnız `transform` ve `opacity` ile; 160 ms basma, 240 ms panel, 640 ms sahne. Azaltılmış harekette uçuş ve sahne
  doğrudan son haline geçer.

## Do's and Don'ts

- Dosyası yazılmamış yere hikâye uydurma; yazılmadığını söyle ve kaynağı ver.
- Yakın tarihli cinayet ve kayıp kişi dosyası ekleme.
- Sıra dışı olmayan hiçbir şeyi `mark` ile boyama. Kapalı ya da eşik altı sinyali gizleme; nedenini yaz.
- Sağlayıcı atfını kaldırma; telefonda düğmenin arkasındadır.
- Hesaplanmamış bir sonucu cümle olarak yazma.
