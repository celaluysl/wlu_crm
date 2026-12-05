import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret, vaultEnabled } from "@/lib/vault";

// Dış hizmet anahtarları (yapay zekâ, e-posta). Ayarlar > Bağlantılar sayfasından girilir ve veritabanında şifreli durur
// (şifreleme anahtarı CREDENTIALS_KEY). Panelde girilmemişse sunucudaki ortam değişkenine bakılır.
export const INTEGRATIONS = [
  {
    key: "openrouter_api_key",
    env: "OPENROUTER_API_KEY",
    label: "OpenRouter anahtarı",
    prefix: "sk-or-",
    note: "Yapay zekâ ile içerik taslağı için. openrouter.ai > Keys. Kullanım ücretlidir; hesapta bakiye olmalı.",
  },
  {
    key: "resend_api_key",
    env: "RESEND_API_KEY",
    label: "Resend anahtarı",
    prefix: "re_",
    note: "Bildirim e-postaları için. resend.com > API Keys.",
  },
] as const;

export type IntegrationKey = (typeof INTEGRATIONS)[number]["key"];

export function isIntegrationKey(value: string): value is IntegrationKey {
  return INTEGRATIONS.some((i) => i.key === value);
}

// Şifreli metin anahtarın adına bağlanır: bir satırdan ötekine taşınan metin açılmaz.
const bind = (key: IntegrationKey) => `integration:${key}`;

// Anahtarları saklayıp okuyabilmek için sunucuda iki değer gerekir.
export function integrationsReady() {
  return vaultEnabled() && Boolean(process.env.SUPABASE_SECRET_KEY);
}

export function encryptIntegrationSecret(key: IntegrationKey, plain: string) {
  return encryptSecret(plain, bind(key));
}

// Anahtarın kendisi. Yalnızca sunucuda, hizmeti çağırmadan hemen önce okunur; hiçbir yanıta ya da kayda yazılmaz.
export const getIntegrationSecret = cache(async (key: IntegrationKey): Promise<string | null> => {
  const fromEnv = process.env[INTEGRATIONS.find((i) => i.key === key)!.env] || null;
  const admin = createAdminClient();
  if (!admin || !vaultEnabled()) return fromEnv;
  const { data, error } = await admin.rpc("integration_secret_cipher", { p_key: key });
  if (error || !data) return fromEnv;
  return decryptSecret(data, bind(key)) ?? fromEnv;
});

// Bildirim e-postalarının gönderen adresi: önce ayar, yoksa MAIL_FROM.
export const getMailFrom = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("value").eq("key", "mail_from").maybeSingle();
  return (typeof data?.value === "string" && data.value.trim()) || process.env.MAIL_FROM || null;
});
