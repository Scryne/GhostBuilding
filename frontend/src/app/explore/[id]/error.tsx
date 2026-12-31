"use client";

import { ErrorPage } from "@/components/shell/ErrorPage";

export default function FindingError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <ErrorPage
      error={error}
      retry={retry}
      title="Bulgu şu an açılamıyor"
      body="Kayıt silinmedi; sunucu yanıt vermiyor. Biraz sonra yeniden deneyin."
    />
  );
}
