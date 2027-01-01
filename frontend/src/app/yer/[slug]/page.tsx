import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GizemEkrani } from "@/components/gizem/GizemEkrani";
import { KIND_NOTE, subtitle } from "@/lib/gizem";
import { FIRST_PLACES, KIND_COUNTS, findPlace } from "@/lib/gizem-sunucu";
import { SITE_URL, safeJsonLd } from "@/lib/site";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = findPlace((await params).slug);
  if (!place) return { title: "Yer bulunamadı", robots: { index: false } };
  const title = place.ad;
  const description = [place.baslik ?? KIND_NOTE[place.tur], place.anlatilan].filter(Boolean).join(" ");
  const images = [{ url: `/api/og?${new URLSearchParams({ yer: place.id })}`, width: 1200, height: 630, alt: title }];
  return {
    title,
    description,
    openGraph: { type: "article", locale: "tr_TR", siteName: "GhostBuilding", title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
    // Dosyası yazılmamış yerler açılır ama arama sonuçlarına boş sayfa olarak girmez.
    robots: { index: Boolean(place.baslik), follow: true },
    alternates: { canonical: `/yer/${place.id}` },
  };
}

export default async function PlacePage({ params }: Props) {
  const place = findPlace((await params).slug);
  if (!place) notFound();
  const schema = {
    "@context": "https://schema.org",
    "@type": "Place",
    name: place.ad,
    description: place.baslik ?? subtitle(place),
    geo: { "@type": "GeoCoordinates", latitude: place.en, longitude: place.boy },
    url: `${SITE_URL}/yer/${place.id}`,
    sameAs: place.kaynak,
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }} />
      <GizemEkrani first={place} listed={FIRST_PLACES} counts={KIND_COUNTS} />
    </>
  );
}
