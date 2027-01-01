# Ön yüz

Next.js 16 (App Router), React 19, MapLibre GL 6, Tailwind. Görünüm kararları kökteki [DESIGN.md](../DESIGN.md)'de.

```bash
npm ci
npm run dev          # kök .env'deki NEXT_PUBLIC_* değerlerini okur
npm run lint && npm run typecheck && npm test && npm run build
```

| Klasör | İçerik |
|---|---|
| `src/app` | Rotalar: gizem haritası (`/`, `/yer/[slug]`), `/gizlenen`, `/explore`, `/explore/[id]`, `/auth/*`, `/profile/[username]`, `/api/og` |
| `src/components/gizem` | Gizem ekranı: küre, liste, dosya, oy, yıl karosu |
| `veri/yerler.json`, `public/veri` | Elle bakılan yer kaynağı ve ondan üretilen hafif dosyalar (`npm run yerler`) |
| `src/components/istif` | İstif, karo ve hazır kabartma zemin |
| `src/components/sahne` | Karo karşılaştırması: istif, yan yana, perde, fark, değiştir; hepsi aynı yaprakların hareketi |
| `src/components/bulgu` | Bulgunun kanıtı: puan, sıradan yerlerle kıyas, gerekçe, zaman şeridi, bina izi, topluluk, künye |
| `src/components/harita` | Harita tuvali, kümeleme, panel, arama, tarama kartı |
| `src/lib` | API istemcisi, oturum deposu, biçimleme ve puan cümleleri, renk tonu ölçümü |
| `src/olcum`, `public/karo` | Kayıtlı ölçümlerden üretilen yerler ve karoları (`scripts/yerler.py`) |
| `public/kabartma` | Hazır kabartma (`scripts/kabartma.py`) |

Gizlenen yerler haritasının durumu adreste yaşar: `/gizlenen?a=<bulgu>&r=<referans yeri>&lat=&lng=&z=&altlik=&kategori=&puan=`; keşfet süzgeçleri `?kategori=&durum=&puan=&sira=&sayfa=`.
