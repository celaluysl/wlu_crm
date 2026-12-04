"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { dateOrNull, decimalOrNull, describeDbError, isUuid, NO_PERMISSION, text, textOrNull, uuidOrNull } from "@/lib/forms";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

const now = () => new Date().toISOString();
const PAGES = ["/kasa", "/faturalar", "/alacaklar", "/tahsilatlar", "/giderler", "/tedarikciler", "/maaslar", "/kapanis"];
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
    target_balance: decimalOrNull(formData, "target_balance"),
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

// Kasada sabit tutulmak istenen tutar. Boş bırakılırsa hedef kalkar.
export async function setAccountTarget(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const raw = text(formData, "target_balance");
  const target = decimalOrNull(formData, "target_balance");
  if (raw && target === null) return { error: "Hedef tutarı geçersiz." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("accounts").update({ target_balance: target }).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Hedef kaydedilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh();
  revalidatePath("/kapanis");
  return { success: target === null ? "Hedef kaldırıldı." : "Hedef kaydedildi." };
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
  if (!id || !["payments", "expenses", "other_incomes", "transfers", "vendor_payments", "payroll_payments", "profit_payouts"].includes(table)) return { error: "Geçersiz istek." };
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
    recurring_template_id: uuidOrNull(formData, "recurring_template_id"),
  } as ExpenseInsert);
  if (error) {
    return { error: error.code === "23505" ? "Bu kalemin gideri bu aya zaten girilmiş." : describeDbError(error, "Gider girilemedi.") };
  }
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

// --- Tekrarlayan gider -------------------------------------------------------

