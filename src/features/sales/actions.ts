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
import type { TablesInsert, TablesUpdate } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

const PERIODS = ["monthly", "yearly", "one_time", "custom"];
const KINDS = ["note", "call", "meeting", "email"];
const now = () => new Date().toISOString();
type Db = Awaited<ReturnType<typeof createClient>>;
// Belge numarasını ve sürüm numarasını veritabanı verir; üretilen tip bunları zorunlu sayar.
type OfferInsert = TablesInsert<"offers">;
type RevisionInsert = TablesInsert<"offer_revisions">;
type ProformaInsert = TablesInsert<"proformas">;

// --- Lead --------------------------------------------------------------------

function leadFields(formData: FormData) {
  const name = text(formData, "name");
  if (!name) return { error: "Lead adı gerekli." } as const;
  return {
    values: {
      name,
      contact_name: textOrNull(formData, "contact_name"),
      email: textOrNull(formData, "email"),
      phone: textOrNull(formData, "phone"),
      source_id: uuidOrNull(formData, "source_id"),
      owner_id: uuidOrNull(formData, "owner_id"),
      client_id: uuidOrNull(formData, "client_id"),
      notes: textOrNull(formData, "notes"),
    },
  } as const;
}

export async function createLead(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = leadFields(formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createClient();
  let stageId = uuidOrNull(formData, "stage_id");
  if (!stageId) {
    // Aşama seçilmediyse ilk açık aşama.
    const { data: stage } = await supabase
      .from("lead_stages")
      .select("id")
      .is("archived_at", null)
      .eq("outcome", "open")
      .order("sort_order")
      .limit(1)
      .maybeSingle();
    stageId = stage?.id ?? null;
  }
  if (!stageId) return { error: "Önce ayarlardan bir lead aşaması ekleyin." };

  const { data, error } = await supabase.from("leads").insert({ ...parsed.values, stage_id: stageId }).select("id").single();
  if (error) return { error: describeDbError(error, "Lead eklenemedi.") };
  revalidatePath("/satis");
  redirect(`/satis/${data.id}`);
}

export async function updateLead(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };

  const supabase = await createClient();
  if (formData.get("intent") === "archive") {
    const { data, error } = await supabase.from("leads").update({ archived_at: now() }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Lead arşivlenemedi.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    revalidatePath("/satis");
    redirect("/satis");
  }
  const parsed = leadFields(formData);
  if ("error" in parsed) return { error: parsed.error };
  const stageId = uuidOrNull(formData, "stage_id");
  const { data, error } = await supabase
    .from("leads")
    .update(stageId ? { ...parsed.values, stage_id: stageId } : parsed.values)
    .eq("id", id)
    .select("id");
  if (error) return { error: describeDbError(error, "Lead kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/satis");
  revalidatePath(`/satis/${id}`);
}

export async function moveLead(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const stageId = uuidOrNull(formData, "stage_id");
  if (!id || !stageId) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("leads").update({ stage_id: stageId }).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Aşama değiştirilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/satis");
}

export async function addActivity(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const leadId = uuidOrNull(formData, "lead_id");
  const body = text(formData, "body");
  const kind = text(formData, "kind");
  if (!leadId) return { error: "Geçersiz istek." };
  if (!body) return { error: "Not boş olamaz." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("lead_activities")
    .insert({ lead_id: leadId, body, kind: KINDS.includes(kind) ? kind : "note" });
  if (error) return { error: describeDbError(error, "Kayıt eklenemedi.") };
  revalidatePath(`/satis/${leadId}`);
}

export async function archiveActivity(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const leadId = uuidOrNull(formData, "lead_id");
  if (!id || !leadId) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("lead_activities").update({ archived_at: now() }).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Kayıt kaldırılamadı.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/satis/${leadId}`);
}

export async function addLeadService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const leadId = uuidOrNull(formData, "lead_id");
  const serviceId = uuidOrNull(formData, "service_id");
  if (!leadId) return { error: "Geçersiz istek." };
  if (!serviceId) return { error: "Bir hizmet seçin." };
  const supabase = await createClient();
  const { error } = await supabase.from("lead_services").insert({ lead_id: leadId, service_id: serviceId });
  if (error) return { error: describeDbError(error, "Hizmet eklenemedi.") };
  revalidatePath(`/satis/${leadId}`);
}

export async function removeLeadService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const leadId = uuidOrNull(formData, "lead_id");
  if (!id || !leadId) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("lead_services").delete().eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Hizmet çıkarılamadı.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/satis/${leadId}`);
}

// --- Teklif ------------------------------------------------------------------

export async function createOffer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const title = text(formData, "title");
  const clientId = uuidOrNull(formData, "client_id");
  const leadId = uuidOrNull(formData, "lead_id");
  if (!title) return { error: "Teklif başlığı gerekli." };
  if (!clientId && !leadId) return { error: "Bir müşteri ya da lead seçin." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("offers")
    .insert({ title, client_id: clientId, lead_id: leadId, owner_id: uuidOrNull(formData, "owner_id") ?? user.id } as OfferInsert)
    .select("id")
    .single();
  if (error) return { error: describeDbError(error, "Teklif oluşturulamadı.") };
  // Her teklif ilk sürümüyle açılır.
  const { error: revisionError } = await supabase.from("offer_revisions").insert({ offer_id: data.id } as RevisionInsert);
  if (revisionError) return { error: describeDbError(revisionError, "Teklif açıldı ama ilk sürüm oluşturulamadı.") };
  revalidatePath("/teklifler");
  redirect(`/teklifler/${data.id}`);
}

export async function updateOffer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const intent = formData.get("intent");
  const supabase = await createClient();

  let values;
  if (intent === "archive") {
    values = { archived_at: now() };
  } else if (intent === "lose") {
    values = { lost_at: now(), lost_reason: textOrNull(formData, "lost_reason") };
  } else {
    const title = text(formData, "title");
    if (!title) return { error: "Teklif başlığı gerekli." };
    values = { title, notes: textOrNull(formData, "notes"), owner_id: uuidOrNull(formData, "owner_id") };
  }
  const { data, error } = await supabase.from("offers").update(values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Teklif kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/teklifler");
  if (intent === "archive") redirect("/teklifler");
  revalidatePath(`/teklifler/${id}`);
}

// Kalemde KDV oranı boşsa: müşterinin özel oranı, yoksa hizmetin katalog oranı, o da yoksa %20.
async function defaultVatRate(supabase: Db, offerId: string, serviceId: string | null) {
  const { data: offer } = await supabase
    .from("offers")
    .select("clients(default_vat_rate), leads(clients(default_vat_rate))")
    .eq("id", offerId)
    .maybeSingle();
  const clientRate = offer?.clients?.default_vat_rate ?? offer?.leads?.clients?.default_vat_rate ?? null;
  if (clientRate !== null) return clientRate;
  if (serviceId) {
    const { data: service } = await supabase.from("services").select("default_vat_rate").eq("id", serviceId).maybeSingle();
    if (service) return service.default_vat_rate;
  }
  return 20;
}

function itemFields(formData: FormData) {
  const description = text(formData, "description");
  const quantity = decimalOrNull(formData, "quantity") ?? 1;
  const unitAmount = decimalOrNull(formData, "unit_amount");
  const vatText = text(formData, "vat_rate");
  const vat = decimalOrNull(formData, "vat_rate");
  if (unitAmount === null) return { error: "Birim tutar geçersiz." } as const;
  if (quantity <= 0) return { error: "Adet sıfırdan büyük olmalı." } as const;
  if (vatText && (vat === null || vat > 100)) return { error: "KDV oranı 0 ile 100 arasında olmalı." } as const;
  return { description, quantity, unitAmount, vat } as const;
}

export async function addOfferItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const offerId = uuidOrNull(formData, "offer_id");
  const revisionId = uuidOrNull(formData, "revision_id");
  if (!offerId || !revisionId) return { error: "Geçersiz istek." };
  const parsed = itemFields(formData);
  if ("error" in parsed) return { error: parsed.error };
  const serviceId = uuidOrNull(formData, "service_id");
  const period = text(formData, "billing_period");
  const months = intOrNull(formData, "period_months");
  if (!PERIODS.includes(period)) return { error: "Dönem seçin." };
  if (period === "custom" && !months) return { error: "Özel dönem için ay sayısı girin." };

  const supabase = await createClient();
  let description = parsed.description;
  if (!description && serviceId) {
    const { data: service } = await supabase.from("services").select("name").eq("id", serviceId).maybeSingle();
    description = service?.name ?? "";
  }
  if (!description) return { error: "Bir hizmet seçin ya da açıklama yazın." };

  const { data: last } = await supabase
    .from("offer_revision_items")
    .select("sort_order")
    .eq("revision_id", revisionId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("offer_revision_items").insert({
    revision_id: revisionId,
    service_id: serviceId,
    description,
    quantity: parsed.quantity,
    unit_amount: parsed.unitAmount,
    vat_rate: parsed.vat ?? (await defaultVatRate(supabase, offerId, serviceId)),
    billing_period: period,
    period_months: period === "custom" ? months : null,
    sort_order: (last?.sort_order ?? 0) + 10,
  });
  if (error) return { error: describeDbError(error, "Kalem eklenemedi.") };
  revalidatePath(`/teklifler/${offerId}`);
}

export async function removeOfferItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const offerId = uuidOrNull(formData, "offer_id");
  const id = uuidOrNull(formData, "id");
  if (!offerId || !id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("offer_revision_items").delete().eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Kalem silinemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/teklifler/${offerId}`);
}

export async function updateRevision(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const offerId = uuidOrNull(formData, "offer_id");
  const revisionId = uuidOrNull(formData, "revision_id");
  if (!offerId || !revisionId) return { error: "Geçersiz istek." };
  const supabase = await createClient();

  const values: { valid_until: string | null; notes: string | null; sent_at?: string } = {
    valid_until: dateOrNull(formData, "valid_until"),
    notes: textOrNull(formData, "notes"),
  };
  if (formData.get("intent") === "send") {
    const { count } = await supabase
      .from("offer_revision_items")
      .select("id", { count: "exact", head: true })
      .eq("revision_id", revisionId);
    if (!count) return { error: "Kalemi olmayan teklif gönderilmiş sayılamaz." };
    // Gönderilen sürüm kilitlenir; değişiklik için yeni sürüm açılır.
    values.sent_at = now();
  }
  const { data, error } = await supabase.from("offer_revisions").update(values).eq("id", revisionId).select("id");
  if (error) return { error: describeDbError(error, "Sürüm kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/teklifler");
  revalidatePath(`/teklifler/${offerId}`);
}

export async function newRevision(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const offerId = uuidOrNull(formData, "offer_id");
  const fromId = uuidOrNull(formData, "revision_id");
  if (!offerId || !fromId) return { error: "Geçersiz istek." };
  const supabase = await createClient();

  const { data: source, error: sourceError } = await supabase
    .from("offer_revisions")
    .select("valid_until, offer_revision_items(*)")
    .eq("id", fromId)
    .eq("offer_id", offerId)
    .maybeSingle();
  if (sourceError || !source) return { error: "Kaynak sürüm bulunamadı." };

  const { data: revision, error } = await supabase
    .from("offer_revisions")
    .insert({ offer_id: offerId, valid_until: source.valid_until } as RevisionInsert)
    .select("id")
    .single();
  if (error) return { error: describeDbError(error, "Yeni sürüm açılamadı.") };

  if (source.offer_revision_items.length > 0) {
    const { error: copyError } = await supabase.from("offer_revision_items").insert(
      source.offer_revision_items.map((item) => ({
        revision_id: revision.id,
        service_id: item.service_id,
        description: item.description,
        quantity: item.quantity,
        unit_amount: item.unit_amount,
        vat_rate: item.vat_rate,
        currency: item.currency,
        billing_period: item.billing_period,
        period_months: item.period_months,
        sort_order: item.sort_order,
      })),
    );
    if (copyError) return { error: describeDbError(copyError, "Sürüm açıldı ama kalemler kopyalanamadı.") };
  }
  revalidatePath(`/teklifler/${offerId}`);
}

export async function winOffer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const offerId = uuidOrNull(formData, "offer_id");
  const revisionId = uuidOrNull(formData, "revision_id");
  const startDate = dateOrNull(formData, "start_date");
  if (!offerId || !revisionId) return { error: "Geçersiz istek." };
  if (!startDate) return { error: "Hizmetlerin başlangıç tarihini girin." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_offer", {
    p_offer_id: offerId,
    p_revision_id: revisionId,
    p_start_date: startDate,
  });
  if (error) return { error: describeDbError(error, "Teklif müşteriye çevrilemedi.") };
  const result = data as { client_id?: string } | null;
  revalidatePath("/teklifler");
  revalidatePath("/musteriler");
  revalidatePath("/satis");
  if (result?.client_id) redirect(`/musteriler/${result.client_id}`);
  revalidatePath(`/teklifler/${offerId}`);
}

// --- Proforma ----------------------------------------------------------------

export async function createProforma(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const offerId = uuidOrNull(formData, "offer_id");
  const revisionId = uuidOrNull(formData, "revision_id");
  let clientId = uuidOrNull(formData, "client_id");
  let recipient = text(formData, "recipient_name");
  let taxOffice: string | null = null;
  let taxNumber: string | null = null;
  let address: string | null = null;

  if (offerId) {
    const { data: offer } = await supabase.from("offers").select("client_id, leads(name, client_id)").eq("id", offerId).maybeSingle();
    clientId = offer?.client_id ?? offer?.leads?.client_id ?? null;
    recipient = recipient || offer?.leads?.name || "";
  }
  if (clientId) {
    const { data: client } = await supabase
      .from("clients")
      .select("name, legal_name, tax_office, tax_number, address")
      .eq("id", clientId)
      .maybeSingle();
    if (client) {
      recipient = client.legal_name ?? client.name;
      taxOffice = client.tax_office;
      taxNumber = client.tax_number;
      address = client.address;
    }
  }
  if (!recipient) return { error: "Alıcı adı gerekli." };

  const { data, error } = await supabase
    .from("proformas")
    .insert({
      offer_id: offerId,
      client_id: clientId,
      recipient_name: recipient,
      recipient_tax_office: taxOffice,
      recipient_tax_number: taxNumber,
      recipient_address: address,
    } as ProformaInsert)
    .select("id")
    .single();
  if (error) return { error: describeDbError(error, "Proforma oluşturulamadı.") };

  if (revisionId) {
    const { data: items } = await supabase
      .from("offer_revision_items")
      .select("description, quantity, unit_amount, vat_rate, sort_order")
      .eq("revision_id", revisionId);
    if (items && items.length > 0) {
      const { error: copyError } = await supabase
        .from("proforma_items")
        .insert(items.map((item) => ({ ...item, proforma_id: data.id })));
      if (copyError) return { error: describeDbError(copyError, "Proforma açıldı ama kalemler kopyalanamadı.") };
    }
  }
  revalidatePath("/proformalar");
  redirect(`/proformalar/${data.id}`);
}

export async function updateProforma(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const intent = formData.get("intent");
  const supabase = await createClient();

  if (intent === "archive") {
    const { data, error } = await supabase.from("proformas").update({ archived_at: now() }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Proforma arşivlenemedi.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    revalidatePath("/proformalar");
    redirect("/proformalar");
  }

  const recipient = text(formData, "recipient_name");
  const issueDate = dateOrNull(formData, "issue_date");
  if (!recipient) return { error: "Alıcı adı gerekli." };
  if (!issueDate) return { error: "Belge tarihi gerekli." };
  const values: TablesUpdate<"proformas"> = {
    recipient_name: recipient,
    recipient_tax_office: textOrNull(formData, "recipient_tax_office"),
    recipient_tax_number: textOrNull(formData, "recipient_tax_number"),
    recipient_address: textOrNull(formData, "recipient_address"),
    issue_date: issueDate,
    notes: textOrNull(formData, "notes"),
  };
  if (intent === "issue") {
    const { count } = await supabase.from("proforma_items").select("id", { count: "exact", head: true }).eq("proforma_id", id);
    if (!count) return { error: "Kalemi olmayan proforma kesilemez." };
    // Kesilen proforma kilitlenir.
    values.issued_at = now();
  }
  const { data, error } = await supabase.from("proformas").update(values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Proforma kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/proformalar");
  revalidatePath(`/proformalar/${id}`);
}

export async function addProformaItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const proformaId = uuidOrNull(formData, "proforma_id");
  if (!proformaId) return { error: "Geçersiz istek." };
  const parsed = itemFields(formData);
  if ("error" in parsed) return { error: parsed.error };
  if (!parsed.description) return { error: "Açıklama gerekli." };

  const supabase = await createClient();
  let vat = parsed.vat;
  if (vat === null) {
    const { data: proforma } = await supabase.from("proformas").select("clients(default_vat_rate)").eq("id", proformaId).maybeSingle();
    vat = proforma?.clients?.default_vat_rate ?? 20;
  }
  const { data: last } = await supabase
    .from("proforma_items")
    .select("sort_order")
    .eq("proforma_id", proformaId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("proforma_items").insert({
    proforma_id: proformaId,
    description: parsed.description,
    quantity: parsed.quantity,
    unit_amount: parsed.unitAmount,
    vat_rate: vat,
    sort_order: (last?.sort_order ?? 0) + 10,
  });
  if (error) return { error: describeDbError(error, "Kalem eklenemedi.") };
  revalidatePath(`/proformalar/${proformaId}`);
}

export async function removeProformaItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const proformaId = uuidOrNull(formData, "proforma_id");
  const id = uuidOrNull(formData, "id");
  if (!proformaId || !id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("proforma_items").delete().eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Kalem silinemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/proformalar/${proformaId}`);
}
