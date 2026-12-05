"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { isModelId, listAiModels, testAiKey } from "@/lib/ai-content";
import { can, requireUser } from "@/lib/auth/current-user";
import { disconnectGoogleAccount } from "@/lib/google";
import { encryptIntegrationSecret, integrationField, integrationsReady, isIntegrationKey } from "@/lib/integrations";
import { sendMail } from "@/lib/mail";
import { createClient } from "@/lib/supabase/server";
import { BILLING_PERIODS, isListKey, STAGE_OUTCOMES } from "./lists";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_PERMISSION = "Bu işlem için izniniz yok.";

// Yetkiyi veritabanı kuralları denetler; buradaki denetimler anlaşılır hata vermek içindir.
function describe(error: { code?: string }, fallback: string) {
  if (error.code === "23505") return "Bu ad zaten var.";
  if (error.code === "42501") return NO_PERMISSION;
  return fallback;
}

function text(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

export async function createListItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const list = text(formData, "list");
  const name = text(formData, "name");
  if (!isListKey(list)) return { error: "Geçersiz liste." };
  if (!name) return { error: "Ad gerekli." };

  const supabase = await createClient();
  const table = list as "lead_stages";
  // Yeni kayıt listenin sonuna eklenir.
  const { data: last } = await supabase
    .from(table)
    .select("sort_order")
    .is("archived_at", null)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const sortOrder = (last?.sort_order ?? 0) + 10;

  const outcome = text(formData, "outcome");
  const row: { name: string; sort_order: number; outcome?: string } = { name, sort_order: sortOrder };
  if (list === "lead_stages") {
    row.outcome = STAGE_OUTCOMES.some((o) => o.value === outcome) ? outcome : "open";
  }
  const { error } = await supabase.from(table).insert(row);
  if (error) return { error: describe(error, "Eklenemedi.") };
  revalidatePath("/ayarlar/listeler");
}

export async function updateListItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const list = text(formData, "list");
  const id = text(formData, "id");
  const name = text(formData, "name");
  const sortOrder = Number.parseInt(text(formData, "sort_order"), 10);
  if (!isListKey(list) || !UUID.test(id)) return { error: "Geçersiz istek." };
  if (!name) return { error: "Ad gerekli." };
  if (!Number.isInteger(sortOrder)) return { error: "Sıra bir tam sayı olmalı." };

  const supabase = await createClient();
  // Arşivleme ayrı düğmedir; aynı formdan gelir.
  const archive = formData.get("intent") === "archive";
  const { data, error } = await supabase
    .from(list as "lead_stages")
    .update(archive ? { archived_at: new Date().toISOString() } : { name, sort_order: sortOrder })
    .eq("id", id)
    .select("id");
  if (error) return { error: describe(error, "Kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/ayarlar/listeler");
}

function serviceFields(formData: FormData) {
  const name = text(formData, "name");
  const period = text(formData, "default_billing_period");
  const vat = Number(text(formData, "default_vat_rate").replace(",", "."));
  const categoryId = text(formData, "category_id");
  if (!name) return { error: "Hizmet adı gerekli." } as const;
  if (!BILLING_PERIODS.some((p) => p.value === period)) return { error: "Dönem seçin." } as const;
  if (!Number.isFinite(vat) || vat < 0 || vat > 100) return { error: "KDV oranı 0 ile 100 arasında olmalı." } as const;
  if (categoryId && !UUID.test(categoryId)) return { error: "Geçersiz kategori." } as const;
  return {
    values: {
      name,
      description: text(formData, "description") || null,
      category_id: categoryId || null,
      default_billing_period: period,
      default_vat_rate: vat,
      is_hosting: formData.get("is_hosting") === "on",
      is_seo: formData.get("is_seo") === "on",
    },
  } as const;
}

export async function createService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = serviceFields(formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase.from("services").insert(parsed.values);
  if (error) return { error: describe(error, "Hizmet eklenemedi.") };
  revalidatePath("/ayarlar/hizmetler");
}

export async function updateService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = text(formData, "id");
  if (!UUID.test(id)) return { error: "Geçersiz istek." };

  const supabase = await createClient();
  let values;
  if (formData.get("intent") === "archive") {
    values = { archived_at: new Date().toISOString() };
  } else {
    const parsed = serviceFields(formData);
    if ("error" in parsed) return { error: parsed.error };
    values = parsed.values;
  }
  const { data, error } = await supabase.from("services").update(values).eq("id", id).select("id");
  if (error) return { error: describe(error, "Hizmet kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/ayarlar/hizmetler");
}

