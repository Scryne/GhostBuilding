import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Rethink_Sans } from "next/font/google";
import { UrlSync } from "@/components/shell/UrlSync";
import { ToastProvider } from "@/components/ui/Toast";
import { SITE_URL, safeJsonLd } from "@/lib/site";
import "./globals.css";

const text = Rethink_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-text", display: "swap" });

const TITLE = "GhostBuilding: gizemli yerler haritası";
const DESCRIPTION =
  "Perili yerler, UFO olayları, kayıplar, hayalet adalar ve eski taşlar tek haritada. Uydudan bakın; " +
  "anlatılanı ve bilineni kaynağıyla okuyun.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s · GhostBuilding" },
  description: DESCRIPTION,
  keywords: ["gizemli yerler", "perili yerler", "UFO", "hayalet ada", "uydu görüntüsü", "harita sansürü", "OSINT"],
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
  themeColor: "#12171A",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "GhostBuilding",
  url: SITE_URL,
  applicationCategory: "ReferenceApplication",
  inLanguage: "tr",
  description: DESCRIPTION,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" className={text.variable}>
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
