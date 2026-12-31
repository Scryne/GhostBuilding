---
version: alpha
name: GhostBuilding
description: Aynı yerin farklı uydu kaynaklarındaki karolarını ışıklı bir masada yan yana inceleten, açık zeminli kanıt arayüzü.
colors:
  primary: "#12171A"
  on-primary: "#FFFFFF"
  background: "#E9ECEE"
  surface: "#F6F7F8"
  raised: "#FFFFFF"
  ink: "#12171A"
  muted: "#4F5A62"
  rule: "#C6CDD2"
  rule-strong: "#6E7A83"
  mark: "#B0105F"
  mark-light: "#FF5CAB"
  error: "#9A2A12"
  error-soft: "#F7E6E1"
  censored: "#8A5200"
  discrepancy: "#1D5CB8"
  ghost: "#0B7063"
  concealed: "#6640B0"
typography:
  display:
    fontFamily: Archivo
    fontSize: 2.75rem
    fontWeight: 640
    lineHeight: 1.06
    letterSpacing: -0.022em
  title:
    fontFamily: Archivo
    fontSize: 1.375rem
    fontWeight: 620
    lineHeight: 1.2
  body:
    fontFamily: Archivo
    fontSize: 0.9375rem
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: Archivo
    fontSize: 0.8125rem
    fontWeight: 560
    lineHeight: 1.35
  data:
    fontFamily: IBM Plex Mono
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.45
rounded:
  none: 0px
  sm: 2px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
  2xl: 72px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: 44px
    padding: 0 18px
  button-secondary:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: 44px
    padding: 0 18px
  page:
    backgroundColor: "{colors.background}"
    textColor: "{colors.ink}"
  sheet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
  note-error:
    backgroundColor: "{colors.error-soft}"
    textColor: "{colors.error}"
  annotation:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.mark}"
  annotation-on-image:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.mark-light}"
  divider:
    backgroundColor: "{colors.rule}"
    height: 1px
  field-border:
    backgroundColor: "{colors.rule-strong}"
    height: 1px
  category-censored:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.censored}"
  category-discrepancy:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.discrepancy}"
  category-ghost:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ghost}"
  category-concealed:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.concealed}"
---

## Overview

GhostBuilding tek bir soruyu yanıtlar: aynı yer, farklı uydu kaynaklarında neden farklı görünüyor?
Arayüz bir **ışıklı masadır**. Hava fotoğrafı yorumcusu iki kareyi masaya yan yana koyar, büyüteçle
aynı noktaya bakar, farkın üstünü işaretler. Ekranın merkezinde her zaman karolar durur; harita
oraya götürür, sayılar ona eşlik eder.

Neden açık zemin: karolar koyu ve doygun; nötr gri zemin rengi en doğru gösteren zemindir. Koyu
panel, koyu ormanı ve koyu suyu zemine karıştırıyordu. Kategorideki araçlar (Copernicus Browser,
Esri Wayback, Google Timelapse) görüntüyü panellerin altına koyar; burada görüntü üsttedir.

**İmza.** Üst üste binmeyen iki kare: aynı karonun iki kaynağı arasındaki kayma. Logo, yüklenme
göstergesi ve "görüntü farkı" işareti bu biçimden gelir.

## Colors

- Renk yalnız görüntüde ve anlamda vardır. Kabuk nötr gri, mürekkep ve ince çizgidir.
- `mark` (macenta) **işarettir**: havacılık ve deniz haritalarında haritanın üstüne basılan ek
  bilginin rengi. Bulgunun haritadaki seçimi, puanın 50 çizgisini aşan bölümü, karo üstündeki
  nişan ve değişim işareti. Düğme, bağlantı ya da süs için kullanılmaz. Görüntü üstünde
  `mark-light` kullanılır.
- Etkileşim mürekkeptir: birincil düğme koyu dolgu, bağlantı altı çizili metin.
- Kategori rengi her zaman kendi simgesiyle birlikte gelir; tek başına renk ayırt ettirmez.
- `error` yalnız hatadır. Oyların, puanın ya da durumun "iyi/kötü" rengi yoktur: puan olasılık
  değildir, sıradan yerlere göre sıra dışılıktır.

## Typography

- Archivo tek ailedir; başlıkta genişliği daralır (`wdth` 88), sayıda genişler (`wdth` 112).
- Koordinat, tarih, kayıt no ve ölçüm IBM Plex Mono ile yazılır: karşılaştırılan değerler alt
  alta hizalanır. Etiketler büyük harfe çevrilmez.
- Başlık veriden kurulan bir cümledir: "Esri burayı MapTiler'dan daha bulanık gösteriyor."
- Sayılar Türkçe biçimlidir (89,6). Puan her zaman "/ 100" ve 50 çizgisiyle birlikte gösterilir.

## Layout

- Harita ekranı bir çalışma alanıdır: üstte çubuk, solda bulgu dizini, ortada harita, bulgu
  seçilince sağda masa. Paneller haritanın üstünde yüzmez; harita kalan alanı kaplar.
- Bulgu sayfası: üstte cümle ve puan, altında tam genişlikte masa, sonra gerekçe ile topluluk,
  en altta zaman şeridi ve künye.
- Bulgular listesi kontak baskıdır: her satırda aynı yerin bütün karoları yan yana.
- 1024 pikselin altında sol dizin çekmeceye, sağ masa tam ekrana dönüşür.

## Elevation & Depth

Gölge ve cam yoktur. Katman, zemin tonu ve 1 piksellik çizgiyle ayrılır. Yalnız ekranı örten
çekmece arkasını karartır.

## Shapes

Karolar karedir, köşeleri keskindir; arayüz de öyle. Köşe yuvarlama en fazla 2 pikseldir.

## Components

- **Masa.** Dört bakış: yan yana, perde, fark, değiştir. Büyüteç bütün karolarda aynı noktaya
  bakar. Karolar yeniden yumuşatılmaz (`image-rendering: pixelated`): bulanıklığın kendisi kanıttır.
- **Puan cetveli.** 0–100; 0–50 arası taranmış alan "sıradan yerlerin %99'u"dur, 50'yi aşan bölüm
  macentadır.
- **Kapalı sinyal.** Ölçülmeyen ya da puana katılmayan sinyal gizlenmez, nedeni yazılır.
- **Durumlar.** Boş, yükleniyor, hata ve "hazırlanıyor" ayrı ayrı tasarlanır; hata ne olduğunu ve
  sıradaki adımı söyler.
- **Hareket.** Yalnız durum değişiminde, 200 ms altında. `prefers-reduced-motion` hepsini kapatır.

## Do's and Don'ts

- Kaynak atıfları görüntünün yanında durur, gizlenmez.
- API'den gelmeyen sayı yazılmaz. Bilinmeyen değer "—" olur.
- Harita dışı sayfada harita süsü, sahte karo ya da temsili görüntü kullanılmaz.
- Dokunma hedefi en az 44 pikseldir (yoğun masaüstü listesinde 32).
