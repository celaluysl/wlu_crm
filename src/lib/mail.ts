import "server-only";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

// Bildirim e-postası. RESEND_API_KEY ve MAIL_FROM tanımlı değilse hiçbir şey göndermez;
// gönderim hatası işlemi bozmaz, yalnızca sunucu kaydına yazılır.
export function mailEnabled() {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

async function send(to: string, subject: string, body: string) {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text: body }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) console.error(`E-posta gönderilemedi (${response.status})`);
  } catch (error) {
    console.error("E-posta gönderilemedi", error instanceof Error ? error.message : error);
  }
}

// Verilen kişilere aynı bildirimi yollar. `path` uygulama içi adrestir ("/gorevler/…").
export async function mailProfiles(profileIds: string[], subject: string, lines: string[], path: string) {
  if (!mailEnabled() || profileIds.length === 0) return;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("email").in("id", profileIds).eq("is_active", true).is("archived_at", null);
  const link = `${await getSiteUrl()}${path}`;
  const body = [...lines, "", link, "", "Welistup CRM"].join("\n");
  await Promise.all((data ?? []).filter((p) => p.email).map((p) => send(p.email, subject, body)));
}
