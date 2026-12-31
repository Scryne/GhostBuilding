import type { Metadata } from "next";
import ExploreView from "./ExploreView";

export const metadata: Metadata = {
  title: "Bulgular",
  alternates: { canonical: "/explore" },
  description:
    "Uydu kaynaklarının aynı yeri farklı ya da bulanık gösterdiği kayıtlar. Karoları yan yana görün; kategoriye, puana ve duruma göre süzün.",
};

export default function ExplorePage() {
  return <ExploreView />;
}
