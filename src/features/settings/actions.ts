"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { AI_MODELS } from "@/lib/ai-content";
import { requireUser } from "@/lib/auth/current-user";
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

// İçerik taslağında kullanılacak yapay zekâ modelini seçer.
export async function updateAiModel(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const model = text(formData, "model");
  if (!AI_MODELS.some((m) => m.value === model)) return { error: "Geçersiz model." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").update({ value: model }).eq("key", "ai_model").select("id");
  if (error) return { error: describe(error, "Ayar kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/ayarlar/yapay-zeka");
  return { success: "Kaydedildi." };
}
