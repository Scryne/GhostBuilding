"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "@/lib/zod";
import { authApi, getApiError, getApiErrorCode } from "@/lib/api";
import { emailSchema } from "@/lib/account";
import type { ResendVerificationRequest } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";

export type ResendResult = { tone: "success" | "info" | "error"; message: string };

export async function requestResend(body: ResendVerificationRequest): Promise<ResendResult> {
  try {
    return { tone: "success", message: (await authApi.resendVerification(body)).message };
  } catch (error) {
    if (getApiErrorCode(error) === "email_disabled")
      return { tone: "info", message: "Bu sunucuda e-posta gönderimi kapalı; yeni bağlantı şu an gönderilemiyor." };
    return { tone: "error", message: getApiError(error) };
  }
}

const schema = z.object({ email: emailSchema });

/** Adresle yeni doğrulama bağlantısı. Yanıt hesabın var olup olmadığını söylemez. */
export function ResendForm() {
  const [result, setResult] = useState<ResendResult | null>(null);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { email: "" } });
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit(async ({ email }) => {
        setResult(null);
        setResult(await requestResend({ email }));
      })}
    >
      {result && <Notice tone={result.tone}>{result.message}</Notice>}
      <Field
        id="resend-email"
        label="E-posta adresi"
        type="email"
        autoComplete="email"
        inputMode="email"
        error={formState.errors.email?.message}
        {...register("email")}
      />
      <Button type="submit" busy={formState.isSubmitting} busyLabel="Gönderiliyor" className="w-full">
        Doğrulama bağlantısı gönder
      </Button>
    </form>
  );
}
