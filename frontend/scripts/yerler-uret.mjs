// veri/yerler.json (elle bakılan kaynak) → tarayıcının okuduğu iki hafif dosya ve arka ucun yer listesi.
// Çalıştırma: npm run yerler. Çıktının kaynakla eşleştiğini src/lib/gizem.test.ts denetler.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const at = (path) => new URL(path, import.meta.url);

/** Dizin: listeyi ve haritayı çizmeye yeten alanlar. Uzun metin dosya ilk açıldığında gelir. */
export function split(places) {
  const index = places.map(({ id, ad, tur, en, boy, ulke, yil, foto, baslik, durum, yakin, yaklasik }) => ({
    id, ad, tur, en, boy, ulke, yil, foto, baslik, durum, yakin, yaklasik,
  }));
  const files = Object.fromEntries(places.map(({ id, anlatilan, bilinen, kaynak }) => [id, { anlatilan, bilinen, kaynak }]));
  return { index, files, ids: places.map((p) => p.id).sort() };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { index, files, ids } = split(JSON.parse(readFileSync(at("../veri/yerler.json"), "utf-8")));
  mkdirSync(at("../public/veri/"), { recursive: true });
  writeFileSync(at("../public/veri/dizin.json"), JSON.stringify(index));
  writeFileSync(at("../public/veri/dosyalar.json"), JSON.stringify(files));
  writeFileSync(at("../../backend/app/place_ids.json"), `${JSON.stringify(ids, null, 0).replaceAll(",", ",\n")}\n`);
  console.log(`${index.length} yer yazıldı`);
}
