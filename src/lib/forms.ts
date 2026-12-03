// Sunucu işlemlerinde form okuma ve veritabanı hatasını anlaşılır metne çevirme yardımcıları.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const NO_PERMISSION = "Bu işlem için izniniz yok.";

export function isUuid(value: string) {
  return UUID.test(value);
}

export function text(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

export function textOrNull(formData: FormData, name: string) {
  return text(formData, name) || null;
}

export function uuidOrNull(formData: FormData, name: string) {
  const value = text(formData, name);
  return UUID.test(value) ? value : null;
}

export function dateOrNull(formData: FormData, name: string) {
  const value = text(formData, name);
  return DATE.test(value) ? value : null;
}

// "1.250,50", "1250,5" ve "1250.50" biçimlerini kabul eder. Geçersizse null.
export function decimalOrNull(formData: FormData, name: string) {
  let value = text(formData, name).replace(/\s/g, "");
  if (!value) return null;
  if (value.includes(",")) value = value.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  return Number(value);
}

export function intOrNull(formData: FormData, name: string) {
  const value = text(formData, name);
  return /^\d+$/.test(value) ? Number(value) : null;
}

// Yetkiyi ve kuralları veritabanı denetler; burada yalnızca hata kodu kullanıcıya çevrilir.
export function describeDbError(error: { code?: string; message?: string }, fallback: string) {
  switch (error.code) {
    case "42501":
      return NO_PERMISSION;
    case "23505":
      return "Bu kayıt zaten var.";
    case "23P01":
      return "Tarihler başka bir kayıtla çakışıyor.";
    case "23514":
      return "Girilen değerlerden biri geçersiz.";
    case "23503":
      return "Seçilen kayıt bulunamadı.";
    case "P0001":
    case "P0002":
      // Kendi tetikleyicilerimizin Türkçe iletisi.
      return error.message ?? fallback;
    default:
      return fallback;
  }
}
