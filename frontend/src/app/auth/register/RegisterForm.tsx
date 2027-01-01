"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "@/lib/zod";
import { authApi, getApiError } from "@/lib/api";
import {
  PASSWORD_HINT,
  PASSWORD_MISMATCH,
  USERNAME_HINT,
  emailSchema,
  newPasswordSchema,
  usernameSchema,
} from "@/lib/account";
import { AuthCard } from "@/components/oturum/AuthCard";
import { PasswordMeter } from "@/components/oturum/PasswordMeter";
import { Button, buttonClass } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";

const schema = z
  .object({ email: emailSchema, username: usernameSchema, password: newPasswordSchema, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { message: PASSWORD_MISMATCH, path: ["confirm"] });

export default function RegisterForm() {
  const [failure, setFailure] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: "", username: "", password: "", confirm: "" } });
  const password = useWatch({ control, name: "password" });

  const onSubmit = handleSubmit(async ({ email, username, password }) => {
    setFailure(null);
    try {
      setCreated((await authApi.register({ email, username, password })).message);
    } catch (error) {
      setFailure(getApiError(error));
    }
  });

  if (created !== null) {
    return (
      <AuthCard title="Hesabınız açıldı">
        <Notice tone="success">{created || "Şimdi giriş yapabilirsiniz."}</Notice>
        <Link href="/auth/login" className={buttonClass("primary", "w-full")}>
          Giriş yap
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Hesap açın"
      description="Haritaları ve dosyaları görmek için hesap gerekmez; tarama ve oy için gerekir."
      footer={
        <p>
          Hesabınız var mı?{" "}
          <Link href="/auth/login" className="link font-semibold">
            Giriş yapın
          </Link>
        </p>
      }
    >
      {failure && <Notice tone="error">{failure}</Notice>}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field
          id="register-email"
          label="E-posta adresi"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <Field
          id="register-username"
          label="Kullanıcı adı"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          hint={USERNAME_HINT}
          error={errors.username?.message}
          {...register("username")}
        />
        <Field
          id="register-password"
          label="Şifre"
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
          id="register-confirm"
          label="Şifre (tekrar)"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register("confirm")}
        />
        <Button type="submit" busy={isSubmitting} busyLabel="Hesap açılıyor" className="w-full">
          Hesap aç
        </Button>
      </form>
    </AuthCard>
  );
}
