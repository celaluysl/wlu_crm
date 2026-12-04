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
    supabase.from("accounts").select("id, name, kind, account_kind, is_active, target_balance").is("archived_at", null).order("name"),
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
  const [receivableRows, balanceRows] = await Promise.all([
    supabase.from("receivables").select(columns).lte("period_month", start).order("due_date").limit(2000),
    supabase.from("receivable_balances").select("receivable_id, allocated_amount, remaining_amount, status"),
  ]);
  const rows = check(receivableRows) ?? [];
  if (rows.length === 0) return [];
  const balances = check(balanceRows) ?? [];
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
  const [accrualRows, balanceRows] = await Promise.all([
    supabase
      .from("vendor_accruals")
      .select("id, vendor_id, period_month, amount, account_kind, description, cancelled_at, vendors(name)")
      .lte("period_month", start)
      .order("period_month"),
    supabase.from("vendor_accrual_balances").select("vendor_accrual_id, paid_amount, remaining_amount, status"),
  ]);
  const rows = check(accrualRows) ?? [];
  if (rows.length === 0) return [];
  const balances = check(balanceRows) ?? [];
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
  const [entryRows, balanceRows] = await Promise.all([
    supabase
      .from("payroll_entries")
      .select("id, profile_id, period_month, amount, account_kind, description, source, cancelled_at, profiles!payroll_entries_profile_id_fkey(full_name, email)")
      .lte("period_month", start)
      .order("period_month"),
    supabase.from("payroll_entry_balances").select("payroll_entry_id, paid_amount, remaining_amount, status"),
  ]);
  const rows = check(entryRows) ?? [];
  if (rows.length === 0) return [];
  const balances = check(balanceRows) ?? [];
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
      .select("id, description, amount, vat_amount, day_of_month, account_kind, account_id, category_id, frequency, is_active, accounts(name)")
      .is("archived_at", null)
      .order("is_active", { ascending: false })
      .order("description"),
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

// --- Ay kapanışı -------------------------------------------------------------

export type KindTotals = {
  service_income: number;
  other_income: number;
  expenses: number;
  payroll: number;
  vendors: number;
  profit: number;
  billed: number;
  // Kasa hedefi alanları; bu kural eklenmeden önceki kapanış kayıtlarında yoktur.
  cash_end?: number;
  owed?: number;
  target?: number;
  reserve?: number;
  distributable?: number;
};
export type PeriodTotals = { invoiced: KindTotals; uninvoiced: KindTotals };
export type ClosePreview = {
  month: string;
  can_close: boolean;
  checks: { key: string; ok: boolean; message: string }[];
  warnings: string[];
  totals: PeriodTotals;
  distributions: { profile_id: string; full_name: string; account_kind: string; share_percent: number; amount: number }[];
};

// Kapanışın kontrolü ve önizlemesi. Hiçbir şey yazmaz.
export async function getClosePreview(month: string): Promise<{ preview?: ClosePreview; error?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("preview_period_close", { p_month: `${month}-01` });
  if (error) return { error: error.message };
  return { preview: data as unknown as ClosePreview };
}

