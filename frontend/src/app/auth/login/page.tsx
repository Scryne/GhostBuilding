import type { Metadata } from "next";
import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "Giriş",
  description: "GhostBuilding hesabınıza giriş yapın.",
};

export default function Page() {
  return <LoginForm />;
}
