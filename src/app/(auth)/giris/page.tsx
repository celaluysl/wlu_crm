import type { Metadata } from "next";
import { SignInForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Giriş" };

export default function SignInPage() {
  return (
    <>
      <h1 className="mb-5 text-base font-semibold text-slate-900">Giriş yap</h1>
      <SignInForm />
    </>
  );
}
