import type { Metadata } from "next";
import { GizemEkrani } from "@/components/gizem/GizemEkrani";
import { FIRST_PLACES, KIND_COUNTS } from "@/lib/gizem-sunucu";

export const metadata: Metadata = {
  title: { absolute: "GhostBuilding: gizemli yerler haritası" },
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return <GizemEkrani listed={FIRST_PLACES} counts={KIND_COUNTS} />;
}
