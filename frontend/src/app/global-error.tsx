"use client";

// Kök yerleşim bile çizilemediğinde görünür: stil dosyası ve yazı tipi yüklenmemiş olabilir.
import { useEffect } from "react";
import { REPORTING, reportError } from "@/lib/report";

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="tr">
      <body style={{ margin: 0, background: "#E9ECEE", color: "#12171A", font: "16px/1.5 system-ui, sans-serif" }}>
        <title>Uygulama açılamadı · GhostBuilding</title>
        <main style={{ maxWidth: "34rem", margin: "0 auto", padding: "20vh 1.25rem" }}>
          <h1 style={{ fontSize: "2rem", lineHeight: 1.1, margin: 0 }}>Uygulama açılamadı</h1>
          <p>
            Beklenmeyen bir hata oldu.{" "}
            {REPORTING ? "Hata kaydedildi; yeniden deneyebilirsiniz." : "Yeniden deneyin; sürerse sayfayı yenileyin."}
          </p>
          <button
            onClick={retry}
            style={{ minHeight: 44, padding: "0 1rem", border: 0, borderRadius: 2, background: "#12171A", color: "#fff", font: "inherit", cursor: "pointer" }}
          >
            Yeniden dene
          </button>
        </main>
      </body>
    </html>
  );
}
