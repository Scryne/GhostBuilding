"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "@/lib/zod";
import { authApi, getApiError, getApiErrorCode } from "@/lib/api";
import { PASSWORD_HINT, PASSWORD_MISMATCH, newPasswordSchema } from "@/lib/account";
import { clearTokens } from "@/lib/session";
import { reloadOnNewLinkToken, takeLinkToken } from "@/lib/linkToken";
import { AuthCard } from "@/components/oturum/AuthCard";
import { PasswordMeter } from "@/components/oturum/PasswordMeter";
import { Button, buttonClass } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";

const schema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { message: PASSWORD_MISMATCH, path: ["confirm"] });

type State = { kind: "form"; error?: string } | { kind: "done"; message: string } | { kind: "expired" } | { kind: "invalid" };

export default function ResetPasswordForm() {
  const [token] = useState(takeLinkToken);
  const [state, setState] = useState<State>(token ? { kind: "form" } : { kind: "invalid" });
  useEffect(() => reloadOnNewLinkToken(), []);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } });
  const password = useWatch({ control, name: "password" });

  const onSubmit = handleSubmit(async ({ password }) => {
    setState({ kind: "form" });
    try {
      const { message } = await authApi.resetPassword({ token, new_password: password });
      clearTokens(); // Sunucu bütün oturumları kapattı; bu tarayıcıdaki de geçersiz.
      setState({ kind: "done", message });
    } catch (error) {
      const code = getApiErrorCode(error);
      if (code === "token_expired") setState({ kind: "expired" });
      else if (code === "invalid_token") setState({ kind: "invalid" });
      else setState({ kind: "form", error: getApiError(error) });
    }
  });

  if (state.kind === "done") {
    return (
      <AuthCard title="Şifreniz değişti">
        <Notice tone="success">{state.message}</Notice>
        <Link href="/auth/login" className={buttonClass("primary", "w-full")}>
          Giriş yap
        </Link>
      </AuthCard>
    );
  }

  if (state.kind !== "form") {
    const expired = state.kind === "expired";
    return (
      <AuthCard
        title={expired ? "Bağlantının süresi doldu" : "Bağlantı geçersiz"}
        description={
          expired
            ? "Yenileme bağlantıları güvenlik için kısa süre geçerlidir."
            : "Bağlantı eksik kopyalanmış ya da daha önce kullanılmış. Her bağlantı bir kez çalışır."
        }
        footer={
          <Link href="/auth/login" className="link">
            Giriş sayfasına dön
          </Link>
        }
      >
        <Link href="/auth/forgot-password" className={buttonClass("primary", "w-full")}>
          Yeni bağlantı iste
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Yeni şifre belirleyin" description="Şifre değişince açık olan bütün oturumlarınız kapanır.">
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field
          id="reset-password"
          label="Yeni şifre"
          type="password"
          autoComplete="new-password"
          hint={
            <>
              {PASSWORD_HINT}
              <PasswordMeter password={password} />
            </>
          }
          error={errors.password?.message}
          {...register("password")}
        />
        <Field
          id="reset-confirm"
          label="Yeni şifre (tekrar)"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register("confirm")}
        />
        <Button type="submit" busy={isSubmitting} busyLabel="Kaydediliyor" className="w-full">
          Şifreyi değiştir
        </Button>
      </form>
    </AuthCard>
  );
}
