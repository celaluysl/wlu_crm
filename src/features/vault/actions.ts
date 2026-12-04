"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { describeDbError, NO_PERMISSION, text, textOrNull, uuidOrNull } from "@/lib/forms";
import type { TablesUpdate } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret, vaultEnabled } from "@/lib/vault";

const KINDS = ["site", "hosting", "ads", "analytics", "social", "email", "other"];
const NO_KEY = "Kasa anahtarı tanımlı değil (CREDENTIALS_KEY).";

export async function addCredential(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  const title = text(formData, "title");
  // Şifre kırpılmaz: baştaki ya da sondaki boşluk şifrenin parçası olabilir.
  const secret = String(formData.get("secret") ?? "");
  if (!clientId) return { error: "Geçersiz istek." };
  if (!title) return { error: "Başlık gerekli." };
  if (!secret) return { error: "Şifre gerekli." };
  if (secret.length > 2000) return { error: "Şifre çok uzun." };
  if (!vaultEnabled()) return { error: NO_KEY };
  const kind = text(formData, "kind");
  const supabase = await createClient();
  const { error } = await supabase.from("client_credentials").insert({
    client_id: clientId,
    kind: KINDS.includes(kind) ? kind : "other",
    title,
    url: textOrNull(formData, "url"),
    username: textOrNull(formData, "username"),
    secret_cipher: encryptSecret(secret, clientId),
    notes: textOrNull(formData, "notes"),
  });
  if (error) return { error: describeDbError(error, "Kayıt eklenemedi.") };
  revalidatePath(`/musteriler/${clientId}`);
  return { success: "Kaydedildi." };
}

// Bilgileri düzeltir; yeni şifre yazılırsa şifre de değişir. "archive" kaydı kaldırır.
export async function updateCredential(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const clientId = uuidOrNull(formData, "client_id");
  if (!id || !clientId) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  let values: TablesUpdate<"client_credentials">;
  if (formData.get("intent") === "archive") {
    values = { archived_at: new Date().toISOString() };
  } else {
    const title = text(formData, "title");
    if (!title) return { error: "Başlık gerekli." };
    values = { title, url: textOrNull(formData, "url"), username: textOrNull(formData, "username"), notes: textOrNull(formData, "notes") };
    const secret = String(formData.get("secret") ?? "");
    if (secret) {
      if (!vaultEnabled()) return { error: NO_KEY };
      if (secret.length > 2000) return { error: "Şifre çok uzun." };
      values.secret_cipher = encryptSecret(secret, clientId);
    }
  }
  // Müşteri de süzülür: şifre, bağlandığı müşteriyle şifrelendiği için başka müşterinin kaydına yazılmamalı.
  const { data, error } = await supabase.from("client_credentials").update(values).eq("id", id).eq("client_id", clientId).select("id");
  if (error) return { error: describeDbError(error, "Kayıt güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/musteriler/${clientId}`);
  return { success: "Kaydedildi." };
}

export type RevealState = { secret?: string; error?: string } | undefined;

// Şifreyi açar. Veritabanı bu bakışı kaydeder (kim, ne zaman).
export async function revealCredential(_prev: RevealState, formData: FormData): Promise<RevealState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const clientId = uuidOrNull(formData, "client_id");
  if (!id || !clientId) return { error: "Geçersiz istek." };
  if (formData.get("intent") === "hide") return undefined;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reveal_credential", { p_id: id });
  if (error || !data) return { error: describeDbError(error ?? {}, "Şifre açılamadı.") };
  const secret = decryptSecret(data, clientId);
  if (secret === null) return { error: "Şifre çözülemedi: kasa anahtarı değişmiş olabilir." };
  revalidatePath(`/musteriler/${clientId}`);
  return { secret };
}
