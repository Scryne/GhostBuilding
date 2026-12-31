import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AnomalyStatus, type AnomalyDetail } from "@/lib/types";
import { CATEGORIES, findingSentence } from "@/lib/domain";
import { formatCoords, formatScore } from "@/lib/format";
import { SERVER_API_URL, SITE_URL, safeJsonLd } from "@/lib/site";
import { SiteHeader } from "@/components/shell/SiteHeader";
import FindingView from "./FindingView";

interface Props {
  params: Promise<{ id: string }>;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Kayıt yoksa null; API yanıt vermiyorsa hata. "Bulunamadı" yalnız gerçekten yoksa denir. */
async function getAnomaly(id: string): Promise<AnomalyDetail | null> {
  if (!UUID.test(id)) return null;
  const res = await fetch(`${SERVER_API_URL}/anomalies/${id}`, {
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Bulgu okunamadı: API ${res.status}`);
  return (await res.json()) as AnomalyDetail;
}

const titleOf = (a: AnomalyDetail) => `${CATEGORIES[a.category].label}: ${a.location_label ?? formatCoords(a.lat, a.lng)}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  let anomaly: AnomalyDetail | null;
  try {
    anomaly = await getAnomaly(id);
  } catch {
    return { title: "Bulgu", robots: { index: false } };
  }
  if (!anomaly) return { title: "Bulgu bulunamadı", robots: { index: false } };

  const title = titleOf(anomaly);
  const description = `${findingSentence(anomaly)} ${formatCoords(anomaly.lat, anomaly.lng)}, anomali puanı ${formatScore(anomaly.confidence_score)}.`;
  // Yalnız topluluğun doğruladığı kayıtlar dizine girer.
  const indexed = anomaly.status === AnomalyStatus.VERIFIED;
  const og = new URLSearchParams({
    id: anomaly.id,
    category: anomaly.category,
    score: anomaly.confidence_score.toFixed(1),
    lat: String(anomaly.lat),
    lng: String(anomaly.lng),
  });
  const images = [{ url: `/api/og?${og}`, width: 1200, height: 630, alt: title }];
  return {
    title,
    description,
    openGraph: { type: "article", locale: "tr_TR", siteName: "GhostBuilding", title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
    robots: { index: indexed, follow: indexed },
    alternates: { canonical: `/explore/${anomaly.id}` },
  };
}

export default async function FindingPage({ params }: Props) {
  const { id } = await params;
  const anomaly = await getAnomaly(id);
  if (!anomaly) notFound();

  const place = {
    "@context": "https://schema.org",
    "@type": "Place",
    name: titleOf(anomaly),
    description: anomaly.description ?? undefined,
    geo: { "@type": "GeoCoordinates", latitude: anomaly.lat, longitude: anomaly.lng },
    url: `${SITE_URL}/explore/${anomaly.id}`,
    identifier: anomaly.id,
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(place) }} />
      <SiteHeader />
      <FindingView initial={anomaly} />
    </>
  );
}
