// Ayarlardan yönetilen basit listeler. Hepsi aynı biçimdedir: ad, sıra, arşiv.
export const LISTS = {
  client_types: { title: "Müşteri türleri", hint: "Örn. kurumsal, bireysel." },
  client_sources: { title: "Müşteri ve lead kaynakları", hint: "Müşterinin ya da lead'in nereden geldiği." },
  service_categories: { title: "Hizmet kategorileri", hint: "Hizmet kataloğunu gruplar." },
  lead_stages: { title: "Lead aşamaları", hint: "Satış panosunun sütunları." },
} as const;

export type ListKey = keyof typeof LISTS;

export function isListKey(value: string): value is ListKey {
  return value in LISTS;
}

export const STAGE_OUTCOMES = [
  { value: "open", label: "Süren" },
  { value: "won", label: "Kazanıldı" },
  { value: "lost", label: "Kaybedildi" },
];

export const BILLING_PERIODS = [
  { value: "monthly", label: "Aylık" },
  { value: "yearly", label: "Yıllık" },
  { value: "one_time", label: "Tek seferlik" },
  { value: "custom", label: "Özel" },
];
