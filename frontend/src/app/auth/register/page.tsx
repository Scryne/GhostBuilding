import type { Metadata } from "next";
import RegisterForm from "./RegisterForm";

export const metadata: Metadata = {
  title: "Kayıt",
  description: "Gizemlere ve bulgulara oy vermek, tarama başlatmak için hesap açın.",
};

export default function Page() {
  return <RegisterForm />;
}
