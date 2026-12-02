"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { confirmLink, requestPasswordReset, signIn, updatePassword } from "./actions";

export function SignInForm() {
  const [state, action] = useActionState(signIn, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error ? <Alert kind="error">{state.error}</Alert> : null}
      <Field id="email" label="E-posta" type="email" autoComplete="email" required />
      <Field id="password" label="Şifre" type="password" autoComplete="current-password" required />
      <SubmitButton>Giriş yap</SubmitButton>
      <Link href="/sifremi-unuttum" className="text-center text-sm text-slate-600 underline-offset-4 hover:underline">
        Şifremi unuttum
      </Link>
    </form>
  );
}

export function PasswordResetRequestForm() {
  const [state, action] = useActionState(requestPasswordReset, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error ? <Alert kind="error">{state.error}</Alert> : null}
      {state?.success ? <Alert kind="success">{state.success}</Alert> : null}
      <Field id="email" label="E-posta" type="email" autoComplete="email" required />
      <SubmitButton>Bağlantı gönder</SubmitButton>
      <Link href="/giris" className="text-center text-sm text-slate-600 underline-offset-4 hover:underline">
        Girişe dön
      </Link>
    </form>
  );
}

export function SetPasswordForm() {
  const [state, action] = useActionState(updatePassword, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error ? <Alert kind="error">{state.error}</Alert> : null}
      <Field
        id="password"
        label="Yeni şifre"
        type="password"
        autoComplete="new-password"
        minLength={10}
        hint="En az 10 karakter."
        required
      />
      <Field
        id="password_repeat"
        label="Yeni şifre (tekrar)"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
      />
      <SubmitButton>Şifreyi kaydet</SubmitButton>
    </form>
  );
}

export function ConfirmLinkForm() {
  const params = useSearchParams();
  const [state, action] = useActionState(confirmLink, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error ? <Alert kind="error">{state.error}</Alert> : null}
      <input type="hidden" name="token_hash" value={params.get("token_hash") ?? ""} />
      <input type="hidden" name="type" value={params.get("type") ?? ""} />
      <SubmitButton>Devam et</SubmitButton>
    </form>
  );
}
