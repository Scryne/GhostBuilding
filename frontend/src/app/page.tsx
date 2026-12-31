import type { Metadata } from "next";
import MapScreen from "./MapScreen";

export const metadata: Metadata = {
  title: { absolute: "GhostBuilding: uydu görüntüsü farkları haritası" },
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return <MapScreen />;
}
