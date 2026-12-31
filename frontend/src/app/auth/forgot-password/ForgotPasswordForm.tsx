"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "@/lib/zod";
import { authApi, getApiError, getApiErrorCode } from "@/lib/api";
import { emailSchema } from "@/lib/account";
import { AuthCard } from "@/components/oturum/AuthCard";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";

const schema = z.object({ email: emailSchema });

type Outcome = { kind: "sent" | "disabled" | "error"; message: string };

const backToLogin = (
  <Link href="/auth/login" className="link">
    Giriş sayfasına dön
  </Link>
);

export default function ForgotPasswordForm() {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async ({ email }) => {
    setOutcome(null);
    try {
      setOutcome({ kind: "sent", message: (await authApi.forgotPassword({ email })).message });
    } catch (error) {
      setOutcome({ kind: getApiErrorCode(error) === "email_disabled" ? "disabled" : "error", message: getApiError(error) });
    }
  });

  if (outcome?.kind === "sent") {
    return (
      <AuthCard title="E-postanıza bakın" footer={backToLogin}>
        <Notice tone="success">{outcome.message}</Notice>
        <p className="text-sm text-muted">
          Bağlantı kısa süre geçerlidir ve bir kez kullanılır. Birkaç dakikada gelmezse gereksiz klasörüne bakın ya da adresi
          kontrol edip yeniden isteyin.
        </p>
        <Button variant="secondary" onClick={() => setOutcome(null)} className="w-full">
          Başka bir adres dene
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Şifrenizi yenileyin"
      description="Hesabınızın e-posta adresini yazın, yenileme bağlantısı gönderelim."
      footer={backToLogin}
    >
      {outcome?.kind === "disabled" && (
        <Notice>
          <p>{outcome.message}</p>
          <p className="text-muted">Şifrenizi yenilemek için bu kurulumun yöneticisine ulaşın.</p>
        </Notice>
      )}
      {outcome?.kind === "error" && <Notice tone="error">{outcome.message}</Notice>}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field
          id="forgot-email"
          label="E-posta adresi"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <Button type="submit" busy={isSubmitting} busyLabel="Gönderiliyor" className="w-full">
          Yenileme bağlantısı gönder
        </Button>
      </form>
    </AuthCard>
  );
}
