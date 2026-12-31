"use client";

import { ErrorPage } from "@/components/shell/ErrorPage";

export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <ErrorPage
      error={error}
      retry={retry}
      title="Bu sayfa çizilemedi"
      body="Beklenmeyen bir hata oldu. Yeniden denemek çoğu zaman yeter; sürerse haritadan devam edin."
    />
  );
}
