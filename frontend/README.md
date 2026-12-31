# Ön yüz

Next.js 16 (App Router), React 19, MapLibre GL 6, Tailwind. Görünüm kararları kökteki [DESIGN.md](../DESIGN.md)'de.

```bash
npm ci
npm run dev          # kök .env'deki NEXT_PUBLIC_* değerlerini okur
npm run lint && npm run typecheck && npm test && npm run build
```

| Klasör | İçerik |
|---|---|
| `src/app` | Rotalar: harita, `/explore`, `/explore/[id]`, `/auth/*`, `/profile/[username]`, `/api/og` |
| `src/components/masa` | Karo karşılaştırması: yan yana, perde, fark, değiştir |
| `src/components/bulgu` | Kanıt sütunu: puan, gerekçe, zaman şeridi, bina izi, topluluk, künye |
| `src/components/harita` | Harita tuvali, dizin, arama, tarama kartı |
| `src/lib` | API istemcisi, oturum deposu, biçimleme ve puan cümleleri |

Harita durumu adreste yaşar: `/?a=<bulgu>&lat=&lng=&z=`; keşfet süzgeçleri `?kategori=&durum=&puan=&sira=&sayfa=`.
