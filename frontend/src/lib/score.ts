import { formatScore } from "./format";

/**
 * Her sinyal sıradan konumların dağılımına göre 0–100'e çekilir; 50 = sıradan konumların p99'u.
 * Puan olasılık değildir ve "iyi/kötü" rengi taşımaz.
 */
export const BASELINE_P99_SCORE = 50;

export function describeScore(score: number): string {
  if (score <= BASELINE_P99_SCORE) return "Sıradan yerlerin aralığında.";
  if (score < 75) return "Sıradan yerlerin %99'undan daha sıra dışı.";
  return "Sıradan yerlerin %99'unun belirgin biçimde üstünde.";
}

/** Cetvelin ekran okuyucu metni. */
export function formatRulerLabel(score: number): string {
  return `Puan ${formatScore(score)}, 100 üzerinden. ${describeScore(score)}`;
}
