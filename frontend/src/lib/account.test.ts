import { expect, it } from "vitest";
import { emailSchema, newPasswordSchema, passwordStrength, usernameSchema } from "./account";

it("kullanıcı adı sınırı sunucuyla aynı: 30 geçer, 31 geçmez", () => {
  expect(usernameSchema.safeParse("a".repeat(30)).success).toBe(true);
  expect(usernameSchema.safeParse("a".repeat(31)).success).toBe(false);
  expect(usernameSchema.safeParse("şule").success).toBe(false);
});
it("şifre kuralları sunucuyla aynı", () => {
  expect(newPasswordSchema.safeParse("Deneme12").success).toBe(true);
  for (const bad of ["Kisa1", "kucukharf1", "Rakamsizz", `A1${"ş".repeat(36)}`]) expect(newPasswordSchema.safeParse(bad).success).toBe(false);
  expect(newPasswordSchema.safeParse(`A1${"ş".repeat(35)}`).success).toBe(true);
});
it("e-postanın başındaki ve sonundaki boşluk atılır", () => {
  expect(emailSchema.parse("  ad@ornek.com ")).toBe("ad@ornek.com");
});
it("şifre gücü 0–4", () => {
  expect(passwordStrength("").score).toBe(0);
  expect(passwordStrength("Uzun-Bir-Sifre-42")).toEqual({ score: 4, label: "Çok güçlü" });
});
