import type { Metadata } from "next";
import VerifyEmail from "./VerifyEmail";

export const metadata: Metadata = {
  title: "E-posta doğrulama",
  description: "Hesabınızın e-posta adresini doğrulayın.",
  // Bağlantıdaki tek kullanımlık token hiçbir yönlendiren başlığına düşmesin.
  referrer: "no-referrer",
};

export default function Page() {
  return <VerifyEmail />;
}
