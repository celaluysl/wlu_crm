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

// Google bağlantısının (Search Console ve Analytics) OAuth istemcisi. Kimlik ve gizli anahtar panelden girilir;
// yenileme anahtarını (google_refresh_token) bağlantı kurulunca Google verir, elle girilmez.
export const GOOGLE_CLIENT_FIELDS = [
  { key: "google_client_id", env: "GOOGLE_CLIENT_ID", label: "İstemci kimliği (Client ID)", prefix: "", suffix: ".apps.googleusercontent.com" },
  { key: "google_client_secret", env: "GOOGLE_CLIENT_SECRET", label: "İstemci gizli anahtarı (Client secret)", prefix: "GOCSPX-", suffix: "" },
] as const;

// Panelden elle girilen anahtarlar.
const ENTERED = [...INTEGRATIONS.map((i) => ({ ...i, suffix: "" })), ...GOOGLE_CLIENT_FIELDS];

export type IntegrationKey = (typeof ENTERED)[number]["key"];
type SecretKey = IntegrationKey | "google_refresh_token";

export function isIntegrationKey(value: string): value is IntegrationKey {
  return ENTERED.some((i) => i.key === value);
}

export function integrationField(key: IntegrationKey) {
  return ENTERED.find((i) => i.key === key)!;
}

// Şifreli metin anahtarın adına bağlanır: bir satırdan ötekine taşınan metin açılmaz.
const bind = (key: SecretKey) => `integration:${key}`;

// Anahtarları saklayıp okuyabilmek için sunucuda iki değer gerekir.
export function integrationsReady() {
  return vaultEnabled() && Boolean(process.env.SUPABASE_SECRET_KEY);
}

export function encryptIntegrationSecret(key: SecretKey, plain: string) {
  return encryptSecret(plain, bind(key));
}

// Anahtarın kendisi. Yalnızca sunucuda, hizmeti çağırmadan hemen önce okunur; hiçbir yanıta ya da kayda yazılmaz.
export const getIntegrationSecret = cache(async (key: SecretKey): Promise<string | null> => {
  const env = ENTERED.find((i) => i.key === key)?.env;
  const fromEnv = (env && process.env[env]) || null;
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
