import type { Metadata } from "next";
import ResetPassword from "./ResetPassword";

export const metadata: Metadata = {
  title: "Yeni şifre",
  description: "Hesabınız için yeni şifre belirleyin.",
  // Bağlantıdaki tek kullanımlık token hiçbir yönlendiren başlığına düşmesin.
  referrer: "no-referrer",
};

export default function Page() {
  return <ResetPassword />;
}
