import "server-only";
import { getIntegrationSecret, getMailFrom } from "@/lib/integrations";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

// Bildirim e-postası. Resend anahtarı ve gönderen adresi (Ayarlar > Bağlantılar) yoksa hiçbir şey göndermez;
// gönderim hatası işlemi bozmaz, yalnızca sunucu kaydına yazılır.
async function sender() {
  const [apiKey, from] = await Promise.all([getIntegrationSecret("resend_api_key"), getMailFrom()]);
  return apiKey && from ? { apiKey, from } : null;
}

export async function mailEnabled() {
  return (await sender()) !== null;
}

// Tek e-posta yollar; sonucu döner (Bağlantılar sayfasındaki deneme bunu kullanır).
export async function sendMail(to: string, subject: string, body: string): Promise<{ ok: true } | { ok: false; status: number | null }> {
  const config = await sender();
  if (!config) return { ok: false, status: null };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: config.from, to: [to], subject, text: body }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.error(`E-posta gönderilemedi (${response.status})`);
      return { ok: false, status: response.status };
    }
    return { ok: true };
  } catch (error) {
    console.error("E-posta gönderilemedi", error instanceof Error ? error.message : error);
    return { ok: false, status: null };
  }
}

// Verilen kişilere aynı bildirimi yollar. `path` uygulama içi adrestir ("/gorevler/…").
export async function mailProfiles(profileIds: string[], subject: string, lines: string[], path: string) {
  if (profileIds.length === 0 || !(await mailEnabled())) return;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("email").in("id", profileIds).eq("is_active", true).is("archived_at", null);
  const link = `${await getSiteUrl()}${path}`;
  const body = [...lines, "", link, "", "Welistup CRM"].join("\n");
  await Promise.all((data ?? []).filter((p) => p.email).map((p) => sendMail(p.email, subject, body)));
}
