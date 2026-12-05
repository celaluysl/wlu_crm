import type { Metadata } from "next";
import { PortalSignInForm } from "@/features/portal/sign-in-form";

export const metadata: Metadata = { title: "Müşteri portalı girişi", robots: { index: false, follow: false } };

export default function PortalSignInPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <p className="mb-1 text-center text-lg font-semibold tracking-tight text-slate-900">Welistup</p>
        <p className="mb-6 text-center text-sm text-slate-500">Müşteri portalı</p>
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <PortalSignInForm />
        </div>
      </div>
    </main>
  );
}
