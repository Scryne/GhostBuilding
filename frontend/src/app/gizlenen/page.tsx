import type { Metadata } from "next";
import MapScreen from "./MapScreen";

export const metadata: Metadata = {
  title: "Gizlenen yerler",
  description:
    "Aynı yerin farklı uydu kaynaklarındaki görüntülerini karşılaştırır; bulanıklaştırılmış ve sıra dışı yerleri, sıradan yerlere göre ölçülmüş puanla işaretler.",
  alternates: { canonical: "/gizlenen" },
};

export default function HiddenPlacesPage() {
  return <MapScreen />;
}
