"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { authApi, getApiErrorCode } from "@/lib/api";
import { reloadOnNewLinkToken, takeLinkToken } from "@/lib/linkToken";
import { getSession } from "@/lib/session";
import { loadSession } from "@/hooks/useAuth";
import { AuthCard } from "@/components/oturum/AuthCard";
import { ResendForm, requestResend, type ResendResult } from "@/components/oturum/ResendForm";
import { Button, buttonClass } from "@/components/ui/Button";
import { Loading } from "@/components/ui/Mark";
import { Notice } from "@/components/ui/Notice";

type Status = "verifying" | "verified" | "already_verified" | "expired" | "invalid" | "no_token" | "error";

const toLogin = (
  <Link href="/auth/login" className="link">
    Giriş sayfasına dön
  </Link>
);

export default function VerifyEmailView() {
  const [token] = useState(takeLinkToken);
  const [status, setStatus] = useState<Status>(token ? "verifying" : "no_token");
  const [attempt, setAttempt] = useState(0);
  const [resend, setResend] = useState<ResendResult | null>(null);
  const [resending, setResending] = useState(false);
  const lastAttempt = useRef<number | null>(null);

  useEffect(() => reloadOnNewLinkToken(), []);

  useEffect(() => {
    if (!token || lastAttempt.current === attempt) return; // StrictMode çift çağrısı bağlantıyı iki kez harcamasın
    lastAttempt.current = attempt;
    authApi
      .verifyEmail(token)
      .then((res) => {
        setStatus(res.status);
        // Girişliyse profildeki "doğrulanmadı" uyarısı hemen kalksın.
        if (getSession().status === "authenticated") void loadSession();
      })
      .catch((error) => {
        const code = getApiErrorCode(error);
        setStatus(code === "token_expired" ? "expired" : code === "invalid_token" ? "invalid" : "error");
      });
  }, [token, attempt]);

  const resendWithToken = async () => {
    setResending(true);
    setResend(await requestResend({ token }));
    setResending(false);
  };

  switch (status) {
    case "verifying":
      return (
        <AuthCard title="E-posta adresiniz doğrulanıyor">
          <Loading label="Bağlantı kontrol ediliyor" />
        </AuthCard>
      );
    case "verified":
    case "already_verified":
      return (
        <AuthCard
          title={status === "verified" ? "E-posta adresiniz doğrulandı" : "Bu adres zaten doğrulanmış"}
          description={status === "verified" ? "Hesabınız hazır." : "Yapmanız gereken başka bir şey yok."}
          footer={toLogin}
        >
          <Link href="/" className={buttonClass("primary", "w-full")}>
            Haritaya git
          </Link>
        </AuthCard>
      );
    case "expired":
      return (
        <AuthCard
          title="Bağlantının süresi doldu"
          description="Doğrulama bağlantıları sınırlı süre geçerlidir. Aynı adrese yenisini gönderebiliriz."
          footer={toLogin}
        >
          {resend && <Notice tone={resend.tone}>{resend.message}</Notice>}
          {resend?.tone !== "success" && (
            <Button busy={resending} busyLabel="Gönderiliyor" onClick={() => void resendWithToken()} className="w-full">
              Yeni bağlantı gönder
            </Button>
          )}
        </AuthCard>
      );
    case "invalid":
      return (
        <AuthCard
          title="Bağlantı geçersiz"
          description="Bağlantı eksik kopyalanmış olabilir. E-postadaki düğmeyi yeniden deneyin ya da yeni bağlantı isteyin."
          footer={toLogin}
        >
          <ResendForm />
        </AuthCard>
      );
    case "error":
      return (
        <AuthCard
          title="Doğrulama tamamlanamadı"
          description="Sunucudan yanıt alınamadı. Bağlantınız hâlâ geçerli olabilir."
          footer={toLogin}
        >
          <Button
            onClick={() => {
              setStatus("verifying");
              setAttempt((n) => n + 1);
            }}
            className="w-full"
          >
            Yeniden dene
          </Button>
        </AuthCard>
      );
    default:
      return (
        <AuthCard
          title="E-postanızı doğrulayın"
          description="Kayıt olduğunuz adrese gelen bağlantıyı açın. Gelmediyse yenisini isteyin."
          footer={toLogin}
        >
          <ResendForm />
        </AuthCard>
      );
  }
}
