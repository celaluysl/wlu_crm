import "server-only";
import { createClient } from "@/lib/supabase/server";
import { monthBounds } from "./labels";

function check<T>(result: { data: T; error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export async function listAccounts() {
  const supabase = await createClient();
  const [accounts, balances] = await Promise.all([
    supabase.from("accounts").select("id, name, kind, account_kind, is_active").is("archived_at", null).order("name"),
    supabase.from("account_balances").select("account_id, balance"),
  ]);
  const balanceRows = check(balances) ?? [];
  return (check(accounts) ?? []).map((account) => ({
    ...account,
    balance: balanceRows.find((b) => b.account_id === account.id)?.balance ?? 0,
  }));
}

export async function listLedger(month: string) {
  const supabase = await createClient();
  const { start, end } = monthBounds(month);
  return (
    check(
      await supabase
        .from("ledger_entries")
        .select("id, entry_date, amount, entry_type, description, reverses_id, account_kind, accounts(name)")
        .gte("entry_date", start)
        .lte("entry_date", end)
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1000),
    ) ?? []
  );
}

export async function listTransfers(month: string) {
  const supabase = await createClient();
  const { start, end } = monthBounds(month);
  return (
    check(
      await supabase
        .from("transfers")
        .select(
          "id, transfer_date, amount, description, voided_at, from:accounts!transfers_from_account_id_fkey(name), to:accounts!transfers_to_account_id_fkey(name)",
        )
        .gte("transfer_date", start)
        .lte("transfer_date", end)
        .order("transfer_date", { ascending: false }),
    ) ?? []
  );
}

// Ayın alacakları ve önceki aylardan açık kalanlar.
export async function listReceivables(month: string) {
  const supabase = await createClient();
  const { start } = monthBounds(month);
  const columns =
    "id, client_id, period_month, due_date, account_kind, net_amount, vat_rate, vat_amount, gross_amount, description, cancelled_at, source, clients(name), invoice_receivables(invoices(number))";
  const rows = check(
    await supabase.from("receivables").select(columns).lte("period_month", start).order("due_date").limit(2000),
  ) ?? [];
  if (rows.length === 0) return [];
  const balances = check(
    await supabase.from("receivable_balances").select("receivable_id, allocated_amount, remaining_amount, status"),
  ) ?? [];
  const byId = new Map(balances.map((b) => [b.receivable_id, b]));
  return rows
    .map((row) => {
      const balance = byId.get(row.id);
      return {
        id: row.id,
        clientId: row.client_id,
        client: row.clients?.name ?? "",
        periodMonth: row.period_month,
        dueDate: row.due_date,
        accountKind: row.account_kind,
        net: row.net_amount,
        vatRate: row.vat_rate,
        gross: row.gross_amount,
        description: row.description,
        source: row.source,
        invoiceNumber: row.invoice_receivables?.invoices?.number ?? null,
        allocated: balance?.allocated_amount ?? 0,
        remaining: balance?.remaining_amount ?? row.gross_amount,
        status: balance?.status ?? "pending",
      };
    })
    .filter((row) => row.periodMonth === start || (row.status !== "paid" && row.status !== "cancelled"));
}

export async function listPayments(month: string) {
  const supabase = await createClient();
  const { start, end } = monthBounds(month);
  const rows = check(
    await supabase
      .from("payments")
      .select("id, payment_date, amount, account_kind, notes, voided_at, void_reason, clients(name), accounts(name)")
      .gte("payment_date", start)
      .lte("payment_date", end)
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ) ?? [];
  if (rows.length === 0) return [];
  const balances = check(
    await supabase.from("payment_balances").select("payment_id, unallocated_amount").in("payment_id", rows.map((r) => r.id)),
  ) ?? [];
  return rows.map((row) => ({
    ...row,
    unallocated: balances.find((b) => b.payment_id === row.id)?.unallocated_amount ?? 0,
  }));
}

export async function listExpenses(month: string) {
  const supabase = await createClient();
  const { start, end } = monthBounds(month);
  return (
    check(
      await supabase
        .from("expenses")
        .select("id, expense_date, amount, vat_amount, account_kind, description, voided_at, expense_categories(name), accounts(name)")
        .gte("expense_date", start)
        .lte("expense_date", end)
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false }),
    ) ?? []
  );
}

export async function listOtherIncomes(month: string) {
  const supabase = await createClient();
  const { start, end } = monthBounds(month);
  return (
    check(
      await supabase
        .from("other_incomes")
        .select("id, income_date, amount, account_kind, description, voided_at, accounts(name)")
        .gte("income_date", start)
        .lte("income_date", end)
        .order("income_date", { ascending: false }),
    ) ?? []
  );
}

export async function listExpenseCategories() {
  const supabase = await createClient();
  const data = check(
    await supabase.from("expense_categories").select("id, name").is("archived_at", null).order("sort_order").order("name"),
  );
  return (data ?? []).map((c) => ({ value: c.id, label: c.name }));
}

