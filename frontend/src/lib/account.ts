// Hesap kuralları: sunucudaki AuthService.validate_password ve RegisterRequest ile aynı.
import { z } from "@/lib/zod";

export const PASSWORD_HINT = "En az 8 karakter, 1 büyük harf ve 1 rakam.";
export const USERNAME_HINT = "3–30 karakter; İngilizce harf, rakam ve alt çizgi.";

/** bcrypt 72 bayttan sonrasını görmez; Türkçe harf iki bayttır. */
const PASSWORD_MAX_BYTES = 72;

export const emailSchema = z
  .string()
  .trim()
  .min(1, "E-posta adresinizi yazın.")
  .email("E-posta adresi eksik görünüyor. Örnek: ad@alanadi.com");

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Kullanıcı adı en az 3 karakter olmalı.")
  .max(30, "Kullanıcı adı en fazla 30 karakter olabilir.")
  .regex(/^[a-zA-Z0-9_]+$/, "Yalnız İngilizce harf, rakam ve alt çizgi kullanın.");

export const newPasswordSchema = z
  .string()
  .min(8, "Şifre en az 8 karakter olmalı.")
  .regex(/[A-Z]/, "Şifreye en az bir büyük harf (A–Z) ekleyin.")
  .regex(/\d/, "Şifreye en az bir rakam ekleyin.")
  .refine((v) => new TextEncoder().encode(v).length <= PASSWORD_MAX_BYTES, "Şifre çok uzun: en fazla 72 karakter (ş, ğ gibi harfler iki sayılır).");

export const PASSWORD_MISMATCH = "Şifreler aynı değil.";

const STRENGTH = ["Çok zayıf", "Zayıf", "Orta", "Güçlü", "Çok güçlü"] as const;

export function passwordStrength(password: string): { score: number; label: (typeof STRENGTH)[number] } {
  const score = Math.min(
    4,
    [
      password.length >= 8,
      password.length >= 12,
      /[a-z]/.test(password) && /[A-Z]/.test(password),
      /\d/.test(password),
      /[^a-zA-Z0-9]/.test(password),
    ].filter(Boolean).length
  );
  return { score, label: STRENGTH[score] };
}