// Dış hizmet anahtarını kaydeder ya da kaldırır. Anahtar şifrelenip yazılır; ekranda yalnızca son dört karakteri kalır.
export async function updateIntegrationSecret(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!can(user, "settings.manage")) return { error: NO_PERMISSION };
  const key = text(formData, "key");
  if (!isIntegrationKey(key)) return { error: "Geçersiz istek." };
  const integration = integrationField(key);

  let values: { secret_cipher: string | null; hint: string | null };
  if (formData.get("intent") === "clear") {
    values = { secret_cipher: null, hint: null };
  } else {
    if (!integrationsReady()) return { error: "Sunucuda CREDENTIALS_KEY ve SUPABASE_SECRET_KEY tanımlı olmadan anahtar saklanamaz." };
    const secret = text(formData, "secret");
    if (!secret) return { error: "Anahtarı yapıştırın." };
    if (secret.length > 500 || /\s/.test(secret)) return { error: "Anahtar geçersiz görünüyor (boşluk içeriyor ya da çok uzun)." };
    if (!secret.startsWith(integration.prefix)) return { error: `Bu alana ${integration.prefix} ile başlayan anahtar girilir. Yanlış anahtarı yapıştırmış olabilirsiniz.` };
    if (!secret.endsWith(integration.suffix)) return { error: `Bu alana ${integration.suffix} ile biten değer girilir. Yanlış değeri yapıştırmış olabilirsiniz.` };
    values = { secret_cipher: encryptIntegrationSecret(key, secret), hint: secret.slice(-4) };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("integration_secrets").update(values).eq("key", key).select("id");
  if (error) return { error: describe(error, "Anahtar kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/ayarlar", "layout");
  return { success: values.secret_cipher ? "Kaydedildi." : "Kaldırıldı." };
}

// Bildirim e-postalarının gönderen adresi.
export async function updateMailFrom(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const from = text(formData, "mail_from");
  if (from && (from.length > 200 || !/^(?:[^<>@]+<[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+>|[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)$/.test(from))) {
    return { error: "Adres 'bildirim@alanadi.com' ya da 'Welistup CRM <bildirim@alanadi.com>' biçiminde olmalı." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").update({ value: from }).eq("key", "mail_from").select("id");
  if (error) return { error: describe(error, "Ayar kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/ayarlar/baglantilar");
  return { success: "Kaydedildi." };
}

// İçerik taslağında kullanılacak yapay zekâ modelini seçer (OpenRouter model adı).
export async function updateAiModel(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const model = text(formData, "model");
  if (!isModelId(model)) return { error: "Geçersiz model adı." };
  // Liste alınabiliyorsa adın gerçekten var olduğu denetlenir; alınamıyorsa ad olduğu gibi kaydedilir.
  const models = await listAiModels();
  if (models && !models.some((m) => m.id === model)) return { error: "Bu model OpenRouter listesinde yok." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").update({ value: model }).eq("key", "ai_model").select("id");
  if (error) return { error: describe(error, "Ayar kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/ayarlar/yapay-zeka");
  return { success: "Kaydedildi." };
}

// Kayıtlı anahtarı dener. OpenRouter: ücretsiz bir anahtar bilgisi isteği. Resend: deneyen kişinin kendi adresine bir e-posta.
export async function testIntegration(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!can(user, "settings.manage")) return { error: NO_PERMISSION };
  const key = text(formData, "key");
  if (!isIntegrationKey(key)) return { error: "Geçersiz istek." };
  if (key === "openrouter_api_key") {
    const result = await testAiKey();
    return result.ok ? { success: "Anahtar çalışıyor." } : { error: result.error };
  }
  if (key !== "resend_api_key") return { error: "Geçersiz istek." };
  const result = await sendMail(user.email, "Welistup CRM deneme e-postası", "Bu e-posta Ayarlar > Bağlantılar sayfasındaki denemeyle gönderildi.");
  if (result.ok) return { success: `Deneme e-postası ${user.email} adresine gönderildi.` };
  if (result.status === null) return { error: "Gönderilemedi: anahtar ya da gönderen adresi eksik, ya da Resend'e ulaşılamadı." };
  if (result.status === 401) return { error: "Resend bu anahtarı kabul etmedi." };
  if (result.status === 403) return { error: "Resend gönderen adresini kabul etmedi; alan adı Resend'de doğrulanmış olmalı." };
  return { error: `Resend hata verdi (${result.status}).` };
}

// Google bağlantısını keser: Google'daki izni geri alır, yenileme anahtarını ve hesap adresini siler.
export async function disconnectGoogle(): Promise<ActionState> {
  const user = await requireUser();
  if (!can(user, "settings.manage")) return { error: NO_PERMISSION };
  const done = await disconnectGoogleAccount();
  if (!done) return { error: "Bağlantı kesilemedi." };
  revalidatePath("/ayarlar", "layout");
  return { success: "Google bağlantısı kesildi." };
}
