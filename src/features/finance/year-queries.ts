import "server-only";
import { createClient } from "@/lib/supabase/server";

// Yıllık tablolar ve finans raporu için okuma. Her fonksiyon yılın 12 ayını döndürür;
// satırları veritabanı kuralları süzer (faturasız ve maaş kayıtlarını yalnızca izni olan görür).

type Result<T> = { data: T[] | null; error: { message: string } | null };

// Sunucu bir istekte en çok 1000 satır döndürür; hepsini almak için sayfa sayfa okunur.
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<Result<T>>) {
  const size = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}

function chunks<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function yearParam(value: string | undefined, today: string) {
  return value && /^20\d{2}$/.test(value) ? Number(value) : Number(today.slice(0, 4));
}

const monthIndex = (date: string) => Number(date.slice(5, 7)) - 1;

export type GridTone = "paid" | "partial" | "overdue" | "pending" | "plain" | "missing";
export type GridCell = { amount: number; note?: string; tone: GridTone };
export type GridRow = { key: string; label: string; sub?: string; kind?: string; href?: string; cells: (GridCell | null)[] };

// --- Alacaklar ---------------------------------------------------------------

export async function getReceivableYear(year: number, today: string) {
  const supabase = await createClient();
  const receivables = await fetchAll((from, to) =>
    supabase
      .from("receivables")
      .select("id, client_id, client_service_id, period_month, due_date, account_kind, gross_amount, clients(name), client_services(name, services(name))")
      .gte("period_month", `${year}-01-01`)
      .lte("period_month", `${year}-12-01`)
      .is("cancelled_at", null)
      .order("id")
      .range(from, to),
  );
  const balanceRows = (
    await Promise.all(
      chunks(receivables.map((r) => r.id), 150).map((ids) =>
        supabase.from("receivable_balances").select("receivable_id, allocated_amount, remaining_amount").in("receivable_id", ids),
      ),
    )
  ).flatMap((result) => {
    if (result.error) throw new Error(result.error.message);
    return result.data ?? [];
  });
  const balances = new Map(balanceRows.map((b) => [b.receivable_id, b]));

  const rows = new Map<string, GridRow & { client: string }>();
  const totals = { expected: 0, collected: 0, remaining: 0, overdue: 0 };
  for (const r of receivables) {
    const key = `${r.client_service_id ?? `musteri:${r.client_id}`}:${r.account_kind}`;
    const service = r.client_services ? r.client_services.name || r.client_services.services?.name || "" : "Elle girilen";
    let row = rows.get(key);
    if (!row) {
      row = {
        key,
        client: r.clients?.name ?? "",
        label: r.clients?.name ?? "",
        sub: service,
        kind: r.account_kind,
        href: `/musteriler/${r.client_id}`,
        cells: Array.from({ length: 12 }, () => null),
      };
      rows.set(key, row);
    }
    const allocated = balances.get(r.id)?.allocated_amount ?? 0;
    const remaining = balances.get(r.id)?.remaining_amount ?? r.gross_amount;
    const late = remaining > 0 && r.due_date < today;
    const index = monthIndex(r.period_month);
    const cell = row.cells[index] ?? { amount: 0, tone: "paid" as GridTone, note: undefined };
    const previousRemaining = cell.note ? Number(cell.note) : 0;
    const cellRemaining = previousRemaining + remaining;
    cell.amount += r.gross_amount;
    // Hücrede birden çok alacak olabilir; en kötü durum gösterilir.
    const rank: GridTone[] = ["paid", "pending", "partial", "overdue"];
    const tone: GridTone = remaining <= 0 ? "paid" : late ? "overdue" : allocated > 0 ? "partial" : "pending";
    if (rank.indexOf(tone) > rank.indexOf(cell.tone)) cell.tone = tone;
    cell.note = cellRemaining > 0 ? String(cellRemaining) : undefined;
    row.cells[index] = cell;
    totals.expected += r.gross_amount;
    totals.collected += allocated;
    totals.remaining += remaining;
    if (late) totals.overdue += remaining;
  }
  return {
    rows: [...rows.values()].sort((a, b) => a.client.localeCompare(b.client, "tr") || (a.sub ?? "").localeCompare(b.sub ?? "", "tr")),
    totals,
  };
}

// --- Giderler ----------------------------------------------------------------

