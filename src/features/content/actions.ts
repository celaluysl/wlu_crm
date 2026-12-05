"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { aiEnabled, generateContent, getContentModel } from "@/lib/ai-content";
import { can, requireUser } from "@/lib/auth/current-user";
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

// Taslak ekler. "ai" işaretliyse metni yapay zekâ yazar; değilse yazılan metin kaydedilir.
export async function createDraft(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  const topic = text(formData, "topic");
  const kindText = text(formData, "kind");
  const kind = CONTENT_KINDS.some((k) => k.value === kindText) ? kindText : "blog";
  const useAi = formData.get("mode") === "ai";
  if (!clientId) return { error: "Geçersiz istek." };
  if (!topic) return { error: "Konu gerekli." };
  const serviceId = uuidOrNull(formData, "client_service_id");
  const keyword = textOrNull(formData, "keyword");
  const instructions = textOrNull(formData, "instructions");
  const supabase = await createClient();

  let body = text(formData, "body");
  let usage: { model: string; input_tokens: number; output_tokens: number } | null = null;
  if (useAi) {
    if (!can(user, "ai.use")) return { error: NO_PERMISSION };
    if (!(await aiEnabled())) return { error: "Yapay zekâ anahtarı girilmemiş. Ayarlar > Bağlantılar sayfasından girin." };
    if ((instructions?.length ?? 0) > 20000) return { error: "Notlar çok uzun (en çok 20.000 karakter)." };
    const [{ data: client }, { data: service }] = await Promise.all([
      supabase.from("clients").select("name, sector").eq("id", clientId).maybeSingle(),
      serviceId
        ? supabase.from("client_services").select("name, services(name)").eq("id", serviceId).eq("client_id", clientId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    if (!client) return { error: NO_PERMISSION };
    const generated = await generateContent({
      model: await getContentModel(),
      client: client.name,
      sector: client.sector,
      service: service?.services?.name ?? null,
      kind,
      topic,
      keyword,
      instructions,
    });
    if ("error" in generated) return { error: generated.error };
    body = generated.body;
    usage = { model: generated.model, input_tokens: generated.inputTokens, output_tokens: generated.outputTokens };
  } else if (!body) {
    return { error: "Taslak metnini yazın." };
  }

  const { error } = await supabase.from("content_drafts").insert({
    client_id: clientId,
    client_service_id: serviceId,
    kind,
    topic,
    keyword,
    instructions,
    body,
    ...(usage ?? {}),
  });
  if (error) return { error: describeDbError(error, "Taslak kaydedilemedi.") };
  revalidatePath(`/musteriler/${clientId}`, "layout");
  return { success: useAi ? "Taslak üretildi." : "Taslak kaydedildi." };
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
