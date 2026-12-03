export const TASK_STATUS: Record<string, { label: string; className: string }> = {
  todo: { label: "Yapılacak", className: "bg-slate-200 text-slate-700" },
  in_progress: { label: "Sürüyor", className: "bg-sky-100 text-sky-800" },
  review: { label: "Kontrolde", className: "bg-amber-100 text-amber-800" },
  done: { label: "Bitti", className: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "İptal", className: "bg-slate-200 text-slate-500" },
};

export const TASK_STATUS_OPTIONS = Object.entries(TASK_STATUS).map(([value, item]) => ({ value, label: item.label }));

export const BOARD_COLUMNS = ["todo", "in_progress", "review", "done"] as const;

export const TASK_PRIORITY: Record<string, { label: string; className: string }> = {
  low: { label: "Düşük", className: "bg-slate-100 text-slate-600" },
  normal: { label: "Normal", className: "bg-slate-100 text-slate-600" },
  high: { label: "Yüksek", className: "bg-amber-100 text-amber-800" },
  urgent: { label: "Acil", className: "bg-rose-100 text-rose-800" },
};

export const TASK_PRIORITY_OPTIONS = Object.entries(TASK_PRIORITY).map(([value, item]) => ({ value, label: item.label }));

export const LABEL_COLORS: Record<string, { label: string; className: string }> = {
  slate: { label: "Gri", className: "bg-slate-200 text-slate-700" },
  rose: { label: "Kırmızı", className: "bg-rose-100 text-rose-800" },
  amber: { label: "Sarı", className: "bg-amber-100 text-amber-800" },
  emerald: { label: "Yeşil", className: "bg-emerald-100 text-emerald-800" },
  sky: { label: "Mavi", className: "bg-sky-100 text-sky-800" },
  violet: { label: "Mor", className: "bg-violet-100 text-violet-800" },
};

export const LABEL_COLOR_OPTIONS = Object.entries(LABEL_COLORS).map(([value, item]) => ({ value, label: item.label }));

export const REPORT_STATUS: Record<string, { label: string; className: string }> = {
  pending: { label: "Bekliyor", className: "bg-slate-200 text-slate-700" },
  in_progress: { label: "Hazırlanıyor", className: "bg-sky-100 text-sky-800" },
  sent: { label: "Gönderildi", className: "bg-emerald-100 text-emerald-800" },
};

export const REPORT_STATUS_OPTIONS = Object.entries(REPORT_STATUS).map(([value, item]) => ({ value, label: item.label }));

// Dakikayı "1 sa 30 dk" biçiminde yazar.
export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} dk`;
  return rest === 0 ? `${hours} sa` : `${hours} sa ${rest} dk`;
}
