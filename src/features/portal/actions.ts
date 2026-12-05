"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { describeDbError, NO_PERMISSION, textOrNull, uuidOrNull } from "@/lib/forms";
import { hashPassword, PORTAL_PASSWORD_MIN } from "@/lib/portal-auth";
import { createClient } from "@/lib/supabase/server";

function readPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < PORTAL_PASSWORD_MIN) return { error: `Şifre en az ${PORTAL_PASSWORD_MIN} karakter olmalı.` } as const;
  if (password.length > 200) return { error: "Şifre çok uzun." } as const;
  return { password } as const;
}

// Müşteri için portal hesabı açar. Şifre özetlenerek saklanır; sonradan görülemez, yalnızca yenilenir.
export async function createPortalAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  if (!clientId) return { error: "Geçersiz istek." };
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) {
    return { error: "Kullanıcı adı 3–40 karakter olmalı; küçük harf, rakam, nokta, tire ve alt çizgi kullanılabilir." };
  }
  const parsed = readPassword(formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase.from("portal_accounts").insert({
    client_id: clientId,
    username,
    full_name: textOrNull(formData, "full_name"),
    password_hash: await hashPassword(parsed.password),
    show_finance: formData.get("show_finance") === "on",
  });
  if (error) {
    return { error: error.code === "23505" ? "Bu kullanıcı adı kullanılıyor." : describeDbError(error, "Hesap açılamadı.") };
  }
  revalidatePath(`/musteriler/${clientId}`);
  return { success: `“${username}” hesabı açıldı. Kullanıcı adını ve şifreyi müşteriye siz iletin.` };
}

// Şifreyi yeniler, para bilgisini açıp kapatır ya da hesabı kapatıp açar.
// Şifre yenilenince ve hesap kapatılınca açık oturumlar geçersiz olur.
export async function updatePortalAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const clientId = uuidOrNull(formData, "client_id");
  if (!id || !clientId) return { error: "Geçersiz istek." };
  const intent = formData.get("intent");
  let values: { password_hash: string } | { show_finance: boolean } | { is_active: boolean };
  if (intent === "password") {
    const parsed = readPassword(formData);
    if ("error" in parsed) return { error: parsed.error };
    values = { password_hash: await hashPassword(parsed.password) };
  } else if (intent === "finance_on" || intent === "finance_off") {
    values = { show_finance: intent === "finance_on" };
  } else if (intent === "activate" || intent === "deactivate") {
    values = { is_active: intent === "activate" };
  } else {
    return { error: "Geçersiz istek." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("portal_accounts").update(values).eq("id", id).eq("client_id", clientId).select("id");
  if (error) return { error: describeDbError(error, "Hesap güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/musteriler/${clientId}`);
  if (intent === "password") return { success: "Şifre yenilendi; açık oturumlar kapandı." };
}
