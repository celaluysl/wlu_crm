"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { dateOrNull, decimalOrNull, describeDbError, NO_PERMISSION, text, textOrNull, uuidOrNull } from "@/lib/forms";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

const now = () => new Date().toISOString();
const PAGES = ["/kasa", "/alacaklar", "/tahsilatlar", "/giderler"];
function refresh() {
  for (const page of PAGES) revalidatePath(page);
}

// Hesap türünü, KDV tutarını ve toplamı veritabanı doldurur; üretilen tip bunları zorunlu sayar.
type PaymentInsert = TablesInsert<"payments">;
type ExpenseInsert = TablesInsert<"expenses">;
type IncomeInsert = TablesInsert<"other_incomes">;
type AllocationInsert = TablesInsert<"payment_allocations">;

// --- Kasa ve transfer --------------------------------------------------------

export async function createAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const name = text(formData, "name");
  const kind = text(formData, "kind");
  if (!name) return { error: "Kasa adı gerekli." };
  if (!["bank", "cash", "card"].includes(kind)) return { error: "Kasa türünü seçin." };
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").insert({
    name,
    kind,
    account_kind: text(formData, "account_kind") === "uninvoiced" ? "uninvoiced" : "invoiced",
    notes: textOrNull(formData, "notes"),
  });
  if (error) return { error: error.code === "23505" ? "Bu adla bir kasa zaten var." : describeDbError(error, "Kasa açılamadı.") };
  refresh();
}

export async function setAccountActive(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounts")
    .update({ is_active: formData.get("active") === "true" })
    .eq("id", id)
    .select("id");
  if (error) return { error: describeDbError(error, "Kasa güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh();
}

export async function createTransfer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const from = uuidOrNull(formData, "from_account_id");
  const to = uuidOrNull(formData, "to_account_id");
  const date = dateOrNull(formData, "transfer_date");
  const amount = decimalOrNull(formData, "amount");
  if (!from || !to) return { error: "İki kasayı da seçin." };
  if (from === to) return { error: "Kasa kendine transfer yapamaz." };
  if (!date) return { error: "Tarih gerekli." };
  if (!amount) return { error: "Tutar geçersiz." };
  const supabase = await createClient();
  const { error } = await supabase.from("transfers").insert({
    from_account_id: from,
    to_account_id: to,
    transfer_date: date,
    amount,
    description: textOrNull(formData, "description"),
  });
  if (error) return { error: describeDbError(error, "Transfer yapılamadı.") };
  refresh();
}

// --- Alacak ------------------------------------------------------------------

export async function generateReceivables(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const month = text(formData, "month");
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("generate_receivables", { p_month: `${month}-01` });
  if (error) return { error: describeDbError(error, "Alacaklar üretilemedi.") };
  const result = data as { created: number; skipped_no_price: number; skipped_paused: number };
  refresh();
  const parts = [`${result.created} alacak üretildi`];
  if (result.skipped_no_price) parts.push(`${result.skipped_no_price} hizmet fiyatı olmadığı için atlandı`);
  if (result.skipped_paused) parts.push(`${result.skipped_paused} hizmet durdurulmuş olduğu için atlandı`);
  return { success: `${parts.join(", ")}.` };
}

export async function createReceivable(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  const dueDate = dateOrNull(formData, "due_date");
  const net = decimalOrNull(formData, "net_amount");
  const month = text(formData, "month");
  const kind = text(formData, "account_kind") === "uninvoiced" ? "uninvoiced" : "invoiced";
  if (!clientId) return { error: "Müşteri seçin." };
  if (!dueDate) return { error: "Vade tarihi gerekli." };
  if (net === null) return { error: "Tutar geçersiz." };
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };

  const supabase = await createClient();
  let vat = decimalOrNull(formData, "vat_rate");
  if (kind === "uninvoiced") vat = 0;
  if (vat === null) {
    // Oran boşsa müşterinin özel oranı, yoksa %20.
    const { data: client } = await supabase.from("clients").select("default_vat_rate").eq("id", clientId).maybeSingle();
    vat = client?.default_vat_rate ?? 20;
  }
  if (vat > 100) return { error: "KDV oranı 0 ile 100 arasında olmalı." };
  const { error } = await supabase.from("receivables").insert({
    client_id: clientId,
    period_month: `${month}-01`,
    due_date: dueDate,
    account_kind: kind,
    net_amount: net,
    vat_rate: vat,
    description: textOrNull(formData, "description"),
  });
  if (error) return { error: describeDbError(error, "Alacak girilemedi.") };
  refresh();
}

