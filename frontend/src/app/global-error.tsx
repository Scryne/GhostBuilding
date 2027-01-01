"use client";

// Kök yerleşim bile çizilemediğinde görünür: stil dosyası ve yazı tipi yüklenmemiş olabilir.
import { useEffect } from "react";
import { REPORTING, reportError } from "@/lib/report";

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="tr">
      <body style={{ margin: 0, background: "#0C1012", color: "#F1F3EE", font: "16px/1.5 system-ui, sans-serif" }}>
        <title>Uygulama açılamadı · GhostBuilding</title>
        <main style={{ maxWidth: "34rem", margin: "0 auto", padding: "20vh 1.25rem" }}>
          <svg width="96" height="78" viewBox="0 0 32 26" aria-hidden style={{ marginBottom: 24 }}>
            <path d="m16 13.5 13 6.2L16 26 3 19.7z" fill="#8A9798" />
            <path d="m16 6.8 13 6.2-13 6.3L3 13z" fill="#FFB547" />
            <path d="m16 0 13 6.2-13 6.3L3 6.2z" fill="#F0532C" />
          </svg>
          <h1 style={{ fontSize: "2rem", lineHeight: 1.1, margin: 0 }}>Uygulama açılamadı</h1>
          <p>
            Beklenmeyen bir hata oldu.{" "}
            {REPORTING ? "Hata kaydedildi; yeniden deneyebilirsiniz." : "Yeniden deneyin; sürerse sayfayı yenileyin."}
          </p>
          <button
            onClick={retry}
            style={{ minHeight: 48, padding: "0 1.25rem", border: 0, borderRadius: 14, background: "#F1F3EE", color: "#0C1012", font: "inherit", cursor: "pointer" }}
          >
            Yeniden dene
          </button>
        </main>
      </body>
    </html>
  );
}
