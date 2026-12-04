"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import {
  dateOrNull,
  decimalOrNull,
  describeDbError,
  intOrNull,
  NO_PERMISSION,
  text,
  textOrNull,
  uuidOrNull,
} from "@/lib/forms";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

// KDV oranını ve "KDV dahil mi" bilgisini veritabanı doldurur; üretilen tip bunları zorunlu sayar.
type PriceInsert = TablesInsert<"client_service_prices">;

const PERIODS = ["monthly", "yearly", "one_time", "custom"];
const now = () => new Date().toISOString();

// --- Müşteri -----------------------------------------------------------------

function clientFields(formData: FormData) {
  const name = text(formData, "name");
  if (!name) return { error: "Müşteri adı gerekli." } as const;
  const vatText = text(formData, "default_vat_rate");
  const vat = decimalOrNull(formData, "default_vat_rate");
  if (vatText && (vat === null || vat > 100)) return { error: "KDV oranı 0 ile 100 arasında olmalı." } as const;
  return {
    values: {
      name,
      legal_name: textOrNull(formData, "legal_name"),
      tax_office: textOrNull(formData, "tax_office"),
      tax_number: textOrNull(formData, "tax_number"),
      client_type_id: uuidOrNull(formData, "client_type_id"),
      client_source_id: uuidOrNull(formData, "client_source_id"),
      owner_id: uuidOrNull(formData, "owner_id"),
      email: textOrNull(formData, "email"),
      phone: textOrNull(formData, "phone"),
      address: textOrNull(formData, "address"),
      notes: textOrNull(formData, "notes"),
      default_vat_rate: vat,
      level: ["A", "B", "C"].includes(text(formData, "level")) ? text(formData, "level") : null,
      sector: textOrNull(formData, "sector"),
    },
  } as const;
}