// Ayın geçerli kapanışı, payları ve kâr payı ödemeleri; geçersiz kılınmış eski kapanışlar.
export async function getPeriodClose(month: string) {
  const supabase = await createClient();
  const closes = check(
    await supabase
      .from("period_closes")
      .select("id, totals, closed_at, is_valid, invalidated_at, invalidate_reason, closer:profiles!period_closes_closed_by_fkey(full_name, email)")
      .eq("period_month", `${month}-01`)
      .order("closed_at", { ascending: false }),
  ) ?? [];
  const valid = closes.find((c) => c.is_valid) ?? null;
  const history = closes.filter((c) => !c.is_valid);
  if (!valid) return { close: null, distributions: [], payouts: [], history };
  const distributions = check(
    await supabase
      .from("profit_distributions")
      .select("id, profile_id, account_kind, share_percent, amount, profiles!profit_distributions_profile_id_fkey(full_name, email)")
      .eq("period_close_id", valid.id)
      .order("account_kind"),
  ) ?? [];
  const ids = distributions.map((d) => d.id);
  const [balances, payouts] = ids.length
    ? await Promise.all([
        supabase.from("profit_distribution_balances").select("profit_distribution_id, paid_amount, remaining_amount").in("profit_distribution_id", ids),
        supabase
          .from("profit_payouts")
          .select("id, profit_distribution_id, payment_date, amount, account_kind, voided_at, void_reason, accounts(name)")
          .in("profit_distribution_id", ids)
          .order("payment_date", { ascending: false }),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  const byId = new Map((check(balances) ?? []).map((b) => [b.profit_distribution_id, b]));
  return {
    close: { ...valid, totals: valid.totals as unknown as PeriodTotals },
    distributions: distributions.map((d) => ({
      ...d,
      paid: byId.get(d.id)?.paid_amount ?? 0,
      remaining: byId.get(d.id)?.remaining_amount ?? d.amount,
    })),
    payouts: check(payouts) ?? [],
    history,
  };
}

export async function listPartners() {
  const supabase = await createClient();
  const rows = check(
    await supabase
      .from("partners")
      .select("profile_id, profiles!partners_profile_id_fkey(full_name, email)")
      .eq("is_active", true)
      .is("archived_at", null),
  ) ?? [];
  return rows
    .map((row) => ({ id: row.profile_id, name: row.profiles?.full_name || row.profiles?.email || "" }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

export async function listPartnerShares() {
  const supabase = await createClient();
  return (
    check(
      await supabase
        .from("partner_shares")
        .select("id, valid_from, profile_id, share_percent")
        .order("valid_from", { ascending: false }),
    ) ?? []
  );
}

// --- Faturalar ---------------------------------------------------------------

// Ayın faturaları (kesim tarihine göre), bağlı alacaklarıyla.
export async function listInvoices(month: string) {
  const supabase = await createClient();
  const { start, end } = monthBounds(month);
  const [invoiceRows, totalRows] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        "id, client_id, number, issue_date, notes, cancelled_at, clients(name), invoice_receivables(receivables(id, description, period_month, gross_amount))",
      )
      .gte("issue_date", start)
      .lte("issue_date", end)
      .order("issue_date", { ascending: false })
      .order("number", { ascending: false }),
    supabase.from("invoice_totals").select("invoice_id, net_amount, vat_amount, gross_amount"),
  ]);
  const totals = new Map((check(totalRows) ?? []).map((t) => [t.invoice_id, t]));
  return (check(invoiceRows) ?? []).map((row) => ({
    id: row.id,
    clientId: row.client_id,
    client: row.clients?.name ?? "—",
    number: row.number,
    issueDate: row.issue_date,
    notes: row.notes,
    cancelled: row.cancelled_at !== null,
    net: Number(totals.get(row.id)?.net_amount ?? 0),
    vat: Number(totals.get(row.id)?.vat_amount ?? 0),
    gross: Number(totals.get(row.id)?.gross_amount ?? 0),
    lines: row.invoice_receivables
      .map((link) => link.receivables)
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .map((r) => ({ id: r.id, description: r.description, month: r.period_month.slice(0, 7), gross: Number(r.gross_amount) })),
  }));
}

// Faturası kesilmemiş faturalı alacaklar: bu aya kadar doğmuş, iptal edilmemiş, bir faturaya bağlanmamış.
export async function listUninvoicedReceivables(month: string) {
  const supabase = await createClient();
  const rows = check(
    await supabase
      .from("receivables")
      .select("id, client_id, period_month, gross_amount, description, clients(name), invoice_receivables(id)")
      .eq("account_kind", "invoiced")
      .is("cancelled_at", null)
      .lte("period_month", `${month}-01`)
      .order("period_month")
      .limit(2000),
  ) ?? [];
  return rows
    .filter((r) => r.invoice_receivables === null)
    .map((r) => ({
      id: r.id,
      clientId: r.client_id,
      client: r.clients?.name ?? "—",
      month: r.period_month.slice(0, 7),
      gross: Number(r.gross_amount),
      description: r.description,
    }));
}
