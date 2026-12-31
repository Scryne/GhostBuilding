"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "@/lib/zod";
import { authApi, getApiError, getApiErrorCode } from "@/lib/api";
import { PASSWORD_HINT, PASSWORD_MISMATCH, USERNAME_HINT, newPasswordSchema, usernameSchema } from "@/lib/account";
import { clearTokens } from "@/lib/session";
import type { UserProfile } from "@/lib/types";
import { setProfile } from "@/hooks/useAuth";
import { PasswordMeter } from "@/components/oturum/PasswordMeter";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { toast } from "@/components/ui/Toast";

const nameSchema = z.object({ username: usernameSchema });

export function UsernameForm({ user }: { user: UserProfile }) {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(nameSchema), defaultValues: { username: user.username } });

  const onSubmit = handleSubmit(async ({ username }) => {
    setFailure(null);
    try {
      const next = await authApi.updateProfile({ username });
      toast.success("Kullanıcı adınız değişti");
      router.replace(`/profile/${encodeURIComponent(next.username)}`);
      setProfile(next);
    } catch (error) {
      setFailure(getApiError(error));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-md space-y-5">
      <h3 className="type-heading">Kullanıcı adı</h3>
      {failure && <Notice tone="error">{failure}</Notice>}
      <Field
        id="profil-ad"
        label="Yeni kullanıcı adı"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        hint={USERNAME_HINT}
        error={errors.username?.message}
        {...register("username")}
      />
      <Button type="submit" variant="secondary" disabled={!isDirty} busy={isSubmitting} busyLabel="Kaydediliyor">
        Kullanıcı adını değiştir
      </Button>
    </form>
  );
}

const passwordSchema = z
  .object({ current: z.string().min(1, "Şu anki şifrenizi yazın."), password: newPasswordSchema, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { message: PASSWORD_MISMATCH, path: ["confirm"] });

export function PasswordForm({ email }: { email: string }) {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { current: "", password: "", confirm: "" } });
  const password = useWatch({ control, name: "password" });

  const onSubmit = handleSubmit(async ({ current, password }) => {
    setFailure(null);
    try {
      await authApi.updateProfile({ current_password: current, new_password: password });
      // Sunucu şifre değişince bütün oturumları kapatır; bu tarayıcı da yeniden giriş ister.
      toast.success("Şifreniz değişti", { description: "Bütün oturumlar kapandı. Yeni şifrenizle giriş yapın." });
      clearTokens();
      router.replace("/auth/login");
    } catch (error) {
      if (getApiErrorCode(error) === "invalid_current_password") setError("current", { message: getApiError(error) }, { shouldFocus: true });
      else setFailure(getApiError(error));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-md space-y-5">
      <h3 className="type-heading">Şifre</h3>
      {failure && <Notice tone="error">{failure}</Notice>}
      {/* Şifre yöneticisi hangi hesabın şifresinin değiştiğini buradan anlar. */}
      <input type="text" name="email" autoComplete="username" value={email} readOnly hidden />
      <Field
        id="profil-simdiki"
        label="Şu anki şifre"
        type="password"
        autoComplete="current-password"
        error={errors.current?.message}
        {...register("current")}
      />
      <Field
        id="profil-yeni"
        label="Yeni şifre"
        type="password"
        autoComplete="new-password"
        hint={
          <>
            {PASSWORD_HINT} Değişince bütün oturumlar kapanır.
            <PasswordMeter password={password} />
          </>
        }
        error={errors.password?.message}
        {...register("password")}
      />
      <Field
        id="profil-tekrar"
        label="Yeni şifre (tekrar)"
        type="password"
        autoComplete="new-password"
        error={errors.confirm?.message}
        {...register("confirm")}
      />
      <Button type="submit" variant="secondary" busy={isSubmitting} busyLabel="Kaydediliyor">
        Şifreyi değiştir
      </Button>
    </form>
  );
}