export async function getExpenseYear(year: number, today: string) {
  const supabase = await createClient();
  const [totals, templates, categories] = await Promise.all([
    supabase
      .from("expense_monthly_totals")
      .select("month, account_kind, category_id, recurring_template_id, total")
      .gte("month", `${year}-01-01`)
      .lte("month", `${year}-12-01`),
    supabase.from("recurring_expense_templates").select("id, description, account_kind, frequency, is_active, archived_at, created_at, amount"),
    supabase.from("expense_categories").select("id, name"),
  ]);
  for (const result of [totals, templates, categories]) if (result.error) throw new Error(result.error.message);
  const templateById = new Map((templates.data ?? []).map((t) => [t.id, t]));
  const categoryById = new Map((categories.data ?? []).map((c) => [c.id, c.name]));

  const rows = new Map<string, GridRow & { order: number }>();
  const ensure = (key: string, make: () => Omit<GridRow, "key" | "cells"> & { order: number }) => {
    let row = rows.get(key);
    if (!row) {
      row = { key, cells: Array.from({ length: 12 }, () => null), ...make() };
      rows.set(key, row);
    }
    return row;
  };
  const templateRow = (id: string) => {
    const t = templateById.get(id);
    return ensure(`kalem:${id}`, () => ({
      label: t?.description ?? "Kalem",
      sub: `${t?.frequency === "on_demand" ? "İhtiyaca göre" : "Aylık tekrar"}${t?.archived_at ? " · arşiv" : t?.is_active === false ? " · pasif" : ""}`,
      kind: t?.account_kind,
      order: t?.archived_at ? 2 : t?.is_active === false ? 1 : 0,
    }));
  };

  // Etkin aylık kalemler, hiç gider girilmemiş olsa da tabloda görünür.
  const currentMonth = today.slice(0, 7);
  for (const t of templates.data ?? []) {
    if (t.archived_at || !t.is_active) continue;
    const row = templateRow(t.id);
    if (t.frequency !== "monthly") continue;
    const createdMonth = t.created_at.slice(0, 7);
    for (let m = 0; m < 12; m += 1) {
      const month = `${year}-${String(m + 1).padStart(2, "0")}`;
      if (month >= createdMonth && month <= currentMonth) row.cells[m] = { amount: 0, tone: "missing" };
    }
  }
  let total = 0;
  for (const line of totals.data ?? []) {
    if (!line.month || line.total === null) continue;
    const row = line.recurring_template_id
      ? templateRow(line.recurring_template_id)
      : ensure(`kategori:${line.category_id ?? "yok"}:${line.account_kind}`, () => ({
          label: line.category_id ? (categoryById.get(line.category_id) ?? "Kategori") : "Kategorisiz",
          sub: "Tek tek girilen giderler",
          kind: line.account_kind ?? undefined,
          order: 3,
        }));
    const index = monthIndex(line.month);
    const cell = row.cells[index];
    row.cells[index] = { amount: (cell?.tone === "missing" ? 0 : (cell?.amount ?? 0)) + line.total, tone: "plain" };
    total += line.total;
  }
  return {
    rows: [...rows.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "tr")),
    total,
  };
}

// --- Maaşlar -----------------------------------------------------------------

export async function getPayrollYear(year: number) {
  const supabase = await createClient();
  const entries = await fetchAll((from, to) =>
    supabase
      .from("payroll_entries")
      .select("id, profile_id, period_month, amount, account_kind, profiles!payroll_entries_profile_id_fkey(full_name, email)")
      .gte("period_month", `${year}-01-01`)
      .lte("period_month", `${year}-12-01`)
      .is("cancelled_at", null)
      .order("id")
      .range(from, to),
  );
  const balanceRows = (
    await Promise.all(
      chunks(entries.map((e) => e.id), 150).map((ids) =>
        supabase.from("payroll_entry_balances").select("payroll_entry_id, paid_amount, remaining_amount").in("payroll_entry_id", ids),
      ),
    )
  ).flatMap((result) => {
    if (result.error) throw new Error(result.error.message);
    return result.data ?? [];
  });
  const balances = new Map(balanceRows.map((b) => [b.payroll_entry_id, b]));
  const rows = new Map<string, GridRow>();
  const totals = { amount: 0, paid: 0, remaining: 0 };
  for (const e of entries) {
    const key = `${e.profile_id}:${e.account_kind}`;
    let row = rows.get(key);
    if (!row) {
      row = {
        key,
        label: e.profiles?.full_name || e.profiles?.email || "",
        kind: e.account_kind,
        cells: Array.from({ length: 12 }, () => null),
      };
      rows.set(key, row);
    }
    const paid = balances.get(e.id)?.paid_amount ?? 0;
    const remaining = balances.get(e.id)?.remaining_amount ?? e.amount;
    const index = monthIndex(e.period_month);
    const cell = row.cells[index] ?? { amount: 0, tone: "paid" as GridTone, note: undefined };
    const cellRemaining = (cell.note ? Number(cell.note) : 0) + remaining;
    cell.amount += e.amount;
    const rank: GridTone[] = ["paid", "partial", "pending"];
    const tone: GridTone = remaining <= 0 ? "paid" : paid > 0 ? "partial" : "pending";
    if (rank.indexOf(tone) > rank.indexOf(cell.tone)) cell.tone = tone;
    cell.note = cellRemaining > 0 ? String(cellRemaining) : undefined;
    row.cells[index] = cell;
    totals.amount += e.amount;
    totals.paid += paid;
    totals.remaining += remaining;
  }
  return { rows: [...rows.values()].sort((a, b) => a.label.localeCompare(b.label, "tr")), totals };
}

