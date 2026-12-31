import { formatScore } from "./format";
import { lineSample, type Signal } from "./yerler";

/**
 * Her sinyal sıradan konumların dağılımına göre 0–100'e çekilir; 50, taban ölçümünün p99'udur.
 * Örneklem küçük (40 ve 20 yer) olduğu için yüzde değil, yer sayısı yazılır. Puan olasılık değildir.
 */
export const BASELINE_P99_SCORE = 50;
export const isUnusual = (score: number) => score > BASELINE_P99_SCORE;

/** İki tabanın toplamı: 60 yerin 58'i görüntü farkı çizgisinin altında (yerler.test.ts sınar). */
export const LINE_NOTE = "50 çizgisi ölçümden gelir: 60 sıradan yerin 58'i bu çizginin altında kaldı.";

export function describeScore(score: number, providers?: number, signal: Signal = "diff"): string {
  const sample = providers ? lineSample(providers, signal) : null;
  if (!isUnusual(score)) return "Ölçülen sıradan yerlerin aralığında.";
  return sample ? `Çizginin üstünde: ${sample} bu çizginin altında kaldı.` : "Ölçülen sıradan yerlerin çizgisinin üstünde.";
}

/** Puan çizgisinin ekran okuyucu metni. */
export function formatRulerLabel(score: number): string {
  return `Puan ${formatScore(score)}, 100 üzerinden. ${describeScore(score)}`;
}
