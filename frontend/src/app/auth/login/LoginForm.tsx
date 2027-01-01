"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "@/lib/zod";
import { getApiError } from "@/lib/api";
import { emailSchema } from "@/lib/account";
import { safeRedirect } from "@/lib/site";
import { login } from "@/hooks/useAuth";
import { AuthCard } from "@/components/oturum/AuthCard";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { toast } from "@/components/ui/Toast";

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Şifrenizi yazın."),
  remember: z.boolean(),
});

export default function LoginForm() {
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: "", password: "", remember: true } });

  const onSubmit = handleSubmit(async ({ email, password, remember }) => {
    setFailure(null);
    try {
      await login({ email, password }, remember);
      toast.success("Giriş yapıldı");
      router.replace(safeRedirect(new URLSearchParams(window.location.search).get("redirect")));
    } catch (error) {
      setFailure(getApiError(error));
    }
  });

  return (
    <AuthCard
      title="Giriş yapın"
      description="Gizemlere ve bulgulara oy vermek, tarama başlatmak için."
      footer={
        <p>
          Hesabınız yok mu?{" "}
          <Link href="/auth/register" className="link font-semibold">
            Kayıt olun
          </Link>
        </p>
      }
    >
      {failure && <Notice tone="error">{failure}</Notice>}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field
          id="login-email"
          label="E-posta adresi"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <Field
          id="login-password"
          label="Şifre"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password")}
        />
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
            <input type="checkbox" className="size-5 accent-sea" {...register("remember")} />
            Beni hatırla
          </label>
          <Link href="/auth/forgot-password" className="link flex min-h-11 items-center text-sm">
            Şifremi unuttum
          </Link>
        </div>
        <Button type="submit" busy={isSubmitting} busyLabel="Giriş yapılıyor" className="w-full">
          Giriş yap
        </Button>
      </form>
    </AuthCard>
  );
}
