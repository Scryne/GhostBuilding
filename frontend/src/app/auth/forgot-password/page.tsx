import type { Metadata } from "next";
import ForgotPasswordForm from "./ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Şifremi unuttum",
  description: "Hesabınız için şifre sıfırlama bağlantısı isteyin.",
};

export default function Page() {
  return <ForgotPasswordForm />;
}
