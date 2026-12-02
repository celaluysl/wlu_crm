import type { Metadata } from "next";
import { PasswordResetRequestForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Şifremi unuttum" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-1 text-base font-semibold text-slate-900">Şifre belirle</h1>
      <p className="mb-5 text-sm text-slate-600">
        E-posta adresinizi yazın; şifrenizi belirleyeceğiniz bağlantıyı gönderelim.
      </p>
      <PasswordResetRequestForm />
    </>
  );
}