// --- Finans raporu -----------------------------------------------------------

export type FinanceMonth = {
  collected: number;
  otherIncome: number;
  expenses: number;
  payroll: number;
  vendors: number;
  profit: number;
  billed: number;
  cashIn: number;
  cashOut: number;
};

const CASH_IN = new Set(["payment", "other_income", "opening"]);
const CASH_OUT = new Set(["expense", "vendor_payment", "payroll_payment", "profit_payout"]);

// kind: "all" birleşik, yoksa tek hesap türü. Kâr, ay kapanışıyla aynı tanımla hesaplanır:
// kasaya giren tahsilat + hizmet dışı gelir - gider - ayın maaş borcu - ayın tedarikçi hakedişi.
export async function getFinanceYear(year: number, kind: "all" | "invoiced" | "uninvoiced") {
  const supabase = await createClient();
  const start = `${year}-01-01`;
  const end = `${year}-12-01`;
  const [ledger, payroll, vendors, receivables] = await Promise.all([
    supabase.from("ledger_monthly_totals").select("month, account_kind, entry_type, total").gte("month", start).lte("month", `${year}-12-31`),
    fetchAll((from, to) =>
      supabase
        .from("payroll_entries")
        .select("period_month, amount, account_kind")
        .gte("period_month", start)
        .lte("period_month", end)
        .is("cancelled_at", null)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("vendor_accruals")
        .select("period_month, amount, account_kind")
        .gte("period_month", start)
        .lte("period_month", end)
        .is("cancelled_at", null)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("receivables")
        .select("period_month, gross_amount, account_kind")
        .gte("period_month", start)
        .lte("period_month", end)
        .is("cancelled_at", null)
        .order("id")
        .range(from, to),
    ),
  ]);
  if (ledger.error) throw new Error(ledger.error.message);
  const wanted = (k: string | null) => kind === "all" || k === kind;
  const months: FinanceMonth[] = Array.from({ length: 12 }, () => ({
    collected: 0,
    otherIncome: 0,
    expenses: 0,
    payroll: 0,
    vendors: 0,
    profit: 0,
    billed: 0,
    cashIn: 0,
    cashOut: 0,
  }));
  for (const line of ledger.data ?? []) {
    if (!line.month || !line.entry_type || line.total === null || !wanted(line.account_kind)) continue;
    const m = months[monthIndex(line.month)];
    if (line.entry_type === "payment") m.collected += line.total;
    if (line.entry_type === "other_income") m.otherIncome += line.total;
    if (line.entry_type === "expense") m.expenses -= line.total;
    if (CASH_IN.has(line.entry_type)) m.cashIn += line.total;
    if (CASH_OUT.has(line.entry_type)) m.cashOut -= line.total;
    if (line.entry_type === "adjustment") {
      if (line.total >= 0) m.cashIn += line.total;
      else m.cashOut -= line.total;
    }
  }
  for (const e of payroll) if (wanted(e.account_kind)) months[monthIndex(e.period_month)].payroll += e.amount;
  for (const v of vendors) if (wanted(v.account_kind)) months[monthIndex(v.period_month)].vendors += v.amount;
  for (const r of receivables) if (wanted(r.account_kind)) months[monthIndex(r.period_month)].billed += r.gross_amount;
  for (const m of months) m.profit = m.collected + m.otherIncome - m.expenses - m.payroll - m.vendors;
  return months;
}
