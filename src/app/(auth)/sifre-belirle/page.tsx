import type { Metadata } from "next";
import { SetPasswordForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Şifre belirle" };

// Bu sayfaya yalnızca e-postadaki bağlantıyla açılan oturumla gelinir; proxy oturumsuz isteği girişe yollar.
export default function SetPasswordPage() {
  return (
    <>
      <h1 className="mb-5 text-base font-semibold text-slate-900">Yeni şifre belirle</h1>
      <SetPasswordForm />
    </>
  );
}