export async function updateReceivable(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const intent = formData.get("intent");
  const supabase = await createClient();

  if (intent === "convert") {
    const { error } = await supabase.rpc("convert_receivable_kind", { p_receivable_id: id });
    if (error) return { error: describeDbError(error, "Hesap türü çevrilemedi.") };
    refresh();
    return;
  }
  if (intent === "invoice") {
    const number = text(formData, "invoice_number");
    const clientId = uuidOrNull(formData, "client_id");
    const issueDate = dateOrNull(formData, "issue_date");
    if (!number || !clientId || !issueDate) return { error: "Fatura numarası ve tarihi gerekli." };
    // Aynı numaralı fatura varsa alacak ona eklenir (bir fatura birden çok alacağı karşılayabilir).
    let { data: invoice } = await supabase
      .from("invoices")
      .select("id")
      .eq("number", number)
      .is("cancelled_at", null)
      .maybeSingle();
    if (!invoice) {
      const created = await supabase
        .from("invoices")
        .insert({ client_id: clientId, number, issue_date: issueDate })
        .select("id")
        .single();
      if (created.error) return { error: describeDbError(created.error, "Fatura kaydedilemedi.") };
      invoice = created.data;
    }
    const { error } = await supabase.from("invoice_receivables").insert({ invoice_id: invoice.id, receivable_id: id });
    if (error) {
      return { error: error.code === "23505" ? "Bu alacak zaten bir faturaya bağlı." : describeDbError(error, "Fatura bağlanamadı.") };
    }
    refresh();
    return;
  }

  const values =
    intent === "cancel"
      ? { cancelled_at: now(), cancel_reason: textOrNull(formData, "cancel_reason") }
      : { due_date: dateOrNull(formData, "due_date") ?? undefined };
  const { data, error } = await supabase.from("receivables").update(values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Alacak güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh();
}

// --- Tahsilat ----------------------------------------------------------------

export async function createPayment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  const accountId = uuidOrNull(formData, "account_id");
  const date = dateOrNull(formData, "payment_date");
  const amount = decimalOrNull(formData, "amount");
  if (!clientId) return { error: "Müşteri seçin." };
  if (!accountId) return { error: "Kasa seçin." };
  if (!date) return { error: "Tarih gerekli." };
  if (!amount) return { error: "Tutar geçersiz." };

  const supabase = await createClient();
  const { data: payment, error } = await supabase
    .from("payments")
    .insert({ client_id: clientId, account_id: accountId, payment_date: date, amount, notes: textOrNull(formData, "notes") } as PaymentInsert)
    .select("id, account_kind")
    .single();
  if (error) return { error: describeDbError(error, "Tahsilat girilemedi.") };

  // Tahsilat, müşterinin aynı hesap türündeki açık alacaklarına vadesi en eski olandan başlayarak sayılır.
  const { data: open } = await supabase
    .from("receivables")
    .select("id, due_date")
    .eq("client_id", clientId)
    .eq("account_kind", payment.account_kind)
    .is("cancelled_at", null)
    .order("due_date");
  let left = amount;
  let matched = 0;
  if (open && open.length > 0) {
    const { data: balances } = await supabase
      .from("receivable_balances")
      .select("receivable_id, remaining_amount")
      .in("receivable_id", open.map((r) => r.id));
    for (const receivable of open) {
      if (left <= 0) break;
      const remaining = balances?.find((b) => b.receivable_id === receivable.id)?.remaining_amount ?? 0;
      if (remaining <= 0) continue;
      const part = Math.min(left, remaining);
      const { error: allocationError } = await supabase
        .from("payment_allocations")
        .insert({ payment_id: payment.id, receivable_id: receivable.id, amount: part } as AllocationInsert);
      if (allocationError) {
        refresh();
        return { error: `Tahsilat girildi ama alacağa sayılamadı: ${describeDbError(allocationError, "bilinmeyen hata")}` };
      }
      left = Math.round((left - part) * 100) / 100;
      matched += 1;
    }
  }
  refresh();
  const leftText = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(left);
  return {
    success:
      left > 0
        ? `Tahsilat girildi, ${matched} alacağa sayıldı. ${leftText} açıkta kaldı; müşterinin alacak bakiyesi olarak görünür.`
        : `Tahsilat girildi ve ${matched} alacağa sayıldı.`,
  };
}

// Tahsilat, gider, gelir ve transferi iptal eder; deftere ters satır düşer.
export async function voidRecord(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const table = text(formData, "table");
  const reason = text(formData, "void_reason");
  if (!id || !["payments", "expenses", "other_incomes", "transfers"].includes(table)) return { error: "Geçersiz istek." };
  if (!reason) return { error: "İptal nedeni yazın." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(table as "payments")
    .update({ voided_at: now(), void_reason: reason })
    .eq("id", id)
    .select("id");
  if (error) return { error: describeDbError(error, "Kayıt iptal edilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh();
}

// --- Gider ve gelir ----------------------------------------------------------

export async function createExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const accountId = uuidOrNull(formData, "account_id");
  const date = dateOrNull(formData, "expense_date");
  const amount = decimalOrNull(formData, "amount");
  const vat = decimalOrNull(formData, "vat_amount") ?? 0;
  const description = text(formData, "description");
  if (!accountId) return { error: "Kasa seçin." };
  if (!date) return { error: "Tarih gerekli." };
  if (!amount) return { error: "Tutar geçersiz." };
  if (vat > amount) return { error: "KDV, tutardan büyük olamaz." };
  if (!description) return { error: "Açıklama gerekli." };
  const supabase = await createClient();
  const { error } = await supabase.from("expenses").insert({
    account_id: accountId,
    category_id: uuidOrNull(formData, "category_id"),
    expense_date: date,
    amount,
    vat_amount: vat,
    description,
  } as ExpenseInsert);
  if (error) return { error: describeDbError(error, "Gider girilemedi.") };
  refresh();
}

export async function createOtherIncome(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const accountId = uuidOrNull(formData, "account_id");
  const date = dateOrNull(formData, "income_date");
  const amount = decimalOrNull(formData, "amount");
  const description = text(formData, "description");
  if (!accountId) return { error: "Kasa seçin." };
  if (!date) return { error: "Tarih gerekli." };
  if (!amount) return { error: "Tutar geçersiz." };
  if (!description) return { error: "Açıklama gerekli." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("other_incomes")
    .insert({ account_id: accountId, income_date: date, amount, description } as IncomeInsert);
  if (error) return { error: describeDbError(error, "Gelir girilemedi.") };
  refresh();
}
