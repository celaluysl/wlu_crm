"use server";

import { redirect } from "next/navigation";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; success?: string } | undefined;

const MIN_PASSWORD_LENGTH = 10;

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "E-posta ve şifre gerekli." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // Hangi bilginin yanlış olduğunu söylemiyoruz.
    return { error: "E-posta veya şifre hatalı." };
  }
  redirect("/");
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "E-posta gerekli." };

  const origin = await getSiteUrl();

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/sifre-belirle`,
  });
  if (error?.status === 429) {
    return { error: "Çok sık denendi. Birkaç dakika sonra yeniden deneyin." };
  }
  // Adresin kayıtlı olup olmadığını belli etmiyoruz.
  return { success: "Bu adres kayıtlıysa şifre belirleme bağlantısı gönderildi." };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  const repeat = String(formData.get("password_repeat") ?? "");
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı.` };
  }
  if (password !== repeat) return { error: "Şifreler aynı değil." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/giris");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return {
      error:
        error.code === "same_password"
          ? "Yeni şifre eskisiyle aynı olamaz."
          : error.code === "weak_password"
            ? "Şifre yeterince güçlü değil."
            : "Şifre değiştirilemedi. Bağlantıyı yeniden isteyin.",
    };
  }
  redirect("/");
}

// Davet ve şifre bağlantılarındaki tek kullanımlık anahtarı oturuma çevirir.
// Sayfa açılınca değil düğmeye basılınca çalışır: mesajlaşma uygulamalarının
// bağlantı önizlemesi anahtarı tüketmesin diye.
export async function confirmLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const type = String(formData.get("type") ?? "");
  if (!tokenHash || (type !== "invite" && type !== "recovery")) {
    return { error: "Bağlantı geçersiz." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    return { error: "Bağlantının süresi dolmuş ya da daha önce kullanılmış. Yenisini isteyin." };
  }
  redirect("/sifre-belirle");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/giris");
}
