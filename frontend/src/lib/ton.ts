// Kanıt karolarında renk tonunun payı. Motorun piksel farkı (backend: PixelDiffAnalyzer.compute_diff)
// burada aynen kurulur; sonuç kayıttaki değeri vermiyorsa hiçbir şey söylenmez.
export interface Pixels {
  data: Uint8ClampedArray | Uint8Array | number[];
  width: number;
  height: number;
}

const THRESHOLD = 30;
const KERNEL = [1, 4, 6, 4, 1];

/** Değişen piksel yüzdesi: mutlak fark, gri, 5x5 Gauss, eşik. Karolar RGBA. */
export function diffPercent(a: Pixels, b: Pixels): number {
  const { width: w, height: h } = a;
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4;
    const d = (c: number) => Math.abs(Math.round(a.data[p + c]) - Math.round(b.data[p + c]));
    gray[i] = (d(0) * 9798 + d(1) * 19235 + d(2) * 3735 + 16384) >> 15;
  }
  const edge = (i: number, n: number) => (i < 0 ? -i : i >= n ? 2 * n - 2 - i : i);
  const rows = new Float64Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -2; k <= 2; k++) sum += KERNEL[k + 2] * gray[y * w + edge(x + k, w)];
      rows[y * w + x] = sum;
    }
  let changed = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -2; k <= 2; k++) sum += KERNEL[k + 2] * rows[edge(y + k, h) * w + x];
      if (Math.floor(sum / 256 + 0.5) > THRESHOLD) changed++;
    }
  return (changed / (w * h)) * 100;
}

function stats(img: Pixels, c: number): [number, number] {
  const n = img.width * img.height;
  let sum = 0;
  let square = 0;
  for (let i = c; i < n * 4; i += 4) {
    sum += img.data[i];
    square += img.data[i] ** 2;
  }
  const mean = sum / n;
  return [mean, Math.sqrt(Math.max(0, square / n - mean * mean))];
}

/** `img`, kanal ortalaması ve yayılımı `target` ile aynı olacak biçimde. */
export function matchTone(img: Pixels, target: Pixels): Pixels {
  const data = Uint8ClampedArray.from(img.data);
  for (let c = 0; c < 3; c++) {
    const [m0, s0] = stats(img, c);
    const [m1, s1] = stats(target, c);
    const gain = s1 / Math.max(s0, 1e-6);
    for (let i = c; i < data.length; i += 4) data[i] = (img.data[i] - m0) * gain + m1;
  }
  // ImageData'nın en ve boyu kendi alanı değildir; yayma (...) onları düşürür.
  return { data, width: img.width, height: img.height };
}

export interface ToneShare {
  raw: number;
  equalized: number;
}

/** Tonu eşitlenmiş fark (iki yönün ortalaması); hesap kayıtla bir puandan fazla ayrışırsa null. */
export function toneShare(a: Pixels, b: Pixels, recorded: number): ToneShare | null {
  if (a.width !== b.width || a.height !== b.height) return null;
  const raw = diffPercent(a, b);
  if (Math.abs(raw - recorded) > 1) return null;
  return { raw, equalized: (diffPercent(matchTone(a, b), b) + diffPercent(a, matchTone(b, a))) / 2 };
}

/**
 * Ekrandaki cümle. Hesap yalnız puanı belirleyen çiftindir; kaynak ikiden çoksa bu açıkça yazılır,
 * çünkü öteki çiftlerin eşitlenmiş farkı başkadır.
 */
export function toneSentence(t: ToneShare, a: string, b: string, providers: number, percent: (v: number) => string): string {
  const pair = providers > 2 ? `Puanı belirleyen çift ${a} ile ${b}` : `${a} ile ${b}`;
  const drop = t.equalized < 0.05 ? "farktan geriye bir şey kalmıyor" : `${percent(t.equalized)} fark kalıyor`;
  const meaning = mostlyTone(t)
    ? "Yani iki kaynak büyük ölçüde aynı şeyi, başka renkte gösteriyor. Puan bu ayrımı yapmaz."
    : "Renk dışında da görünür bir ayrılık var; ne olduğunu karolardan siz okuyun.";
  return `${pair}: piksellerin ${percent(t.raw)} kadarı farklı, bu iki karonun renk tonu eşitlenince ${drop}. ${meaning}`;
}

/** Farkın yarısından çoğu tonla açıklanıyorsa "esasen renk tonu" denir. */
export const mostlyTone = (t: ToneShare) => t.equalized <= t.raw / 2;
