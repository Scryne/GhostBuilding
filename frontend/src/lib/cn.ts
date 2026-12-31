/** CSS sınıflarını birleştirir, boş değerleri atar. */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
