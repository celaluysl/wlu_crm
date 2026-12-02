import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmLinkForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Hesabına devam et" };

export default function ConfirmPage() {
  return (
    <>
      <h1 className="mb-1 text-base font-semibold text-slate-900">Welistup CRM hesabın</h1>
      <p className="mb-5 text-sm text-slate-600">Devam edip şifreni belirle.</p>
      <Suspense>
        <ConfirmLinkForm />
      </Suspense>
    </>
  );
}
