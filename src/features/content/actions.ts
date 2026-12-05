"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { CONTENT_KINDS } from "@/lib/content-kinds";
import { describeDbError, NO_PERMISSION, text, textOrNull, uuidOrNull } from "@/lib/forms";
import { AuditError, auditSite, normalizeAuditUrl } from "@/lib/site-audit";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

// --- Site denetimi -----------------------------------------------------------

export async function runSiteAudit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  const url = normalizeAuditUrl(text(formData, "url"));
  if (!clientId) return { error: "Geçersiz istek." };
  if (!url) return { error: "Geçerli bir site adresi yazın." };
  const supabase = await createClient();
  // Denetim dışarıya istek atar; önce kişinin bu müşteriyi görebildiği doğrulanır.
  const { data: client } = await supabase.from("clients").select("id").eq("id", clientId).maybeSingle();
  if (!client) return { error: NO_PERMISSION };
  let result;
  try {
    result = await auditSite(url);
  } catch (error) {
    if (error instanceof AuditError) return { error: error.message };
    return { error: "Site denetlenemedi. Adresi denetleyip yeniden deneyin." };
  }
  const { error } = await supabase.from("site_audits").insert({
    client_id: clientId,
    client_service_id: uuidOrNull(formData, "client_service_id"),
    url: result.url,
    pages_checked: result.pages.length,
    score: result.score,
    issues: result.issues as unknown as NonNullable<Json>,
    pages: result.pages as unknown as NonNullable<Json>,
  });
  if (error) return { error: describeDbError(error, "Denetim kaydedilemedi.") };
  revalidatePath(`/musteriler/${clientId}`, "layout");
  return { success: `${result.pages.length} sayfa denetlendi.` };
}

export async function archiveSiteAudit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const clientId = uuidOrNull(formData, "client_id");
  if (!id || !clientId) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("site_audits").update({ archived_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Denetim kaldırılamadı.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/musteriler/${clientId}`, "layout");
}

// --- İçerik taslağı ----------------------------------------------------------

// Taslak ekler.
export async function createDraft(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  const topic = text(formData, "topic");
  const kindText = text(formData, "kind");
  const kind = CONTENT_KINDS.some((k) => k.value === kindText) ? kindText : "blog";
  const body = text(formData, "body");
  if (!clientId) return { error: "Geçersiz istek." };
  if (!topic) return { error: "Konu gerekli." };
  if (!body) return { error: "Taslak metnini yazın." };

  const supabase = await createClient();
  const { error } = await supabase.from("content_drafts").insert({
    client_id: clientId,
    client_service_id: uuidOrNull(formData, "client_service_id"),
    kind,
    topic,
    keyword: textOrNull(formData, "keyword"),
    body,
  });
  if (error) return { error: describeDbError(error, "Taslak kaydedilemedi.") };
  revalidatePath(`/musteriler/${clientId}`, "layout");
  return { success: "Taslak kaydedildi." };
}

export async function updateDraft(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const clientId = uuidOrNull(formData, "client_id");
  if (!id || !clientId) return { error: "Geçersiz istek." };
  const values =
    formData.get("intent") === "archive"
      ? { archived_at: new Date().toISOString() }
      : { topic: text(formData, "topic") || undefined, body: String(formData.get("body") ?? "") };
  const supabase = await createClient();
  const { data, error } = await supabase.from("content_drafts").update(values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Taslak güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/musteriler/${clientId}`, "layout");
  return { success: "Kaydedildi." };
}