export async function createClientRecord(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = clientFields(formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const { data, error } = await supabase.from("clients").insert(parsed.values).select("id").single();
  if (error) return { error: describeDbError(error, "Müşteri eklenemedi.") };
  revalidatePath("/musteriler");
  redirect(`/musteriler/${data.id}`);
}

export async function updateClientRecord(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };

  const supabase = await createClient();
  if (formData.get("intent") === "archive") {
    const { data, error } = await supabase.from("clients").update({ archived_at: now() }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Müşteri arşivlenemedi.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    revalidatePath("/musteriler");
    redirect("/musteriler");
  }

  const parsed = clientFields(formData);
  if ("error" in parsed) return { error: parsed.error };
  const { data, error } = await supabase.from("clients").update(parsed.values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Müşteri kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/musteriler/${id}`);
}

// --- Yetkili -----------------------------------------------------------------

function contactFields(formData: FormData) {
  const fullName = text(formData, "full_name");
  if (!fullName) return { error: "Yetkilinin adı gerekli." } as const;
  return {
    values: {
      full_name: fullName,
      title: textOrNull(formData, "title"),
      email: textOrNull(formData, "email"),
      phone: textOrNull(formData, "phone"),
      is_primary: formData.get("is_primary") === "on",
    },
  } as const;
}

export async function addContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  if (!clientId) return { error: "Geçersiz istek." };
  const parsed = contactFields(formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase.from("client_contacts").insert({ client_id: clientId, ...parsed.values });
  if (error) return { error: describeDbError(error, "Yetkili eklenemedi.") };
  revalidatePath(`/musteriler/${clientId}`);
}

export async function updateContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const clientId = uuidOrNull(formData, "client_id");
  if (!id || !clientId) return { error: "Geçersiz istek." };

  let values;
  if (formData.get("intent") === "archive") {
    values = { archived_at: now() };
  } else {
    const parsed = contactFields(formData);
    if ("error" in parsed) return { error: parsed.error };
    values = parsed.values;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("client_contacts").update(values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Yetkili kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/musteriler/${clientId}`);
}

// --- Hizmet ------------------------------------------------------------------

function serviceFields(formData: FormData) {
  const startDate = dateOrNull(formData, "start_date");
  const endDate = dateOrNull(formData, "end_date");
  const period = text(formData, "billing_period");
  const months = intOrNull(formData, "period_months");
  if (!startDate) return { error: "Başlangıç tarihi gerekli." } as const;
  if (endDate && endDate < startDate) return { error: "Bitiş tarihi başlangıçtan önce olamaz." } as const;
  if (!PERIODS.includes(period)) return { error: "Dönem seçin." } as const;
  if (period === "custom" && !months) return { error: "Özel dönem için ay sayısı girin." } as const;
  const dueText = text(formData, "payment_due_days");
  const dueDays = dueText ? intOrNull(formData, "payment_due_days") : 0;
  if (dueDays === null || dueDays > 365) return { error: "Ödeme vadesi 0 ile 365 gün arasında olmalı." } as const;
  const reportText = text(formData, "report_day");
  const reportDay = reportText ? intOrNull(formData, "report_day") : null;
  if (reportText && (reportDay === null || reportDay < 1 || reportDay > 28)) {
    return { error: "Rapor günü 1 ile 28 arasında olmalı." } as const;
  }
  return {
    values: {
      name: textOrNull(formData, "name"),
      start_date: startDate,
      end_date: endDate,
      billing_period: period,
      period_months: period === "custom" ? months : null,
      owner_id: uuidOrNull(formData, "owner_id"),
      notes: textOrNull(formData, "notes"),
      payment_due_days: dueDays,
      bills_at: text(formData, "bills_at") === "period_end" ? "period_end" : "period_start",
      is_white_label: formData.get("is_white_label") === "on",
      report_required: formData.get("report_required") === "on",
      report_day: reportDay,
    },
  } as const;
}

export async function addClientService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  const serviceId = uuidOrNull(formData, "service_id");
  if (!clientId) return { error: "Geçersiz istek." };
  if (!serviceId) return { error: "Katalogdan bir hizmet seçin." };
  const parsed = serviceFields(formData);
  if ("error" in parsed) return { error: parsed.error };

  const amountText = text(formData, "amount");
  const amount = decimalOrNull(formData, "amount");
  if (amountText && amount === null) return { error: "Tutar geçersiz." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_services")
    .insert({ client_id: clientId, service_id: serviceId, ...parsed.values })
    .select("id")
    .single();
  if (error) return { error: describeDbError(error, "Hizmet eklenemedi.") };

  // Tutar girildiyse ilk fiyat satırı hizmetin başlangıç tarihiyle açılır.
  if (amount !== null) {
    const { error: priceError } = await supabase.from("client_service_prices").insert({
      client_service_id: data.id,
      valid_from: parsed.values.start_date,
      amount,
      account_kind: text(formData, "account_kind") === "uninvoiced" ? "uninvoiced" : "invoiced",
    } as PriceInsert);
    if (priceError) {
      revalidatePath(`/musteriler/${clientId}`);
      return { error: `Hizmet eklendi ama fiyat girilemedi: ${describeDbError(priceError, "bilinmeyen hata")}` };
    }
  }
  revalidatePath(`/musteriler/${clientId}`);
  redirect(`/musteriler/${clientId}/hizmetler/${data.id}`);
}

export async function updateClientService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const clientId = uuidOrNull(formData, "client_id");
  if (!id || !clientId) return { error: "Geçersiz istek." };

  const supabase = await createClient();
  if (formData.get("intent") === "archive") {
    const { data, error } = await supabase.from("client_services").update({ archived_at: now() }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Hizmet arşivlenemedi.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    revalidatePath(`/musteriler/${clientId}`);
    redirect(`/musteriler/${clientId}`);
  }

  const parsed = serviceFields(formData);
  if ("error" in parsed) return { error: parsed.error };
  const { data, error } = await supabase.from("client_services").update(parsed.values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Hizmet kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/musteriler/${clientId}/hizmetler/${id}`);
}

function servicePath(formData: FormData) {
  const clientId = uuidOrNull(formData, "client_id");
  const serviceId = uuidOrNull(formData, "client_service_id");
  return clientId && serviceId ? { serviceId, path: `/musteriler/${clientId}/hizmetler/${serviceId}` } : null;
}

// --- Fiyat -------------------------------------------------------------------

export async function addPrice(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = servicePath(formData);
  if (!target) return { error: "Geçersiz istek." };
  const validFrom = dateOrNull(formData, "valid_from");
  const amount = decimalOrNull(formData, "amount");
  if (!validFrom) return { error: "Geçerlilik tarihi gerekli." };
  if (amount === null) return { error: "Tutar geçersiz." };
  const accountKind = text(formData, "account_kind") === "uninvoiced" ? "uninvoiced" : "invoiced";
  const vatText = text(formData, "vat_rate");
  const vat = decimalOrNull(formData, "vat_rate");
  if (vatText && (vat === null || vat > 100)) return { error: "KDV oranı 0 ile 100 arasında olmalı." };

  const supabase = await createClient();
  const { error } = await supabase.from("client_service_prices").insert({
    client_service_id: target.serviceId,
    valid_from: validFrom,
    amount,
    account_kind: accountKind,
    // Boş bırakılan oranı veritabanı müşteriden ya da katalogdan alır.
    ...(vat !== null && accountKind === "invoiced" ? { vat_rate: vat } : {}),
  } as PriceInsert);
  if (error) {
    return {
      error: error.code === "23505" ? "Bu tarihte zaten bir fiyat var." : describeDbError(error, "Fiyat girilemedi."),
    };
  }
  revalidatePath(target.path);
}

export async function archivePrice(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = servicePath(formData);
  const id = uuidOrNull(formData, "id");
  if (!target || !id) return { error: "Geçersiz istek." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("client_service_prices").update({ archived_at: now() }).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Fiyat kaldırılamadı.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(target.path);
}

// --- Ekip --------------------------------------------------------------------

export async function addMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = servicePath(formData);
  const profileId = uuidOrNull(formData, "profile_id");
  if (!target) return { error: "Geçersiz istek." };
  if (!profileId) return { error: "Bir kişi seçin." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_service_members")
    .insert({ client_service_id: target.serviceId, profile_id: profileId });
  if (error) {
    return { error: error.code === "23505" ? "Bu kişi zaten ekipte." : describeDbError(error, "Kişi eklenemedi.") };
  }
  revalidatePath(target.path);
}

export async function removeMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = servicePath(formData);
  const id = uuidOrNull(formData, "id");
  if (!target || !id) return { error: "Geçersiz istek." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("client_service_members").delete().eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Kişi çıkarılamadı.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(target.path);
}

// --- Durdurma ----------------------------------------------------------------

export async function addPause(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = servicePath(formData);
  const pausedFrom = dateOrNull(formData, "paused_from");
  const resumedOn = dateOrNull(formData, "resumed_on");
  if (!target) return { error: "Geçersiz istek." };
  if (!pausedFrom) return { error: "Durdurma tarihi gerekli." };
  if (resumedOn && resumedOn <= pausedFrom) return { error: "Yeniden başlama tarihi durdurmadan sonra olmalı." };

  const supabase = await createClient();
  const { error } = await supabase.from("client_service_pauses").insert({
    client_service_id: target.serviceId,
    paused_from: pausedFrom,
    resumed_on: resumedOn,
    reason: textOrNull(formData, "reason"),
  });
  if (error) return { error: describeDbError(error, "Durdurma kaydedilemedi.") };
  revalidatePath(target.path);
}

export async function updatePause(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = servicePath(formData);
  const id = uuidOrNull(formData, "id");
  if (!target || !id) return { error: "Geçersiz istek." };

  let values;
  if (formData.get("intent") === "archive") {
    values = { archived_at: now() };
  } else {
    const resumedOn = dateOrNull(formData, "resumed_on");
    if (!resumedOn) return { error: "Yeniden başlama tarihi gerekli." };
    values = { resumed_on: resumedOn };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("client_service_pauses").update(values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Durdurma kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(target.path);
}

// --- Hosting -----------------------------------------------------------------

export async function saveHosting(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = servicePath(formData);
  const domain = text(formData, "domain");
  if (!target) return { error: "Geçersiz istek." };
  if (!domain) return { error: "Alan adı gerekli." };
  const values = {
    domain,
    provider: textOrNull(formData, "provider"),
    renewal_date: dateOrNull(formData, "renewal_date"),
    notes: textOrNull(formData, "notes"),
  };

  const supabase = await createClient();
  const id = uuidOrNull(formData, "id");
  const { error } = id
    ? await supabase.from("hosting_details").update(values).eq("id", id)
    : await supabase.from("hosting_details").insert({ client_service_id: target.serviceId, ...values });
  if (error) return { error: describeDbError(error, "Hosting bilgisi kaydedilemedi.") };
  revalidatePath(target.path);
  revalidatePath("/hosting");
}

// Yenileme tarihini bir yıl ileri alır. Tarih veritabanından okunur; istemciden alınmaz.
export async function renewHosting(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data: row, error: readError } = await supabase.from("hosting_details").select("renewal_date").eq("id", id).maybeSingle();
  if (readError) return { error: describeDbError(readError, "Hosting kaydı okunamadı.") };
  if (!row?.renewal_date) return { error: "Önce yenileme tarihi girin." };
  const [year, rest] = [Number(row.renewal_date.slice(0, 4)), row.renewal_date.slice(4)];
  // 29 Şubat bir sonraki yıl 28 Şubat olur.
  const next = `${year + 1}${rest === "-02-29" ? "-02-28" : rest}`;
  const { data: updated, error } = await supabase
    .from("hosting_details")
    .update({ renewal_date: next })
    .eq("id", id)
    .eq("renewal_date", row.renewal_date)
    .select("id");
  if (error) return { error: describeDbError(error, "Yenileme tarihi değiştirilemedi.") };
  if (!updated?.length) return { error: "Yenileme tarihi değiştirilemedi; izniniz olmayabilir." };
  revalidatePath("/hosting");
  return { success: "Yenileme tarihi bir yıl ileri alındı." };
}

// --- Görüşme kaydı -----------------------------------------------------------

const INTERACTION_KINDS = ["meeting", "call", "email", "other"];

export async function addInteraction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  const date = dateOrNull(formData, "occurred_on");
  const summary = text(formData, "summary");
  const kind = text(formData, "kind");
  if (!clientId) return { error: "Geçersiz istek." };
  if (!date) return { error: "Tarih gerekli." };
  if (!summary) return { error: "Ne konuşulduğunu yazın." };
  const supabase = await createClient();
  const { error } = await supabase.from("client_interactions").insert({
    client_id: clientId,
    kind: INTERACTION_KINDS.includes(kind) ? kind : "meeting",
    occurred_on: date,
    profile_id: uuidOrNull(formData, "profile_id") ?? user.id,
    summary,
    next_step: textOrNull(formData, "next_step"),
  });
  if (error) return { error: describeDbError(error, "Görüşme kaydedilemedi.") };

  // Sonraki adım için tarih verildiyse görüşen kişiye hatırlatma kurulur.
  const followUp = dateOrNull(formData, "follow_up_on");
  const nextStep = textOrNull(formData, "next_step");
  if (followUp) {
    const { error: reminderError } = await supabase.from("reminders").insert({
      profile_id: uuidOrNull(formData, "profile_id") ?? user.id,
      client_id: clientId,
      remind_on: followUp,
      note: nextStep ?? `Görüşme sonrası takip: ${summary.slice(0, 120)}`,
    });
    if (reminderError) {
      revalidatePath(`/musteriler/${clientId}`);
      return { error: `Görüşme kaydedildi ama hatırlatma kurulamadı: ${describeDbError(reminderError, "bilinmeyen hata")}` };
    }
  }
  revalidatePath(`/musteriler/${clientId}`);
  revalidatePath("/", "layout");
  return { success: followUp ? "Görüşme kaydedildi, hatırlatma kuruldu." : "Görüşme kaydedildi." };
}

export async function archiveInteraction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const clientId = uuidOrNull(formData, "client_id");
  if (!id || !clientId) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("client_interactions").update({ archived_at: now() }).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Görüşme kaldırılamadı.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/musteriler/${clientId}`);
}
