import type { Metadata } from "next";
import RegisterForm from "./RegisterForm";

export const metadata: Metadata = {
  title: "Kayıt",
  description: "Tarama başlatmak ve bulgulara oy vermek için hesap açın.",
};

export default function Page() {
  return <RegisterForm />;
}
