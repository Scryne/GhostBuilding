// Gizemli yerler: derlenmiş içerik. Kaynağı veri/yerler.json, tarayıcıya public/veri/ altından gelir
// (scripts/yerler-uret.mjs). Sunucu kapalıyken de harita ve dosyalar açılır.

export const KINDS = {
  perili: { label: "Perili yerler", one: "Perili yer", color: "#c7a6ff" },
  ufo: { label: "UFO olayları", one: "UFO olayı", color: "#7ef0b0" },
  kayip: { label: "Kayıplar", one: "Kayıp", color: "#ff8f7a" },
  yaratik: { label: "Yaratıklar", one: "Yaratık efsanesi", color: "#5fd3e8" },
  terk: { label: "Terk edilmiş", one: "Terk edilmiş yer", color: "#d9c3a0" },
  "hayalet-ada": { label: "Hayalet adalar", one: "Hayalet ada", color: "#8fb4ff" },
  sekil: { label: "Yer çizimleri", one: "Yer çizimi", color: "#ffd257" },
  tas: { label: "Antik taşlar", one: "Antik taş yapı", color: "#e9a86b" },
  krater: { label: "Göktaşı izleri", one: "Göktaşı izi", color: "#ff9ecb" },
  gizem: { label: "Açıklanamayan", one: "Açıklanamayan", color: "#dfe8a0" },
} as const;
export type Kind = keyof typeof KINDS;
export const KIND_ORDER = Object.keys(KINDS) as Kind[];

/** Kaynaklara göre durum: 0 açıklandı, 1 tartışmalı, 2 hâlâ gizemli. Topluluk oyu bunu değiştirmez. */
export const STATES = ["Açıklandı", "Tartışmalı", "Hâlâ gizemli"] as const;

export interface Place {
  id: string;
  ad: string;
  tur: Kind;
  en: number;
  boy: number;
  ulke?: string;
  /** Milattan önce eksi. */
  yil?: number;
  /** Wikimedia Commons yolu: "a/ab/Dosya.jpg". */
  foto?: string;
  baslik?: string;
  durum?: 0 | 1 | 2;
  /** Dosya açılınca haritanın yaklaşacağı ölçek. */
  yakin: number;
  /** Kesin noktası bilinmeyen olay (açık denizde kayıp, bölge efsanesi). */
  yaklasik?: boolean;
}

export interface PlaceFile {
  anlatilan?: string;
  bilinen?: string;
  kaynak: string;
}

/** Dosyası yazılmamış yerlerde ne gösterildiğini söyleyen cümle; olmayan bir hikâye uydurulmaz. */
export const KIND_NOTE: Record<Kind, string> = {
  perili: "Ziyaretçilerin hayalet hikâyeleriyle andığı bir yer.",
  ufo: "Gökyüzünde açıklanamayan bir cisim bildirilen yer.",
  kayip: "Burada ya da yakınında iz bırakmadan kaybolanlar oldu.",
  yaratik: "Varlığı kanıtlanmamış bir yaratığın anlatıldığı yer.",
  terk: "Bir zamanlar insanların yaşadığı, bugün boş duran bir yerleşim.",
  "hayalet-ada": "Eski haritalarda ya da anlatılarda geçen, bugün bulunmayan bir kara.",
  sekil: "Eski insanların toprağa ya da kayaya işlediği şekiller.",
  tas: "Eski insanların diktiği taşlar. Çoğunun neden yapıldığı yazılı değil.",
  krater: "Göktaşı çarpmasıyla oluştuğu kabul edilen bir yapı.",
  gizem: "Hakkında birden çok açıklama anlatılan bir yer.",
};

const thumb = (foto: string, width: number) => {
  const file = foto.split("/")[2];
  const ext = /\.svg$/i.test(file) ? ".png" : /\.tiff?$/i.test(file) ? ".jpg" : "";
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${foto}/${width}px-${file}${ext}`;
};
/** Commons yalnız belirli genişlikleri hazır tutar (250, 960). */
export const photoUrl = (p: Place, size: "kucuk" | "buyuk") => (p.foto ? thumb(p.foto, size === "kucuk" ? 250 : 960) : null);
/** Küçük kopya üretilemeyen (özgünü daha dar) dosyalar için özgün fotoğraf. */
export const photoFallback = (p: Place) => `https://commons.wikimedia.org/wiki/Special:FilePath/${p.foto?.split("/")[2]}`;
export const photoCredit = (p: Place) => `https://commons.wikimedia.org/wiki/File:${p.foto?.split("/")[2]}`;

export const yearText = (year?: number) => (year === undefined ? "" : year < 0 ? `MÖ ${-year}` : String(year));
export const subtitle = (p: Place) => [KINDS[p.tur].one, p.ulke, yearText(p.yil)].filter(Boolean).join(", ");

const RAD = Math.PI / 180;
export function distanceKm(a: { en: number; boy: number }, b: { en: number; boy: number }): number {
  const x =
    Math.sin(((b.en - a.en) * RAD) / 2) ** 2 +
    Math.cos(a.en * RAD) * Math.cos(b.en * RAD) * Math.sin(((b.boy - a.boy) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
}

export const nearest = (places: readonly Place[], from: { en: number; boy: number }, count: number, except?: string) =>
  places
    .filter((p) => p.id !== except)
    .map((p) => ({ place: p, km: distanceKm(from, p) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, count);

/** Büyük/küçük harf, şapka ve aksan yok sayılır: "hosap", "HOŞAP" ve "hoşap" aynı yeri bulur. */
export const fold = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f’']/g, "");

export function filterPlaces(places: readonly Place[], kinds: ReadonlySet<Kind>, query: string): Place[] {
  const words = fold(query.trim()).split(/\s+/).filter(Boolean);
  return places.filter((p) => {
    if (kinds.size > 0 && !kinds.has(p.tur)) return false;
    if (words.length === 0) return true;
    const text = fold(`${p.ad} ${p.ulke ?? ""} ${KINDS[p.tur].one} ${KINDS[p.tur].label} ${p.baslik ?? ""}`);
    return words.every((w) => text.includes(w));
  });
}
