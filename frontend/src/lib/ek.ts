// Sayıya gelen Türkçe ek: "20 yerin 19'u", "18'inden", "2'sinde".
const ONES = ["ı", "i", "si", "ü", "ü", "i", "sı", "si", "i", "u"]; // sıfır, bir, iki…
const TENS = ["", "u", "si", "u", "ı", "si", "ı", "i", "i", "ı"]; // on, yirmi, otuz…

function possessive(n: number): string {
  if (n % 10 !== 0 || n === 0) return ONES[n % 10];
  if (n % 100 !== 0) return TENS[(n / 10) % 10];
  return n % 1000 !== 0 ? "ü" : "i"; // yüz, bin
}

/** İyelik ekli sayı: 19'u, 2'si, 40'ı; istenirse ayrılma ya da bulunma haliyle. */
export function ofThem(n: number, form: "" | "den" | "de" | "nin" = ""): string {
  const poss = possessive(Math.abs(Math.trunc(n)));
  const vowel = poss.at(-1)!;
  const front = "iü".includes(vowel);
  const tail = { "": "", den: front ? "nden" : "ndan", de: front ? "nde" : "nda", nin: `n${vowel}n` }[form];
  return `${n.toLocaleString("tr-TR")}'${poss}${tail}`;
}
