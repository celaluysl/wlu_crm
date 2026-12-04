const dateFormat = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dateTimeFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});

// "2026-12-03" biçimindeki tarihi gösterir.
export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return dateFormat.format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  return dateTimeFormat.format(new Date(value));
}

export function formatMoney(amount: number | null | undefined, currency = "TRY") {
  if (amount === null || amount === undefined) return "—";
  return new Intl.NumberFormat("tr-TR", { style: "currency", currency }).format(amount);
}

export function formatPercent(value: number) {
  return `%${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(value)}`;
}

export const PERIOD_LABELS: Record<string, string> = {
  monthly: "Aylık",
  yearly: "Yıllık",
  one_time: "Tek seferlik",
  custom: "Özel",
};

export function periodLabel(period: string, months?: number | null) {
  return period === "custom" && months ? `${months} ayda bir` : (PERIOD_LABELS[period] ?? period);
}

export const BILLS_AT_OPTIONS = [
  { value: "period_start", label: "Dönem başında" },
  { value: "period_end", label: "Dönem sonunda" },
];

// "Dönem başında · 7 gün vade" gibi.
export function paymentTermLabel(billsAt: string, dueDays: number) {
  const when = billsAt === "period_end" ? "Dönem sonunda" : "Dönem başında";
  return dueDays > 0 ? `${when} · ${dueDays} gün vade` : `${when} · vadesiz`;
}

export const SERVICE_STATUS: Record<string, { label: string; className: string }> = {
  active: { label: "Aktif", className: "bg-emerald-100 text-emerald-800" },
  paused: { label: "Durduruldu", className: "bg-amber-100 text-amber-800" },
  ended: { label: "Bitti", className: "bg-slate-200 text-slate-700" },
  upcoming: { label: "Başlamadı", className: "bg-sky-100 text-sky-800" },
  archived: { label: "Arşiv", className: "bg-slate-200 text-slate-700" },
};

export const ACCOUNT_KIND_LABELS: Record<string, string> = { invoiced: "Faturalı", uninvoiced: "Faturasız" };

export function today() {
  // İstanbul saatine göre bugünün tarihi (YYYY-AA-GG).
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
}