export async function isMonthClosed(month: string) {
  const supabase = await createClient();
  const data = check(await supabase.from("periods").select("closed_at").eq("month", `${month}-01`).maybeSingle());
  return Boolean(data?.closed_at);
}

// --- Tedarikçi ---------------------------------------------------------------

export async function listVendors() {
  const supabase = await createClient();
  const [vendors, assignments] = await Promise.all([
    supabase.from("vendors").select("id, name, phone, email, iban").is("archived_at", null).order("name"),
    supabase
      .from("vendor_assignments")
      .select("id, vendor_id, start_date, end_date, amount, account_kind, description, client_services(name, services(name), clients(name))")
      .is("archived_at", null)
      .order("start_date"),
  ]);
  const rows = check(assignments) ?? [];
  return (check(vendors) ?? []).map((vendor) => ({
    ...vendor,
    assignments: rows.filter((a) => a.vendor_id === vendor.id),
  }));
}

export async function listVendorAccruals(month: string) {
  const supabase = await createClient();
  const { start } = monthBounds(month);
  const rows = check(
    await supabase
      .from("vendor_accruals")
      .select("id, vendor_id, period_month, amount, account_kind, description, cancelled_at, vendors(name)")
      .lte("period_month", start)
      .order("period_month"),
  ) ?? [];
  if (rows.length === 0) return [];
  const balances = check(
    await supabase.from("vendor_accrual_balances").select("vendor_accrual_id, paid_amount, remaining_amount, status"),
  ) ?? [];
  const byId = new Map(balances.map((b) => [b.vendor_accrual_id, b]));
  return rows
    .map((row) => ({
      ...row,
      paid: byId.get(row.id)?.paid_amount ?? 0,
      remaining: byId.get(row.id)?.remaining_amount ?? row.amount,
      status: byId.get(row.id)?.status ?? "pending",
    }))
    .filter((row) => row.period_month === start || (row.status !== "paid" && row.status !== "cancelled"));
}

export async function listVendorPayments(month: string) {
  const supabase = await createClient();
  const { start, end } = monthBounds(month);
  return (
    check(
      await supabase
        .from("vendor_payments")
        .select("id, payment_date, amount, account_kind, notes, voided_at, void_reason, vendors(name), accounts(name)")
        .gte("payment_date", start)
        .lte("payment_date", end)
        .order("payment_date", { ascending: false }),
    ) ?? []
  );
}

// --- Maaş --------------------------------------------------------------------

export async function listSalaries() {
  const supabase = await createClient();
  return (
    check(
      await supabase
        .from("salary_configs")
        .select("id, profile_id, valid_from, amount, account_kind, profiles!salary_configs_profile_id_fkey(full_name, email)")
        .is("archived_at", null)
        .order("valid_from", { ascending: false }),
    ) ?? []
  );
}

export async function listPayroll(month: string) {
  const supabase = await createClient();
  const { start } = monthBounds(month);
  const rows = check(
    await supabase
      .from("payroll_entries")
      .select("id, profile_id, period_month, amount, account_kind, description, source, cancelled_at, profiles!payroll_entries_profile_id_fkey(full_name, email)")
      .lte("period_month", start)
      .order("period_month"),
  ) ?? [];
  if (rows.length === 0) return [];
  const balances = check(
    await supabase.from("payroll_entry_balances").select("payroll_entry_id, paid_amount, remaining_amount, status"),
  ) ?? [];
  const byId = new Map(balances.map((b) => [b.payroll_entry_id, b]));
  return rows
    .map((row) => ({
      ...row,
      paid: byId.get(row.id)?.paid_amount ?? 0,
      remaining: byId.get(row.id)?.remaining_amount ?? row.amount,
      status: byId.get(row.id)?.status ?? "pending",
    }))
    .filter((row) => row.period_month === start || (row.status !== "paid" && row.status !== "cancelled"));
}

// --- Tekrarlayan gider -------------------------------------------------------

// Şablonlar ve verilen ayda girilip girilmediği.
export async function listRecurringExpenses(month: string) {
  const supabase = await createClient();
  const { start, end } = monthBounds(month);
  const [templates, posted] = await Promise.all([
    supabase
      .from("recurring_expense_templates")
      .select("id, description, amount, vat_amount, day_of_month, account_kind, account_id, category_id, accounts(name)")
      .is("archived_at", null)
      .order("day_of_month"),
    supabase
      .from("expenses")
      .select("recurring_template_id")
      .not("recurring_template_id", "is", null)
      .is("voided_at", null)
      .gte("expense_date", start)
      .lte("expense_date", end),
  ]);
  const done = new Set((check(posted) ?? []).map((e) => e.recurring_template_id));
  return (check(templates) ?? []).map((template) => ({ ...template, posted: done.has(template.id) }));
}
