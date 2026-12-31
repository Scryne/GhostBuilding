import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import { UrlSync } from "@/components/shell/UrlSync";
import { ToastProvider } from "@/components/ui/Toast";
import { SITE_URL, safeJsonLd } from "@/lib/site";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
  preload: false,
});

const TITLE = "GhostBuilding: uydu görüntüsü farkları";
const DESCRIPTION =
  "Aynı konumun farklı uydu kaynaklarındaki görüntülerini karşılaştırır; bulanıklaştırmayı ve " +
  "sıra dışı farkları, sıradan konumlara göre kalibre edilmiş puanla işaretler.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s · GhostBuilding" },
  description: DESCRIPTION,
  keywords: ["OSINT", "uydu görüntüsü", "harita sansürü", "görüntü karşılaştırma", "Esri", "IGN"],
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: "GhostBuilding",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/api/og", width: 1200, height: 630, alt: "GhostBuilding" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#E9ECEE",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "GhostBuilding",
  url: SITE_URL,
  applicationCategory: "Geospatial analysis",
  inLanguage: "tr",
  description: DESCRIPTION,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" className={`${archivo.variable} ${plexMono.variable}`}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(websiteSchema) }} />
        {children}
        <ToastProvider />
        <Suspense fallback={null}>
          <UrlSync />
        </Suspense>
      </body>
    </html>
  );
}
