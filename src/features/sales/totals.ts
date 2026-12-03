// Belge kalemlerinin toplamı. Tutarlar KDV hariç girilir; KDV ve genel toplam buradan hesaplanır.
export type LineItem = { quantity: number; unit_amount: number; vat_rate: number };

const round = (value: number) => Math.round(value * 100) / 100;

export function lineNet(item: LineItem) {
  return round(item.quantity * item.unit_amount);
}

export function totals(items: LineItem[]) {
  let net = 0;
  let vat = 0;
  for (const item of items) {
    const line = lineNet(item);
    net += line;
    vat += round((line * item.vat_rate) / 100);
  }
  return { net: round(net), vat: round(vat), gross: round(net + vat) };
}

export const OFFER_STATUS: Record<string, { label: string; className: string }> = {
  draft: { label: "Taslak", className: "bg-slate-200 text-slate-700" },
  sent: { label: "Gönderildi", className: "bg-sky-100 text-sky-800" },
  won: { label: "Kazanıldı", className: "bg-emerald-100 text-emerald-800" },
  lost: { label: "Kaybedildi", className: "bg-rose-100 text-rose-800" },
};

export const ACTIVITY_KINDS = [
  { value: "note", label: "Not" },
  { value: "call", label: "Arama" },
  { value: "meeting", label: "Toplantı" },
  { value: "email", label: "E-posta" },
];