export async function saveRecurringExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const id = uuidOrNull(formData, "id");
  if (id && formData.get("intent") === "archive") {
    const { data, error } = await supabase.from("recurring_expense_templates").update({ archived_at: now() }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Kalem kaldırılamadı.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    refresh();
    return;
  }
  if (id && formData.get("intent") === "toggle") {
    const { data, error } = await supabase
      .from("recurring_expense_templates")
      .update({ is_active: formData.get("active") === "true" })
      .eq("id", id)
      .select("id");
    if (error) return { error: describeDbError(error, "Kalem güncellenemedi.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    refresh();
    return;
  }
  const description = text(formData, "description");
  const accountId = uuidOrNull(formData, "account_id");
  const amount = decimalOrNull(formData, "amount");
  const vat = decimalOrNull(formData, "vat_amount") ?? 0;
  const day = Number.parseInt(text(formData, "day_of_month") || "1", 10);
  if (!description) return { error: "Açıklama gerekli." };
  if (!accountId) return { error: "Kasa seçin." };
  if (!amount) return { error: "Tutar geçersiz." };
  if (vat > amount) return { error: "KDV, tutardan büyük olamaz." };
  if (!(day >= 1 && day <= 28)) return { error: "Gün 1 ile 28 arasında olmalı." };
  const { error } = await supabase.from("recurring_expense_templates").insert({
    description,
    account_id: accountId,
    category_id: uuidOrNull(formData, "category_id"),
    amount,
    vat_amount: vat,
    day_of_month: day,
    frequency: text(formData, "frequency") === "on_demand" ? "on_demand" : "monthly",
  } as TablesInsert<"recurring_expense_templates">);
  if (error) return { error: describeDbError(error, "Kalem eklenemedi.") };
  refresh();
}

// --- Tedarikçi ---------------------------------------------------------------

export async function saveVendor(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const id = uuidOrNull(formData, "id");
  if (id && formData.get("intent") === "archive") {
    const { data, error } = await supabase.from("vendors").update({ archived_at: now() }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Tedarikçi arşivlenemedi.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    refresh();
    return;
  }
  const name = text(formData, "name");
  if (!name) return { error: "Tedarikçi adı gerekli." };
  const { error } = await supabase.from("vendors").insert({
    name,
    phone: textOrNull(formData, "phone"),
    email: textOrNull(formData, "email"),
    iban: textOrNull(formData, "iban"),
  });
  if (error) return { error: error.code === "23505" ? "Bu adla bir tedarikçi zaten var." : describeDbError(error, "Tedarikçi eklenemedi.") };
  refresh();
}

export async function saveVendorAssignment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const id = uuidOrNull(formData, "id");
  if (id) {
    // Tutar değişmez; iş bitince bitiş tarihi yazılır, yeni tutar için yeni atama açılır.
    const endDate = dateOrNull(formData, "end_date");
    if (!endDate) return { error: "Bitiş tarihi gerekli." };
    const { data, error } = await supabase.from("vendor_assignments").update({ end_date: endDate }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Atama güncellenemedi.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    refresh();
    return;
  }
  const vendorId = uuidOrNull(formData, "vendor_id");
  const startDate = dateOrNull(formData, "start_date");
  const amount = decimalOrNull(formData, "amount");
  if (!vendorId) return { error: "Geçersiz istek." };
  if (!startDate) return { error: "Başlangıç tarihi gerekli." };
  if (amount === null) return { error: "Tutar geçersiz." };
  const { error } = await supabase.from("vendor_assignments").insert({
    vendor_id: vendorId,
    start_date: startDate,
    amount,
    account_kind: text(formData, "account_kind") === "uninvoiced" ? "uninvoiced" : "invoiced",
    description: textOrNull(formData, "description"),
  });
  if (error) return { error: describeDbError(error, "Atama eklenemedi.") };
  refresh();
}

export async function generateVendorAccruals(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const month = text(formData, "month");
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("generate_vendor_accruals", { p_month: `${month}-01` });
  if (error) return { error: describeDbError(error, "Hakedişler üretilemedi.") };
  refresh();
  return { success: `${(data as { created: number }).created} hakediş üretildi.` };
}

export async function createVendorAccrual(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const vendorId = uuidOrNull(formData, "vendor_id");
  const amount = decimalOrNull(formData, "amount");
  const month = text(formData, "month");
  if (!vendorId) return { error: "Tedarikçi seçin." };
  if (!amount) return { error: "Tutar geçersiz." };
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };
  const supabase = await createClient();
  const { error } = await supabase.from("vendor_accruals").insert({
    vendor_id: vendorId,
    period_month: `${month}-01`,
    amount,
    account_kind: text(formData, "account_kind") === "uninvoiced" ? "uninvoiced" : "invoiced",
    description: textOrNull(formData, "description"),
  });
  if (error) return { error: describeDbError(error, "Hakediş girilemedi.") };
  refresh();
}

// Hakedişi ya da maaş borcunu iptal eder.
export async function cancelPayable(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const table = text(formData, "table");
  if (!id || !["vendor_accruals", "payroll_entries"].includes(table)) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(table as "vendor_accruals")
    .update({ cancelled_at: now(), cancel_reason: textOrNull(formData, "cancel_reason") })
    .eq("id", id)
    .select("id");
  if (error) return { error: describeDbError(error, "Kayıt iptal edilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh();
}

// Tedarikçiye ödeme: verilen hakedişe sayılır.
export async function payVendorAccrual(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const accrualId = uuidOrNull(formData, "accrual_id");
  const vendorId = uuidOrNull(formData, "vendor_id");
  const accountId = uuidOrNull(formData, "account_id");
  const date = dateOrNull(formData, "payment_date");
  const amount = decimalOrNull(formData, "amount");
  if (!accrualId || !vendorId) return { error: "Geçersiz istek." };
  if (!accountId) return { error: "Kasa seçin." };
  if (!date) return { error: "Tarih gerekli." };
  if (!amount) return { error: "Tutar geçersiz." };
  const supabase = await createClient();
  const { data: payment, error } = await supabase
    .from("vendor_payments")
    .insert({ vendor_id: vendorId, account_id: accountId, payment_date: date, amount } as TablesInsert<"vendor_payments">)
    .select("id")
    .single();
  if (error) return { error: describeDbError(error, "Ödeme girilemedi.") };
  const { error: allocationError } = await supabase
    .from("vendor_payment_allocations")
    .insert({ vendor_payment_id: payment.id, vendor_accrual_id: accrualId, amount } as TablesInsert<"vendor_payment_allocations">);
  if (allocationError) {
    // Hakedişe sayılamayan ödeme kasada kalmasın diye geri alınır.
    await supabase
      .from("vendor_payments")
      .update({ voided_at: now(), void_reason: "Hakedişe sayılamadı" })
      .eq("id", payment.id);
    refresh();
    return { error: describeDbError(allocationError, "Ödeme hakedişe sayılamadı.") };
  }
  refresh();
}

// --- Maaş --------------------------------------------------------------------

export async function saveSalary(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const id = uuidOrNull(formData, "id");
  if (id) {
    const { data, error } = await supabase.from("salary_configs").update({ archived_at: now() }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Maaş satırı kaldırılamadı.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    refresh();
    return;
  }
  const profileId = uuidOrNull(formData, "profile_id");
  const validFrom = dateOrNull(formData, "valid_from");
  const amount = decimalOrNull(formData, "amount");
  if (!profileId) return { error: "Kişi seçin." };
  if (!validFrom) return { error: "Geçerlilik tarihi gerekli." };
  if (amount === null) return { error: "Tutar geçersiz." };
  const { error } = await supabase.from("salary_configs").insert({
    profile_id: profileId,
    valid_from: validFrom,
    amount,
    account_kind: text(formData, "account_kind") === "uninvoiced" ? "uninvoiced" : "invoiced",
  });
  if (error) return { error: error.code === "23505" ? "Bu kişinin bu tarihte zaten bir maaş satırı var." : describeDbError(error, "Maaş girilemedi.") };
  refresh();
}

export async function generatePayroll(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const month = text(formData, "month");
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("generate_payroll", { p_month: `${month}-01` });
  if (error) return { error: describeDbError(error, "Maaşlar üretilemedi.") };
  refresh();
  return { success: `${(data as { created: number }).created} maaş kaydı üretildi.` };
}

export async function createPayrollEntry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const profileId = uuidOrNull(formData, "profile_id");
  const amount = decimalOrNull(formData, "amount");
  const month = text(formData, "month");
  if (!profileId) return { error: "Kişi seçin." };
  if (!amount) return { error: "Tutar geçersiz." };
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };
  const supabase = await createClient();
  const { error } = await supabase.from("payroll_entries").insert({
    profile_id: profileId,
    period_month: `${month}-01`,
    amount,
    account_kind: text(formData, "account_kind") === "uninvoiced" ? "uninvoiced" : "invoiced",
    description: textOrNull(formData, "description") ?? "Ek ödeme",
  });
  if (error) return { error: describeDbError(error, "Kayıt girilemedi.") };
  refresh();
}

export async function payPayroll(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const entryId = uuidOrNull(formData, "entry_id");
  const accountId = uuidOrNull(formData, "account_id");
  const date = dateOrNull(formData, "payment_date");
  const amount = decimalOrNull(formData, "amount");
  if (!entryId) return { error: "Geçersiz istek." };
  if (!accountId) return { error: "Kasa seçin." };
  if (!date) return { error: "Tarih gerekli." };
  if (!amount) return { error: "Tutar geçersiz." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("payroll_payments")
    .insert({ payroll_entry_id: entryId, account_id: accountId, payment_date: date, amount } as TablesInsert<"payroll_payments">);
  if (error) return { error: describeDbError(error, "Maaş ödenemedi.") };
  refresh();
}

// --- Ay kapanışı -------------------------------------------------------------

export async function closePeriod(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const month = text(formData, "month");
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_period", { p_month: `${month}-01` });
  if (error) return { error: describeDbError(error, "Ay kapatılamadı.") };
  refresh();
  return { success: "Ay kapatıldı." };
}

export async function reopenPeriod(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const month = text(formData, "month");
  const reason = text(formData, "reason");
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };
  if (!reason) return { error: "Yeniden açma nedeni gerekli." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_period", { p_month: `${month}-01`, p_reason: reason });
  if (error) return { error: describeDbError(error, "Ay yeniden açılamadı.") };
  refresh();
  return { success: "Ay yeniden açıldı." };
}

export async function savePartnerShares(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const month = text(formData, "valid_from");
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Başlangıç ayını seçin." };
  const shares = text(formData, "partner_ids")
    .split(",")
    .filter(isUuid)
    .map((id) => ({ profile_id: id, percent: decimalOrNull(formData, `percent_${id}`) ?? 0 }))
    .filter((share) => share.percent > 0);
  if (shares.length === 0) return { error: "En az bir ortağa pay yazın." };
  // Kuruş hatası olmasın diye toplam yüzde birim üzerinden denetlenir.
  const total = shares.reduce((sum, share) => sum + Math.round(share.percent * 100), 0);
  if (total !== 10000) return { error: `Payların toplamı tam 100 olmalı (şu an ${(total / 100).toLocaleString("tr-TR")}).` };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_partner_shares", { p_valid_from: `${month}-01`, p_shares: shares });
  if (error) return { error: describeDbError(error, "Paylar kaydedilemedi.") };
  refresh();
  return { success: "Paylar kaydedildi." };
}

export async function payProfit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const distributionId = uuidOrNull(formData, "distribution_id");
  const accountId = uuidOrNull(formData, "account_id");
  const date = dateOrNull(formData, "payment_date");
  const amount = decimalOrNull(formData, "amount");
  if (!distributionId) return { error: "Geçersiz istek." };
  if (!accountId) return { error: "Kasa seçin." };
  if (!date) return { error: "Tarih gerekli." };
  if (!amount) return { error: "Tutar geçersiz." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profit_payouts")
    .insert({ profit_distribution_id: distributionId, account_id: accountId, payment_date: date, amount } as TablesInsert<"profit_payouts">);
  if (error) return { error: describeDbError(error, "Kâr payı ödenemedi.") };
  refresh();
}

// --- Faturalar ---------------------------------------------------------------

// Fatura numarası, tarihi ve notu düzeltilir; iptal edilen faturanın alacakları serbest kalır.
export async function updateInvoice(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  let values: { number: string; issue_date: string; notes: string | null } | { cancelled_at: string };
  if (formData.get("intent") === "cancel") {
    values = { cancelled_at: now() };
  } else {
    const number = text(formData, "number");
    const issueDate = dateOrNull(formData, "issue_date");
    if (!number || !issueDate) return { error: "Fatura numarası ve tarihi gerekli." };
    values = { number, issue_date: issueDate, notes: textOrNull(formData, "notes") };
  }
  const { data, error } = await supabase.from("invoices").update(values).eq("id", id).select("id");
  if (error) {
    return { error: error.code === "23505" ? "Bu numarayla başka bir fatura var." : describeDbError(error, "Fatura güncellenemedi.") };
  }
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh();
  revalidatePath("/faturalar");
}
