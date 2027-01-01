---
version: alpha
name: GhostBuilding Kabartma
description: Uydu karolarının üst üste istiflendiği, istifin puan kadar açıldığı kabartma harita arayüzü.
colors:
  ink: "#0B3440"
  muted: "#45656E"
  surface: "#F5FBFA"
  tint: "#E3F1EF"
  rule: "#C5DCDA"
  ground: "#DCEBE7"
  sea: "#0F6F83"
  deep: "#0A3F4E"
  mark: "#C8320E"
  mark-bright: "#F0532C"
  sand: "#E9B54A"
  error: "#8F2A12"
typography:
  display:
    fontFamily: Red Hat Display
    fontSize: 3.25rem
    lineHeight: 1.04
    fontWeight: 800
    letterSpacing: -0.035em
  title:
    fontFamily: Red Hat Display
    fontSize: 1.75rem
    lineHeight: 1.14
    fontWeight: 800
    letterSpacing: -0.025em
  heading:
    fontFamily: Red Hat Display
    fontSize: 1.125rem
    lineHeight: 1.3
    fontWeight: 700
    letterSpacing: -0.01em
  body:
    fontFamily: Red Hat Text
    fontSize: 1rem
    lineHeight: 1.55
    fontWeight: 400
  small:
    fontFamily: Red Hat Text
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

GhostBuilding aynı karonun farklı uydu kaynaklarındaki halini karşılaştırır. Arayüzün tek nesnesi **istif**tir: bir yerin
gerçek karoları üst üste durur, yaprakların arası puan kadar açılır. Kaynaklar uyuşuyorsa istif kapalı bir blok, ayrışıyorsa
havada duran yapraklardır. Aynı istif haritada, listede, arşivde ve bulgu sahnesinde görünür; logo da odur.

Puan "gizli tesis olasılığı" değildir, ölçülmüş sıradan yerlere göre sıra dışılıktır. İstif ya da puan gösteren her ekran bunu
söyler ya da söyleyen yere bir adım uzaktadır.

## Colors

- Renk zeminden gelir: kabartma harita (kara, deniz, dağ) ve gerçek karolar. Arayüzün kendisi mürekkep, deniz ve açık yüzeydir.
- `mark` yalnız çizgiyi geçen puan için kullanılır, hiçbir zaman tek başına değil: yanında "Sıra dışı" yazısı, sayı ya da açık
  istif bulunur. Hata metni `error` alır ve simge taşır; seçili durum mürekkep ya da deniz rengidir.
- `mark-bright` ve `sand` yalnız şekil dolgusudur, metin rengi olmaz.
- Kategoriler renkle değil, biçimle ve adla ayrılır.

## Typography

- Başlık, puan ve yer adı Red Hat Display; geri kalan her şey Red Hat Text. Üçüncü yazı tipi yok.
- Koordinat, karo numarası ve sayaç `tabular-nums` alır.
- Cümle düzeni. Büyük harfli etiket, bölüm numarası ve uzun tire yok.

## Layout

- Harita ekranı tam sayfadır; denetimler ve tek panel onun üstünde yüzer. Panel aynı yerde listeyi, bulguyu ya da referans
  yerini gösterir. Telefonda panel alttan iki kademeli çekmecedir.
- Bulgu sayfası sahneyle açılır: istif o yerin gerçek haritasının üstünde, haritayla aynı kamerada durur. Telefonda zemin
  hazır kabartmadır; canlı harita yavaş cihazda sahneyi takar. Yerin adı, puanı ve "sıra dışı" bilgisi sahnenin içinde,
  ilk ekrandadır.
- Sahnenin altı kart yığını değildir; kanıt tam genişlikte bantlarla sürer: sıradan yerler arasındaki yeri, gerekçe, arşiv,
  topluluk ve künye.
- Kart yalnız haritanın ya da kabartmanın üstünde yüzen panel, sahne ve form içindir. Bir bölümün içinde kart açılmaz.

## Elevation & Depth

- Derinlik istifin kendisindedir. Gölge, yaprağın ya da yüzen panelin zemine uzaklığını anlatır; düz sayfadaki öğe gölge almaz.
- Harita, sahne ve sayfa zeminleri aynı hazır kabartmayı kullanır (`frontend/public/kabartma`).

## Shapes

- Karo köşesi neredeyse keskindir (`leaf`): kanıt yuvarlatılmaz. Denetimler `md`, yüzen panel `xl`.
- Kanıt karosu yeniden örneklenmez; büyütülünce piksel görünür.

## Components

- **İstif:** Esri altta, IGN üstte; sıra her ekranda aynıdır. Aralık yalnız puana bağlıdır, süs için açılmaz.
- **Sahne:** beş bakış aynı yaprakların hareketidir. İstif, yan yana ve perde arasında yapraklar yatıp yerine kayar.
- **Küme:** haritada kutuları değen istifler en yüksek puanlının altında toplanır ("+4"); basınca açılır, aynı karodakiler
  listelenir.
- **Kıyas şeridi:** bükülü eksen, p90 ve p99 çizgisi; sıradan yerlerin gerçek karoları gizlenmeden durur, çizgiyi geçen adıyla yazılır.
- **Örneklem dili:** "%99" yazılmaz; "ölçülen 20 yerin 19'u" yazılır.
- Hareket yalnız `transform` ve `opacity` ile; 160 ms basma, 240 ms panel, 640 ms sahne. Azaltılmış harekette sahne doğrudan son
  haline geçer.

## Do's and Don'ts

- Sıra dışı olmayan hiçbir şeyi `mark` ile boyama.
- Kapalı ya da eşik altı sinyali gizleme; nedenini yaz.
- Sağlayıcı atfını kaldırma; geniş ekranda adlar tek satırda durur, tamamı basınca açılır. Dar ekranda düğmenin arkasındadır.
- Hesaplanmamış bir sonucu cümle olarak yazma.
