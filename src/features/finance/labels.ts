export const RECEIVABLE_STATUS: Record<string, { label: string; className: string }> = {
  pending: { label: "Bekliyor", className: "bg-slate-200 text-slate-700" },
  partial: { label: "Kısmi", className: "bg-amber-100 text-amber-800" },
  overdue: { label: "Gecikti", className: "bg-rose-100 text-rose-800" },
  paid: { label: "Ödendi", className: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "İptal", className: "bg-slate-200 text-slate-500" },
};

export const ACCOUNT_TYPES = [
  { value: "bank", label: "Banka" },
  { value: "cash", label: "Nakit" },
  { value: "card", label: "Kart" },
];

export const KIND_OPTIONS = [
  { value: "invoiced", label: "Faturalı" },
  { value: "uninvoiced", label: "Faturasız" },
];

export const ENTRY_TYPES: Record<string, string> = {
  payment: "Tahsilat",
  expense: "Gider",
  other_income: "Gelir",
  transfer: "Transfer",
  vendor_payment: "Tedarikçi ödemesi",
  payroll_payment: "Maaş",
  profit_payout: "Kâr payı",
  opening: "Açılış",
  adjustment: "Düzeltme",
};

// "2026-03" biçimindeki ayı doğrular; geçersizse içinde bulunulan ayı verir.
export function monthParam(value: string | undefined, today: string) {
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : today.slice(0, 7);
}

export function monthBounds(month: string) {
  const [year, m] = month.split("-").map(Number);
  const end = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(end).padStart(2, "0")}` };
}

export function monthLabel(month: string) {
  return new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}

export function shiftMonth(month: string, delta: number) {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, m - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
