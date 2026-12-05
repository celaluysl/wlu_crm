"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { portalSignIn } from "./session";

export function PortalSignInForm() {
  const [state, action] = useActionState(portalSignIn, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error ? <Alert kind="error">{state.error}</Alert> : null}
      <Field id="username" label="Kullanıcı adı" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      <Field id="password" label="Şifre" type="password" autoComplete="current-password" required />
      <SubmitButton>Giriş yap</SubmitButton>
      <p className="text-center text-xs text-slate-500">Hesabınız yoksa ya da şifrenizi unuttuysanız bizimle iletişime geçin.</p>
    </form>
  );
}
